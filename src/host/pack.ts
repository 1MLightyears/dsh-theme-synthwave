// 资源包网络层：从 GitHub Release 下载 resource_pack.zip（多路由降级 + 断点续传 +
// 卡死检测）并解压。不依赖任何 DSH 模块；postinstall / 宿主激活期（packInstall.ts）共用。
//
// 路由顺序：用户代理（HTTP(S)_PROXY，undici 显式接管——Node fetch 不读代理环境变量）
// → 直连 → 公共加速代理（前缀式）。DSH_THEME_PACK_URL 显式指定下载地址时独占生效、
// 不再回落。任一路由成功即止；全部失败抛错，错误文案含手动安装指引。缓存命中不联网。
//
// 设计事实（见 README / 发布流程）：
//  - Release 附件固定命名 resource_pack.zip，因此可直接使用 releases/latest/download
//    直链，latest 的 tag 只为写续传元数据而解析（读 302 Location，不碰 api.github.com
//    ——其匿名限流 60 次/h/IP，共享出口 IP 下不可依赖）。
//  - 本版本不做内容校验（无 SHA256）：损坏包由「解压失败 / 落装时媒体扫描为空」兜底，
//    换下一条路由重新下载。

import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { EnvHttpProxyAgent, fetch as undiciFetch, type Dispatcher } from 'undici'
import yauzl from 'yauzl'

/** 发布 resource_pack.zip 的 GitHub 仓库（owner/repo）。 */
export const REPO = '1MLightyears/dsh-theme-synthwave'

/** Release 附件固定文件名：releases/latest/download 直链依赖固定名，每次发版勿改。 */
const ASSET = 'resource_pack.zip'

/** 公共 GitHub 加速代理（前缀式）。这类域名存活率不稳定，每次发版核对一遍此列表。 */
const PUBLIC_PROXIES = [
  'https://mirror.ghproxy.com',
  'https://ghfast.top',
  'https://gh-proxy.com',
]

const RESOLVE_TIMEOUT = 10_000   // latest 解析（302 Location）上限
const STALL_MS = 15_000          // 无数据卡死判定：超时 abort，换下一条路由
const ATTEMPT_TIMEOUT = 120_000  // 单次尝试封顶：健康传输也会被切断，靠 Range 续传接力

const env = (k: string) => process.env[`DSH_THEME_PACK_${k}`]

/** zip 缓存目录（跨 profile 共享）。DSH_THEME_PACK_URL / DSH_THEME_PACK_PROXIES /
 *  DSH_THEME_PACK_CACHE_DIR 三个环境变量主要用于离线恢复与测试覆盖。 */
export function cacheRoot(): string {
  return env('CACHE_DIR') ?? path.join(os.homedir(), '.cache', 'dsh-theme-synthwave')
}
const zipPath = () => path.join(cacheRoot(), ASSET)
const zipPart = () => zipPath() + '.part'
const partMetaFile = () => path.join(cacheRoot(), 'part.json')

export type ProgressCb = (received: number, total: number) => void

/** 手动降级指引（与配置的裸文件名语义一致，见 host/config.ts 顶部注释）。 */
export function manualHelp(): string {
  return [
    '可手动完成:',
    `  1. 打开 https://github.com/${REPO}/releases 下载最新 Release 的 ${ASSET} 并解压`,
    '  2. 视频放入 <profile>/dsh-theme-synthwave/video/，图片放入 .../images/',
    '     （<profile> 通常为 ~/.dsh/profiles/<当前profile>/）',
    '  3. 在 设置 → 插件配置 → 「DeepSeek Harness: 合成波风格主题」中选择，',
    '     或在 background.video.path / background.images.paths 填裸文件名',
    '  4. 强制重新落装：删除 <profile>/dsh-theme-synthwave/.pack.json 后重启宿主',
    '提示: 配置不支持本地绝对路径，媒体目录中的文件以裸文件名被引用。',
  ].join('\n')
}

// ── 路由 ──────────────────────────────────────────────────────────────────────

interface Route { name: string; wrap: (u: string) => string; dispatcher?: Dispatcher }

let envAgent: EnvHttpProxyAgent | null = null

/** 是否配置了代理环境变量（大小写两种形式都认；NO_PROXY 交给 undici 处理）。 */
function hasProxyEnv(): boolean {
  return !!(process.env.HTTPS_PROXY || process.env.https_proxy
    || process.env.HTTP_PROXY || process.env.http_proxy)
}

/**
 * 依序尝试的下载路由。
 * DSH_THEME_PACK_URL：显式指定完整下载地址时**独占**生效——不再回落其他路由
 * （用于离线恢复：既然 GitHub 整体不可达，静默回落只会重演同样的失败）。
 * 其余情况：用户代理 → 直连 → 公共加速代理。
 * DSH_THEME_PACK_PROXIES 可覆盖公共代理列表。
 */
function routes(): Route[] {
  const override = env('URL')
  if (override) return [{ name: 'URL 覆盖', wrap: () => override }]
  const r: Route[] = []
  if (hasProxyEnv()) {
    envAgent ??= new EnvHttpProxyAgent()
    r.push({ name: 'HTTP(S)_PROXY', wrap: u => u, dispatcher: envAgent })
  }
  r.push({ name: '直连', wrap: u => u })
  const proxies = (env('PROXIES') ?? PUBLIC_PROXIES.join(','))
    .split(',').map(s => s.trim()).filter(Boolean)
  for (const p of proxies) r.push({ name: p, wrap: u => `${p}/${u}` })
  return r
}

/** 从 /releases/latest 的 302 Location 提取 tag（如 v1.2.3）；不匹配返回 null。 */
export function parseLatestTagFromLocation(loc: string): string | null {
  return loc.match(/\/releases\/tag\/([^/?#]+)/)?.[1] ?? null
}

/** 解析 latest 的 tag：读 302 Location；失败不阻断（退回 releases/latest/download 别名直链）。 */
async function resolveTag(rt: Route): Promise<string | null> {
  try {
    const res = await undiciFetch(rt.wrap(`https://github.com/${REPO}/releases/latest`), {
      redirect: 'manual',
      dispatcher: rt.dispatcher,
      signal: AbortSignal.timeout(RESOLVE_TIMEOUT),
    })
    return parseLatestTagFromLocation(res.headers.get('location') ?? '')
  } catch { return null }
}

const readPartMeta = (): { tag?: string } | null => {
  try { return JSON.parse(readFileSync(partMetaFile(), 'utf8')) } catch { return null }
}

/** 单条路由下载：卡死检测（15s 无新数据 abort）+ Range 续传（.part 记录所属 tag，换版本即弃）。 */
async function downloadZip(rt: Route, tag: string, onProgress?: ProgressCb): Promise<void> {
  const url = tag === 'unknown'
    ? rt.wrap(`https://github.com/${REPO}/releases/latest/download/${ASSET}`)
    : rt.wrap(`https://github.com/${REPO}/releases/download/${tag}/${ASSET}`)
  const partMeta = readPartMeta()
  const start = partMeta?.tag === tag && existsSync(zipPart()) ? statSync(zipPart()).size : 0

  const ctrl = new AbortController()
  let watchdog: NodeJS.Timeout | undefined
  const bump = () => {
    clearTimeout(watchdog)
    watchdog = setTimeout(() => ctrl.abort(new Error('15s 无新数据（网络卡死）')), STALL_MS)
  }
  const timer = setTimeout(() => ctrl.abort(new Error('单次尝试超时（将由续传接力）')), ATTEMPT_TIMEOUT)
  try {
    const res = await undiciFetch(url, {
      redirect: 'follow',
      dispatcher: rt.dispatcher,
      signal: ctrl.signal,
      headers: start > 0 ? { Range: `bytes=${start}-` } : {},
    })
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
    let offset = start
    if (start > 0 && res.status !== 206) { unlinkSync(zipPart()); offset = 0 } // 对端不认 Range：整段重来
    const total = offset + Number(res.headers.get('content-length') ?? 0)
    let received = offset
    bump()
    const meter = new Transform({
      transform(chunk, _e, cb) {
        received += chunk.length
        onProgress?.(received, total)
        bump()
        cb(null, chunk)
      },
    })
    await pipeline(Readable.fromWeb(res.body as any), meter,
      createWriteStream(zipPart(), { flags: offset > 0 ? 'a' : 'w' }))
    writeFileSync(partMetaFile(), JSON.stringify({ tag }))
  } finally {
    clearTimeout(timer)
    clearTimeout(watchdog)
  }
}

export interface FetchOptions {
  /** true：忽略缓存强制重下。 */
  force?: boolean
  onProgress?: ProgressCb
  /** postinstall 限时：到点即止，.part 留给下次续传，避免挂死用户安装。 */
  maxDurationMs?: number
}

/** 确保缓存中有 resource_pack.zip；已缓存且非 force 直接返回（不联网）。 */
export async function fetchPack(opts: FetchOptions = {}): Promise<string> {
  if (!opts.force && existsSync(zipPath())) return zipPath()
  const deadline = opts.maxDurationMs ? Date.now() + opts.maxDurationMs : Infinity
  const errors: string[] = []
  mkdirSync(cacheRoot(), { recursive: true })
  for (const rt of routes()) {
    if (Date.now() > deadline) break
    try {
      // URL 覆盖路由不解析 tag（wrap 忽略入参，直接使用覆盖地址）。
      const tag = rt.name === 'URL 覆盖' ? 'unknown' : ((await resolveTag(rt)) ?? 'unknown')
      await downloadZip(rt, tag, opts.onProgress)
      try { unlinkSync(zipPath()) } catch { /* 旧 zip 可能不存在 */ }
      renameSync(zipPart(), zipPath()) // .part 原子转正
      try { unlinkSync(partMetaFile()) } catch { /* 分片元数据已无用 */ }
      return zipPath()
    } catch (e: any) {
      try { unlinkSync(zipPart()) } catch { /* 损坏分片不参与续传 */ }
      errors.push(`${rt.name}: ${String((e as Error)?.message || e)}`)
    }
  }
  throw new Error(`资源包下载失败：\n${errors.map(e => '  · ' + e).join('\n')}\n\n${manualHelp()}`)
}

/** 解压 zip 到指定目录。yauzl 流式逐条目读取（100MB 级包内存占用平稳），
 *  校验条目路径防止 zip-slip；损坏 zip 在 open/读流阶段抛错，由调用方换路由重下。 */
export function unzipZip(zipPath: string, dir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err !== null || zipfile === undefined) return reject(err ?? new Error('无法打开资源包'))
      const root = path.resolve(dir) + path.sep
      let failed = false
      const fail = (e: unknown) => {
        if (failed) return
        failed = true
        zipfile.close()
        reject(e)
      }
      zipfile.on('error', fail)
      zipfile.on('end', () => { if (!failed) resolve() })
      zipfile.on('entry', (entry: { fileName: string }) => {
        const target = path.resolve(dir, entry.fileName)
        if (!target.startsWith(root)) return fail(new Error('资源包内含非法路径（zip-slip）：' + entry.fileName))
        if (entry.fileName.endsWith('/')) {
          mkdir(target, { recursive: true }).then(() => zipfile.readEntry()).catch(fail)
          return
        }
        zipfile.openReadStream(entry as any, (err2, rs) => {
          if (err2 !== null || rs === undefined) return fail(err2 ?? new Error('无法读取资源包条目：' + entry.fileName))
          mkdir(path.dirname(target), { recursive: true })
            .then(() => {
              const ws = createWriteStream(target)
              rs.on('error', fail)
              ws.on('error', fail)
              ws.on('finish', () => zipfile.readEntry())
              rs.pipe(ws)
            })
            .catch(fail)
        })
      })
      zipfile.readEntry()
    })
  })
}

/** 解压 zip 到缓存下的临时目录；返回目录路径（调用方用完自行删除）。 */
export async function extractPack(zip: string): Promise<string> {
  const dir = path.join(cacheRoot(), 'extracted')
  await rm(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  await unzipZip(zip, dir)
  return dir
}

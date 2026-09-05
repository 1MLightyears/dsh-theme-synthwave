// dsh-theme-synthwave 宿主（Node）端入口：注册 HTTP 路由，负责配置文件的创建/读取/编辑、
// 媒体文件的上传与静态服务，以及“打开配置文件”等系统交互。浏览器端见 src/client/index.ts。

import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { parseJsonc, applyConfigEdit, applyConfigRemove, applyConfigSetScalar, extractSources } from './jsonc.ts'
import {
  basename,
  MAX_UPLOAD_BYTES,
  mimeOf,
  reconcileMedia,
  sanitizeName,
  uniqueFilePath,
  validExtFor,
} from './media.ts'
import { bootstrapPack } from './packInstall.ts'
import { readBody, readJsonBody } from './http.ts'
import { profileDirFromBaseUrl, openPath } from './system.ts'
import { CONFIG_FILENAME, DEFAULT_CONFIG_JSONC, DEFAULTS, EXAMPLE_CONFIG_PATH } from './config.ts'

/** 宿主端排错日志前缀，便于在宿主进程输出中 grep 本插件。 */
const LOG_PREFIX = '[dsh-theme-synthwave]'

/** 输出一条宿主端排错日志（交互逻辑前调用，方便定位请求卡在哪一步）。 */
function log(message: string): void {
  console.log(LOG_PREFIX + ' ' + message)
}

/** 合法的自动播放策略取值。 */
const AUTOPLAY_VALUES = ['always', 'wifi-only', 'never']

/** 归一化 autoplay：非法值回退 'never'（默认策略），不静默放行垃圾值。 */
function normalizeAutoplay(v: unknown): string {
  return typeof v === 'string' && AUTOPLAY_VALUES.indexOf(v) !== -1 ? v : 'never'
}

/** 归一化 cacheDays：非有限非负数回退 30。 */
function normalizeCacheDays(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 30
}

/** 轮播间隔下限：更小的值会被浏览器钳到 ~4ms，轮播变成狂闪。 */
const MIN_INTERVAL_MS = 1000

/** 归一化轮播间隔：非法回退 8000；过小钳制到下限并记入 issues（不静默）。 */
function clampIntervalMs(v: unknown, issues: string[]): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 8000
  const n = Math.round(v)
  if (n < MIN_INTERVAL_MS) {
    issues.push('"background.images.intervalMs" 小于 ' + MIN_INTERVAL_MS + 'ms，已钳制为 ' + MIN_INTERVAL_MS + 'ms')
    return MIN_INTERVAL_MS
  }
  return n
}

/** 以 DEFAULTS 为基底合并用户配置；结构非法的字段回退默认值，并把每次回退记入 issues（不静默吞掉）。 */
function mergeConfig(parsed: any, issues: string[]): any {
  const objOk = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
  if (!objOk) issues.push('配置顶层应为 JSON 对象，已整体回退默认值')
  const p = objOk ? parsed : {}
  const pBg = p.background === undefined ? {} : p.background
  const bgOk = typeof pBg === 'object' && pBg !== null && !Array.isArray(pBg)
  if (p.background !== undefined && !bgOk) issues.push('"background" 应为对象，已回退默认值')
  const pVideo = bgOk && pBg.video !== undefined ? pBg.video : undefined
  const videoOk = pVideo === undefined || (typeof pVideo === 'object' && pVideo !== null && !Array.isArray(pVideo))
  if (!videoOk) issues.push('"background.video" 应为对象，已回退默认值')
  const pImages = bgOk && pBg.images !== undefined ? pBg.images : undefined
  const imagesOk = pImages === undefined || (typeof pImages === 'object' && pImages !== null && !Array.isArray(pImages))
  if (!imagesOk) issues.push('"background.images" 应为对象，已回退默认值')
  const pPaths = imagesOk && pImages && pImages.paths !== undefined ? pImages.paths : undefined
  const pathsOk = Array.isArray(pPaths)
  if (pPaths !== undefined && !pathsOk) issues.push('"background.images.paths" 应为字符串数组，已回退默认值')
  const pGlow = p.textGlow === undefined ? {} : p.textGlow
  const glowOk = typeof pGlow === 'object' && pGlow !== null && !Array.isArray(pGlow)
  if (p.textGlow !== undefined && !glowOk) issues.push('"textGlow" 应为对象，已回退默认值')
  return {
    ...DEFAULTS, ...(objOk ? p : {}),
    textGlow: { ...DEFAULTS.textGlow, ...(glowOk ? pGlow : {}) },
    background: {
      ...DEFAULTS.background, ...(bgOk ? pBg : {}),
      video: { ...DEFAULTS.background.video, ...(videoOk && pVideo ? pVideo : {}) },
      images: {
        ...DEFAULTS.background.images, ...(imagesOk && pImages ? pImages : {}),
        // paths 单独收口：字符串等非法类型会被 for..of 按字符迭代后静默消失，必须显式拦下。
        paths: pathsOk ? pPaths : [...DEFAULTS.background.images.paths],
      },
    },
  }
}

export function apply(ctx: any): void {
  ctx.inject(['webServer', 'fs'], (c: any) => {
    const fs = c.fs
    const webServer = c.webServer

    // Step 1. 先确认本地文件情况：profile 目录与配置文件路径。
    // baseUrl 只在根上下文上存在（boot() 写入的 file URL）；c.root 与 ctx.root 是同一个根对象，
    // 其余取值形态在插件所在的子上下文上恒为 undefined——单臂即可，不做四重猜测。
    const profileDir = profileDirFromBaseUrl(c.root?.baseUrl)
    const configPath = profileDir ? join(profileDir, CONFIG_FILENAME) : null
    log('插件加载，profile 目录：' + (profileDir || '未知'))

    const nameToTarget = new Map<string, any>()
    const MEDIA_ROOT = profileDir ? join(profileDir, 'dsh-theme-synthwave') : null
    const KIND_DIR: Record<'video' | 'image', string> = { video: 'video', image: 'images' }

    /** 返回某媒体类型（video/image）在 profile 下的存储目录。 */
    function mediaDirOf(kind: 'video' | 'image'): string | null {
      return MEDIA_ROOT ? join(MEDIA_ROOT, KIND_DIR[kind]) : null
    }

    /** 尝试把 path 解析为已存在的本地文件；不存在则返回 null。 */
    async function resolveExisting(path: string, cwdOpts: any): Promise<any> {
      try {
        const t = await fs.resolve(String(path), cwdOpts)
        if (await fs.stat(t)) return t
      } catch (e) { /* 文件不存在或解析失败，忽略 */ }
      return null
    }

    /** 确保 profile 配置文件存在：不存在则以示例为模板新建（wx 独占创建，绝不覆盖已有配置）。 */
    async function ensureConfigFile(): Promise<string | null> {
      if (configPath === null) return null
      const example = DEFAULT_CONFIG_JSONC
      try {
        await mkdir(dirname(configPath), { recursive: true })
        // 独占创建：已有用户配置时写入会被拒绝，从而保留用户修改。
        await writeFile(configPath, example, { flag: 'wx' })
        log('已新建配置文件：' + configPath)
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') {
          console.error('dsh-theme-synthwave: config create failed:', (e as Error)?.message)
        }
      }
      return configPath
    }

    /** 读取并合并配置：以 DEFAULTS 为基底逐层合并用户配置；同时返回原文供容错提取媒体引用、
     *  issues 汇集"非法字段已回退默认值"的记录（随 /synthwave-theme-config 透出，不静默）。 */
    async function readConfig(): Promise<{ cfg: any; raw: string | null; issues: string[] }> {
      let cfg = DEFAULTS
      let raw: string | null = null
      const issues: string[] = []
      try {
        const file = await ensureConfigFile()
        if (file !== null) {
          raw = await readFile(file, 'utf8')
          cfg = mergeConfig(parseJsonc(raw), issues)
        }
      } catch (e) {
        // 解析/读取失败：整体回退默认值（/raw 接口的 parseError 与卡片黄条会同步提示用户）。
        issues.push('配置文件解析或读取失败，已整体回退默认值')
        console.error('dsh-theme-synthwave: config read failed:', (e as Error)?.message)
      }
      return { cfg, raw, issues }
    }

    /** 读取动态背景浏览器缓存天数（0=不缓存，默认 30 天），供媒体响应头 Cache-Control 使用。 */
    async function readCacheDays(): Promise<number> {
      // readConfig 内部已全量兜底、不会 reject；这里只需校验用户可能写出的非法值。
      const { cfg } = await readConfig()
      return normalizeCacheDays(cfg.background.video.cacheDays)
    }

    /** 解析单个媒体引用：URL 原样返回，裸文件名解析到对应媒体目录。 */
    async function resolveMedia(kind: 'video' | 'image', p: string): Promise<any> {
      const s = String(p).trim()
      if (/^https?:\/\//i.test(s)) return s
      const dir = mediaDirOf(kind)
      if (!dir) return null
      return resolveExisting(s, { cwd: dir })
    }

    /** 把配置里的媒体引用注册到 nameToTarget，并生成浏览器可访问的 /synthwave-theme-media URL。 */
    async function registerMedia(cfg: any): Promise<{ video: any; images: string[] }> {
      nameToTarget.clear()
      const resolveOne = async (kind: 'video' | 'image', p: string): Promise<{ url: string; size?: number } | string | null> => {
        const t = await resolveMedia(kind, p)
        if (t === null) return null
        if (typeof t === 'string') return t
        const name = sanitizeName(basename(fs.processPath(t)))
        const seg = KIND_DIR[kind]
        nameToTarget.set(seg + ':' + name, t)
        const url = '/synthwave-theme-media/' + seg + '/' + encodeURIComponent(name)
        // 本地文件可读取出精确字节数（供前端流量决策使用）；远程 URL 无 size，由前端标注"大小未知"。
        try {
          const info: any = await fs.stat(t)
          // fs 服务契约（@deepseek-ai/dsh-fs 的 FsInfo）只有 { version, type, size? }：
          // 不存在 bytes/mtime*/lastModified 字段，不要猜测其他形状。
          const size = info && typeof info.size === 'number' ? info.size : undefined
          return { url, size }
        } catch { /* stat 失败时仅返回 URL */ }
        return url
      }

      /** 把 resolveOne 的结果规整为 { url, size? } 描述。 */
      const norm = (r: string | { url: string; size?: number } | null): { url: string; size?: number } | null =>
        typeof r === 'string' ? { url: r } : r

      // 视频：解析 path 字段，成功则组装视频播放配置。
      let video: any = null
      const vpath = cfg.background.video.path
      if (vpath) {
        const r = norm(await resolveOne('video', vpath))
        if (r && r.url) {
          video = {
            url: r.url,
            loop: cfg.background.video.loop !== false,
            muted: cfg.background.video.muted !== false,
            objectFit: cfg.background.video.objectFit || 'cover',
            // 自动播放策略（always|wifi-only|never）与缓存天数（0=不缓存），非法值归一化到默认。
            autoplay: normalizeAutoplay(cfg.background.video.autoplay),
            cacheDays: normalizeCacheDays(cfg.background.video.cacheDays),
            // 视频大小（字节）；远程 URL 为 undefined（前端标注未知）。
            size: typeof r.size === 'number' ? r.size : undefined,
          }
        }
      }

      // 图片：由于可能有多张，逐一解析 path 并收集可用 URL。
      const images: string[] = []
      for (const p of (cfg.background.images.paths || [])) {
        const r = norm(await resolveOne('image', p))
        if (r && r.url) images.push(r.url)
      }

      return { video, images }
    }

    /** 组装 /synthwave-theme-config 响应中与"媒体解析结果"无关的公共部分。
     *  正常路径与降级路径共用本函数，杜绝手写兜底对象与真实输出漂移。 */
    function baseConfigPayload(cfg: any, sources: { video: string; images: string[] }, issues: string[]): any {
      return {
        configPath,
        textGlow: cfg.textGlow,
        background: {
          // 动态背景自动播放策略与浏览器缓存天数（透传给前端用于流量决策）。
          videoAutoplay: normalizeAutoplay(cfg.background.video.autoplay),
          videoCacheDays: normalizeCacheDays(cfg.background.video.cacheDays),
          imagesAlpha: typeof cfg.background.images.alpha === 'number' ? cfg.background.images.alpha : 0.85,
          slideshow: {
            intervalMs: clampIntervalMs(cfg.background.images.intervalMs, issues),
            order: cfg.background.images.order === 'random' ? 'random' : 'sequential',
          },
          baseAlpha: typeof cfg.background.baseAlpha === 'number' ? cfg.background.baseAlpha : 0.5,
          blur: typeof cfg.background.blur === 'number' ? cfg.background.blur : 2,
          defaultEffect: typeof cfg.background.defaultEffect === 'number' ? cfg.background.defaultEffect : 1,
        },
        fontScale: typeof cfg.fontScale === 'number' ? cfg.fontScale : 1.06,
        sources,
        configIssues: issues,
      }
    }

    /** 组装浏览器端 /synthwave-theme-config 返回的完整配置。 */
    async function buildMediaConfig(): Promise<any> {
      const { cfg, raw, issues } = await readConfig()
      const { video, images } = await registerMedia(cfg)
      // 原始媒体引用：从容错提取，即使配置整体解析失败也能展示/移除媒体记录。
      const sources = raw !== null ? extractSources(raw) : { video: '', images: [] as string[] }
      const payload = baseConfigPayload(cfg, sources, issues)
      payload.background.video = video
      payload.background.images = images
      return payload
    }

    // 删除从配置“裸文件名”引用中消失的媒体文件的清理逻辑已提升为 media.ts 的导出函数
    // reconcileMedia(profileDir, oldRaw, newRaw)——供上方各配置写入接口与资源包落装
    // （packInstall.ts）共用同一份实现，避免两处漂移。

    // Step 2. 注册静态媒体服务：按 seg:name 路由返回图片/视频字节。
    const unregisterMedia = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-media',
      handler: async (req: any, res: any) => {
        log('媒体请求：' + req.url)
        try {
          const raw = String(req.url || '').split('?')[0]
          const rest = raw.slice('/synthwave-theme-media/'.length)
          const slash = rest.indexOf('/')
          const seg = slash === -1 ? rest : rest.slice(0, slash)
          const name = decodeURIComponent(slash === -1 ? '' : rest.slice(slash + 1))
          const target = nameToTarget.get(seg + ':' + name)
          if (!target) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return }
          // 条件缓存：用 ETag（fs version = dev:ino:size:mtimeNs:ctimeNs）做重验证，
          // 未变化的媒体直接回 304，避免大文件重复下载。
          const info = await fs.stat(target)
          const etag = info ? '"' + String(info.version) + '"' : null
          // 缓存策略：读取 background.video.cacheDays（0=不缓存，否则为 N 天）。
          const cacheDays = await readCacheDays()
          const cacheControl = cacheDays > 0 ? ('public, max-age=' + (cacheDays * 86400)) : 'no-store'
          const inm = req.headers && req.headers['if-none-match']
          if (etag !== null && typeof inm === 'string' && inm === etag) {
            res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl })
            res.end()
            return
          }
          const bytes = await fs.readBytes(target, undefined, 512 * 1024 * 1024)
          const headers: Record<string, string> = {
            'Content-Type': mimeOf(name),
            'Content-Length': String(bytes.length),
            'Cache-Control': cacheControl,
          }
          if (etag !== null) headers.ETag = etag
          res.writeHead(200, headers)
          res.end(bytes)
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end(String((e as Error)?.message || e)) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterMedia)

    // Step 3. 注册配置读取服务：向浏览器返回合并后的媒体配置。
    const unregisterConfig = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config',
      handler: async (_req: any, res: any) => {
        log('配置请求：/synthwave-theme-config')
        try {
          const cfg = await buildMediaConfig()
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
          res.end(JSON.stringify(cfg))
        } catch (e) {
          // 降级响应与正常响应同构（同一个组装函数），并以 500 明示故障，
          // 不再伪装成 200"未配置媒体"掩盖宿主端异常。
          try {
            const issues = ['配置读取失败：' + String((e as Error)?.message || e)]
            const payload = baseConfigPayload(DEFAULTS, { video: '', images: [] }, issues)
            payload.background.video = null
            payload.background.images = []
            payload.degraded = true
            res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
            res.end(JSON.stringify(payload))
          } catch (e2) { /* ignore */ }
        }
      },
    })

    // Step 4. 注册交互接口：打开配置、读取原文、保存、设置媒体源、打开示例、上传媒体。
    const unregisterOpenConfig = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config/open',
      handler: async (_req: any, res: any) => {
        log('交互：打开当前 profile 配置文件')
        try {
          const file = await ensureConfigFile()
          if (file === null) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'profile config path unavailable' }))
            return
          }
          const ok = await openPath(file)
          res.writeHead(ok ? 200 : 500, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(ok ? { ok: true, path: file } : { ok: false, error: 'OS opener failed', path: file }))
        } catch (e) {
          try {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: String((e as Error)?.message || e) }))
          } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterOpenConfig)

    const unregisterRawConfig = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config/raw',
      handler: async (_req: any, res: any) => {
        log('交互：读取配置原文')
        try {
          const file = await ensureConfigFile()
          if (file === null) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'profile config path unavailable' }))
            return
          }
          const raw = await readFile(file, 'utf8')
          // 解析失败时仍返回原文，便于用户在编辑器里修复；parseError 供前端展示兜底提示。
          let parseError = false
          try { parseJsonc(raw) } catch { parseError = true }
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
          res.end(JSON.stringify({ ok: true, path: file, raw, parseError }))
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String((e as Error)?.message || e) })) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterRawConfig)

    const unregisterSaveConfig = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config/save',
      handler: async (req: any, res: any) => {
        log('交互：保存配置原文')
        try {
          const body = await readJsonBody(req)
          if (body === null || typeof body.raw !== 'string') {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'invalid body' }))
            return
          }
          try { parseJsonc(body.raw) } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'JSONC 解析失败：' + String((e as Error)?.message || e) }))
            return
          }
          const file = await ensureConfigFile()
          if (file === null) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'profile config path unavailable' }))
            return
          }
          const oldRaw = await readFile(file, 'utf8')
          await writeFile(file, body.raw, 'utf8')
          await reconcileMedia(profileDir, oldRaw, body.raw)
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, path: file }))
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String((e as Error)?.message || e) })) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterSaveConfig)

    const unregisterSetSource = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config/set',
      handler: async (req: any, res: any) => {
        log('交互：设置媒体源')
        try {
          const body = await readJsonBody(req)
          const kind = body && (body.kind === 'video' || body.kind === 'image') ? body.kind : null
          const value = body && typeof body.value === 'string' ? body.value.trim() : ''
          if (kind === null || value === '') {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '参数无效：需要 kind（video|image）与非空 value' }))
            return
          }
          const isUrl = /^https?:\/\//i.test(value)
          const isBare = !/[\/\\]/.test(value) && value !== '.' && value !== '..'
          if (!isUrl && !isBare) {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '只接受 http(s) URL 或裸文件名（文件需位于 dsh-theme-synthwave/images 或 video 目录）' }))
            return
          }
          const file = await ensureConfigFile()
          if (file === null) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'profile config path unavailable' }))
            return
          }
          const raw = await readFile(file, 'utf8')
          const next = applyConfigEdit(raw, kind, value)
          await writeFile(file, next, 'utf8')
          await reconcileMedia(profileDir, raw, next)
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, path: file }))
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String((e as Error)?.message || e) })) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterSetSource)

    // 设置动态背景选项（autoplay 策略 / 缓存天数 cacheDays）。
    const unregisterSetVideoOptions = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config/video-options',
      handler: async (req: any, res: any) => {
        log('交互：设置动态背景选项')
        try {
          const body = await readJsonBody(req)
          const autoplay = body && (body.autoplay === 'always' || body.autoplay === 'wifi-only' || body.autoplay === 'never') ? body.autoplay : null
          const cacheDays = body && typeof body.cacheDays === 'number' && isFinite(body.cacheDays) && body.cacheDays >= 0 ? Math.round(body.cacheDays) : null
          if (autoplay === null && cacheDays === null) {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '参数无效：需要 autoplay（always|wifi-only|never）或 cacheDays（非负整数）' }))
            return
          }
          const file = await ensureConfigFile()
          if (file === null) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'profile config path unavailable' }))
            return
          }
          let raw = await readFile(file, 'utf8')
          const applyOne = (prop: string, val: string | number): boolean => {
            const next = applyConfigSetScalar(raw, 'video', prop, val)
            if (next !== null) { raw = next; return true }
            return false
          }
          const applied: string[] = []
          if (autoplay !== null && applyOne('autoplay', autoplay)) applied.push('autoplay')
          if (cacheDays !== null && applyOne('cacheDays', cacheDays)) applied.push('cacheDays')
          if (applied.length === 0) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '配置写入失败：未找到 background.video 对象' }))
            return
          }
          const next = raw
          await writeFile(file, next, 'utf8')
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, path: file, applied }))
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String((e as Error)?.message || e) })) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterSetVideoOptions)

    // 移除视频/图片记录。
    const unregisterRemove = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config/remove',
      handler: async (req: any, res: any) => {
        log('交互：移除媒体记录')
        try {
          const body = await readJsonBody(req)
          const kind = body && (body.kind === 'video' || body.kind === 'image') ? body.kind : null
          const value = body && typeof body.value === 'string' ? body.value : ''
          if (kind === null || (kind === 'image' && value === '')) {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '参数无效：需要 kind（video|image）；image 还需要非空 value' }))
            return
          }
          const file = await ensureConfigFile()
          if (file === null) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'profile config path unavailable' }))
            return
          }
          const raw = await readFile(file, 'utf8')
          const next = applyConfigRemove(raw, kind, value)
          await writeFile(file, next, 'utf8')
          await reconcileMedia(profileDir, raw, next)
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, path: file }))
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String((e as Error)?.message || e) })) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterRemove)

    const unregisterOpenExample = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config/open-example',
      handler: async (_req: any, res: any) => {
        log('交互：打开示例配置')
        try {
          if (!existsSync(EXAMPLE_CONFIG_PATH)) {
            res.writeHead(404, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '示例配置文件不存在：' + EXAMPLE_CONFIG_PATH }))
            return
          }
          const ok = await openPath(EXAMPLE_CONFIG_PATH)
          res.writeHead(ok ? 200 : 500, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(ok ? { ok: true, path: EXAMPLE_CONFIG_PATH } : { ok: false, error: 'OS opener failed', path: EXAMPLE_CONFIG_PATH }))
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String((e as Error)?.message || e) })) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterOpenExample)

    // 上传文件功能，给上传视频和图片用。
    const unregisterUpload = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-upload',
      handler: async (req: any, res: any) => {
        log('交互：上传媒体')
        try {
          const url = new URL(String(req.url || ''), 'http://x')
          const kindParam = url.searchParams.get('kind')
          const kind = kindParam === 'image' ? 'image' : kindParam === 'video' ? 'video' : null
          const name = url.searchParams.get('name') || ''
          if (kind === null || name === '') {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '参数无效：需要 kind（image|video）与 name' }))
            return
          }
          if (!validExtFor(kind, name)) {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '不支持的文件类型：' + name }))
            return
          }
          const body = await readBody(req, MAX_UPLOAD_BYTES)
          if (!body.ok) {
            // 超限与流错误是两种失效：前者 413 提示压缩文件，后者（客户端断开等）如实报 500。
            const tooLarge = body.reason === 'too-large'
            res.writeHead(tooLarge ? 413 : 500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: tooLarge ? '文件超过 512MB 上限' : '上传流读取失败（连接中断？）' }))
            return
          }
          const bytes = body.bytes
          const file = await ensureConfigFile()
          if (file === null) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'profile config path unavailable' }))
            return
          }
          const dir = mediaDirOf(kind)
          if (dir === null) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'profile config path unavailable' }))
            return
          }
          // 接下来写文件：先建目录，再用不冲突的路径落盘，并回写配置。
          await mkdir(dir, { recursive: true })
          const dest = uniqueFilePath(dir, sanitizeName(name))
          await writeFile(dest, bytes)
          const raw = await readFile(file, 'utf8')
          const next = applyConfigEdit(raw, kind, basename(dest))
          await writeFile(file, next, 'utf8')
          await reconcileMedia(profileDir, raw, next)
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, path: dest }))
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String((e as Error)?.message || e) })) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterUpload)

    // Step 5. 宿主插件加载时立即落地 profile 配置，确保文件在浏览器首次请求前就存在；
    // 并后台落装资源包（postinstall 已尽力预下载；此处幂等：.pack.json 标记存在即跳过。
    // 失败只记录含手动指引的日志，绝不阻塞插件加载——浏览器端继续用无配置默认 fallback）。
    void ensureConfigFile()
    if (profileDir !== null) {
      void bootstrapPack({ profileDir, configPath, log })
        .catch((e: unknown) => log('资源包自动落装失败：' + String((e as Error)?.message || e)))
    }

    c.effect(() => unregisterConfig)
  })
}

// ── 资源包工具的公共再导出 ────────────────────────────────────────────────────
// 供 scripts/postinstall.mjs 与 test/ 复用（直接按文件路径 import lib/index.js，
// 不经 cordis 加载器）。lib 因此保持单一 node 产物：多入口会触发 rolldown chunk
// 拆分，产出带内容哈希的 chunk 文件名，徒增发布与 git 噪音。
export { fetchPack, extractPack, manualHelp, parseLatestTagFromLocation, cacheRoot } from './pack.ts'
export { bootstrapPack, applyPack } from './packInstall.ts'
export type { ApplyPackOptions, BootstrapPackOptions } from './packInstall.ts'

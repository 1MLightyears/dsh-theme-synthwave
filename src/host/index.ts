// dsh-theme-synthwave 宿主（Node）端入口：注册 HTTP 路由，负责配置文件的创建/读取/编辑、
// 媒体文件的上传与静态服务，以及“打开配置文件”等系统交互。浏览器端见 src/client/index.ts。

import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// 必须第一：见 shim.ts 注释（jimp-compact / webp-wasm 的产物需要全局 __dirname）。
import './shim.ts'
import { parseJsonc, applyConfigEdit, applyConfigRemove, applyConfigReorderImages, extractSources } from './jsonc.ts'
import {
  basename,
  extOf,
  MAX_UPLOAD_BYTES,
  mimeOf,
  reconcileMedia,
  sanitizeName,
  uniqueFilePath,
  validExtFor,
} from './media.ts'
import { classifyImageExt, ensureThumbnail, findThumbnail, isThumbnailFailureCached } from './thumb.ts'
import { bootstrapPack } from './packInstall.ts'
import { readBody, readJsonBody } from './http.ts'
import { profileDirFromBaseUrl, openPath } from './system.ts'
import { CONFIG_FILENAME, DEFAULT_CONFIG_JSONC, DEFAULTS, EXAMPLE_CONFIG_PATH } from './config.ts'
import { SPLASH_TEXT_MAX, normalizeSplashText } from '../shared/splash.ts'
import { normalizeSplashMode } from '../shared/splashGate.ts'
import { buildSplashInjections, normalizeSplashBootInject, readSplashBootConfigSync } from './splashBoot.ts'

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
  const pSplash = p.splash === undefined ? {} : p.splash
  const splashOk = typeof pSplash === 'object' && pSplash !== null && !Array.isArray(pSplash)
  if (p.splash !== undefined && !splashOk) issues.push('"splash" 应为对象，已回退默认值')
  const splashMode = normalizeSplashMode(splashOk ? pSplash.mode : undefined)
  if (splashOk && pSplash.mode !== undefined && splashMode === 'once' && pSplash.mode !== 'once') {
    issues.push('"splash.mode" 非法（应为 always|once|off），已回退默认值 once')
  }
  const splashText = normalizeSplashText(splashOk ? pSplash.text : undefined)
  if (splashOk && pSplash.text !== undefined && typeof pSplash.text !== 'string') {
    issues.push('"splash.text" 应为字符串，已回退默认值')
  } else if (typeof pSplash.text === 'string' && Array.from(pSplash.text.trim()).length > SPLASH_TEXT_MAX) {
    issues.push('"splash.text" 超过 ' + SPLASH_TEXT_MAX + ' 个字符，已截断显示')
  }
  const splashBootInject = normalizeSplashBootInject(splashOk ? pSplash.bootInject : undefined)
  if (splashOk && pSplash.bootInject !== undefined && typeof pSplash.bootInject !== 'boolean') {
    issues.push('"splash.bootInject" 应为布尔值，已回退默认值 true')
  }
  return {
    ...DEFAULTS, ...(objOk ? p : {}),
    textGlow: { ...DEFAULTS.textGlow, ...(glowOk ? pGlow : {}) },
    splash: { ...DEFAULTS.splash, ...(splashOk ? pSplash : {}), mode: splashMode, text: splashText, bootInject: splashBootInject },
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

    // 开屏预注入：DSH 每次渲染 index.html 时 emit 'webserver/index-inject'，监听者只追加
    // 自己的结构化行（公开服务接口，ui-theme / shortcuts 等第一方插件同款用法）。
    // 这里只 append 本插件行、内部全 try/catch：失败只记日志并退化为浏览器端兜底，
    // 绝不改写其它插件的行、也不让异常冒泡进宿主的 index 渲染。
    // 能力检测：极简 cordis 替身（如测试里的假上下文）没有 on() 时安静跳过。
    if (typeof c.on === 'function') {
      c.on('webserver/index-inject', (table: any[]) => {
        try {
          if (!Array.isArray(table)) return
          const boot = readSplashBootConfigSync(configPath)
          if (boot === null) return
          for (const row of buildSplashInjections(boot)) table.push(row)
        } catch (e) {
          log('开屏预注入失败，退化为客户端开屏：' + String((e as Error)?.message || e))
        }
      })
    }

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
        // 开屏动画：always=每次打开都播；once=仅下一次打开播一次；off=关闭。
        // text=屏幕中央的故障脉冲文字（空字符串=不显示文字、亮线回正中）。
        splash: {
          mode: normalizeSplashMode(cfg.splash && cfg.splash.mode),
          text: normalizeSplashText(cfg.splash && cfg.splash.text),
          bootInject: normalizeSplashBootInject(cfg.splash && cfg.splash.bootInject),
        },
        // 原始配置项形状的完整记录：浏览器端据此创建/灌入“配置记录对象”，
        // 也是 /save 解锁及后续整体序列化写回的数据源。
        config: cfg,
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

    // Step 2.5. 注册缩略图服务：命中缓存直接回；未命中则 host 现场生成（jimp-compact /
    // webp-wasm）后落盘再回；远程 URL、avif 等不支持的引用一律 404 —— 前端据此画占位图
    //（设计约定：缩略图只为 host 本地文件生成，绝不在浏览器里拉原图）。
    // 占位图 SVG 从包内 resources/ 提供，前端用 CSS mask 着色，天然跟随深浅色主题。
    const placeholderSvg = new URL('../resources/image.svg', import.meta.url)

    /** 读取缩略图/占位图文件并带缓存头回包。 */
    const serveThumbFile = async (res: any, file: string, mime: string, cacheDays: number): Promise<void> => {
      const bytes = await readFile(file)
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': String(bytes.length),
        'Cache-Control': 'public, max-age=' + cacheDays,
      })
      res.end(bytes)
    }

    const unregisterThumb = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-thumb',
      handler: async (req: any, res: any) => {
        const raw = String(req.url || '').split('?')[0]
        try {
          if (raw === '/synthwave-theme-thumb/placeholder.svg') {
            await serveThumbFile(res, fileURLToPath(placeholderSvg), 'image/svg+xml', 86400)
            return
          }
          const prefix = '/synthwave-theme-thumb/image/'
          if (!raw.startsWith(prefix) || raw.length === prefix.length) {
            res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return
          }
          let ref = ''
          try { ref = decodeURIComponent(raw.slice(prefix.length)) } catch { ref = '' }
          log('缩略图请求：' + ref)
          if (ref === '' || /^https?:\/\//i.test(ref) || /[/\\]/.test(ref) || ref === '.' || ref === '..') {
            res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('unsupported ref'); return
          }
          const ext = extOf(ref)
          if (classifyImageExt(ext) === 'unsupported') {   // avif 等：直接占位，不做无谓读盘
            res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('unsupported format'); return
          }
          if (profileDir === null) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('no profile'); return }
          // 1) 已有缓存 → 直接回（不读源文件）。
          const cached = await findThumbnail(profileDir, ref)
          if (cached !== null) { await serveThumbFile(res, cached, mimeOf(cached), 86400); return }
          if (isThumbnailFailureCached(profileDir, ref)) {
            res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('thumbnail failed'); return
          }
          // 2) 定位源文件：仅 host 本地裸文件名（远程 URL 在上面已排除）。
          const dir = mediaDirOf('image')
          if (dir === null) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('no media dir'); return }
          const target = await resolveExisting(ref, { cwd: dir })
          if (target === null) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('source missing'); return }
          const osPath = fs.processPath(target)
          // 3) SVG 是矢量：原文件直接当缩略图（浏览器按需缩放），无需栅格化。
          if (classifyImageExt(ext) === 'passthrough') {
            await serveThumbFile(res, osPath, 'image/svg+xml', 86400)
            return
          }
          // 4) 惰性生成：读源字节 → jimp/webp-wasm 处理 → 落盘 → 回包。
          const info: any = await fs.stat(target)
          const size = info && typeof info.size === 'number' ? info.size : 0
          if (size > 32 * 1024 * 1024) {   // 与 thumb.ts 的 MAX_SOURCE_BYTES 一致，超限直接占位
            res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('source too large'); return
          }
          const source = await readFile(osPath)
          const out = await ensureThumbnail(profileDir, ref, source, ext)
          if (out === null) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('generate failed'); return }
          await serveThumbFile(res, out, mimeOf(out), 86400)
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end(String((e as Error)?.message || e)) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterThumb)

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

    // 统一配置写入口：浏览器端把「配置记录对象」整体序列化后以 { raw } 传入；
    // 编辑器保存同样先反序列化进记录再走这里。因此不再有按字段保存的专用端点。
    const unregisterSaveConfig = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config/save',
      handler: async (req: any, res: any) => {
        log('交互：保存配置')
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

    // 图片顺序重排：把 images.paths 整体重写为给定顺序（自动保存时机之一）。
    const unregisterReorder = webServer.register({
      kind: 'prefix',
      path: '/synthwave-theme-config/reorder',
      handler: async (req: any, res: any) => {
        log('交互：重排图片顺序')
        try {
          const body = await readJsonBody(req)
          const next = body && Array.isArray(body.images) ? body.images : null
          if (next === null || next.some((x: any) => typeof x !== 'string')) {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '参数无效：需要 images（字符串数组）' }))
            return
          }
          const file = await ensureConfigFile()
          if (file === null) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: 'profile config path unavailable' }))
            return
          }
          const raw = await readFile(file, 'utf8')
          // 安全闸：新顺序必须与现有图片集合完全一致（防止错包/旧包把配置里的图片“改丢”）。
          const current = extractSources(raw).images
          const same = next.length === current.length &&
            [...next].sort().join('\u0000') === [...current].sort().join('\u0000')
          if (!same) {
            res.writeHead(409, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: '顺序与当前配置的图片集合不一致（可能页面已过期，请刷新后重试）' }))
            return
          }
          const out = applyConfigReorderImages(raw, next)
          await writeFile(file, out, 'utf8')
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, path: file }))
        } catch (e) {
          try { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String((e as Error)?.message || e) })) } catch (e2) { /* ignore */ }
        }
      },
    })
    c.effect(() => unregisterReorder)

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
          // 上传即预热缩略图（fire-and-forget：不拖慢上传响应；并发由 inflight 合并，
          // 与配置页随后发出的惰性请求去重）。失败无碍——惰性路径会再试并做负缓存。
          if (kind === 'image' && profileDir !== null) {
            const ref = basename(dest)
            void (async () => {
              if (await findThumbnail(profileDir, ref) !== null) return
              if (classifyImageExt(extOf(ref)) !== 'process') return
              const src = await readFile(dest)
              await ensureThumbnail(profileDir, ref, src, extOf(ref))
            })().catch((e) => log('上传缩略图预热失败：' + String((e as Error)?.message || e)))
          }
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
export { generateThumbnail, ensureThumbnail, findThumbnail, removeThumbnail, thumbKeyOf, classifyImageExt } from './thumb.ts'
export { applyConfigReorderImages } from './jsonc.ts'
export { reconcileMedia } from './media.ts'
export { bootstrapPack, applyPack } from './packInstall.ts'
export type { ApplyPackOptions, BootstrapPackOptions } from './packInstall.ts'

// ── 开屏预注入的测试/诊断面 ─────────────────────────────────────────────────
// 纯函数、无副作用；供 test/splash-boot.test.mjs 直接 import 校验注入行与生成脚本。
export { buildSplashInjections, readSplashBootConfigSync, normalizeSplashBootInject } from './splashBoot.ts'
export type { SplashBootConfig, SplashIndexInjection } from './splashBoot.ts'


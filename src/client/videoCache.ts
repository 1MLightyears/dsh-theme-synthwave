// 动态背景（视频）的加载/缓存工具：负责“流量决策”所需的信息——
// 1) 缓存元数据（源地址、字节大小、下载时间）存放于 localStorage（见 POINT-1 注释）；
// 2) 实际字节缓存使用 Cache Storage API（可枚举、可删除、可读大小，支撑“清理缓存”按钮）；
//    注意：Cache Storage 仅在安全上下文（HTTPS / localhost）暴露——远程 HTTP 访问没有
//    caches 对象，自有字节缓存整体失效，浏览器里唯一的“本地缓存”退化为 HTTP 缓存
//    （宿主端媒体响应带 Cache-Control: max-age=<cacheDays> 天）。因此“零流量可播”
//    的判定（isVideoCached）在 Cache Storage 之外还要探测 HTTP 缓存，并以
//    localStorage 元数据兜底，否则远程访问每次都会误弹“加载动态背景”按钮。
// 3) 网络连接判定（WiFi / 省流模式）用于自动播放策略。
//
// POINT-1：缓存元数据存放位置是 localStorage（关键：仅存元数据，字节不进 localStorage。
// localStorage 有约 5MB 上限，只能放下键值元数据，不能放视频本身）。
// 真正的视频字节走浏览器内置的 Cache Storage 桶 `dsh-theme-synthwave-media`，
// 这样既能复用、又能被“清理所有缓存动态背景”按钮精确枚举与删除并统计大小。

const META_KEY = 'dsh-theme-synthwave:video-meta'   // localStorage：{ [url]: { url, size?, savedAt } }
const CACHE_NAME = 'dsh-theme-synthwave-media'       // Cache Storage 桶：视频字节

interface VideoMeta { url: string; size?: number; savedAt: number }

/** 日志前缀，便于在 DevTools 控制台 grep 本模块的排错日志（与 OpenConfigCard 一致）。 */
const LOG_PREFIX = '[dsh-theme-synthwave]'

/** 输出一条浏览器端排错日志。 */
function log(message: string): void {
  console.log(LOG_PREFIX + ' ' + message)
}

/** 把字节数格式化为可读文案（“12.3 MB”“862 KB”“未知”）。 */
export function formatBytes(n: number | undefined | null): string {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return '未知'
  if (n < 1024) return Math.round(n) + ' B'
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = n
  let i = -1
  do { v /= 1024; i++ } while (v >= 1024 && i < units.length - 1)
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2
  return v.toFixed(digits) + ' ' + units[i]
}

/** 当前环境是否支持 Cache Storage（非安全上下文/旧浏览器没有该 API）。typeof 探测本身不会抛错。 */
function cachesAvailable(): boolean {
  return typeof caches !== 'undefined' && typeof caches.open === 'function'
}

/** 读取 localStorage 中的缓存元数据映射。 */
function readMetaMap(): Record<string, VideoMeta> {
  try {
    const s = localStorage.getItem(META_KEY)
    return s ? (JSON.parse(s) as Record<string, VideoMeta>) : {}
  } catch { return {} }
}

/** 写入单条缓存元数据（按 URL 作 key）。 */
function writeMeta(url: string, size?: number): void {
  try {
    const m = readMetaMap()
    m[url] = { url, size, savedAt: Date.now() }
    localStorage.setItem(META_KEY, JSON.stringify(m))
  } catch { /* localStorage 不可用或超限，忽略（不影响主流程） */ }
}

/** 判断当前网络是否可视为“WiFi”（非蜂窝、未开启省流）。无法判断时保守返回 false。 */
export function isWifi(): boolean {
  const nav: any = (navigator as any)
  // 仅标准化的 navigator.connection；mozConnection 已随 2018 年的 Firefox 移除、webkitConnection 从未存在，
  // 两者命不中出现，删除。Firefox/Safari 无该 API 时由下方 !conn 分支保守返回 false。
  const conn = nav.connection
  if (!conn) return false
  if (conn.saveData === true) return false
  const type = conn.type ?? conn.effectiveType
  if (typeof type === 'string') {
    if (type === 'wifi' || type === 'ethernet') return true
    if (type === 'cellular' || type === 'bluetooth') return false
    if (/cell|2g|3g|4g|5g|lte|hspa|edge/i.test(type)) return false
  }
  // Firefox 移动端 navigator.connection 支持有限：无信息时保守返回 false。
  return false
}

/** 决定是否自动播放：本机已有缓存则总是自动播放（不消耗流量），否则按 autoplay 策略。 */
export function shouldAutoplay(autoplay: string, cached: boolean): boolean {
  if (cached) return true
  if (autoplay === 'always') return true
  if (autoplay === 'wifi-only') return isWifi()
  return false
}

/** 检测 Cache Storage 桶中是否已缓存该 URL 的视频字节。 */
export async function hasCachedVideo(url: string): Promise<boolean> {
  if (!cachesAvailable()) return false
  try {
    const cache = await caches.open(CACHE_NAME)
    const resp = await cache.match(url)
    return resp !== undefined
  } catch { return false }
}

/**
 * 判定“本机已有该视频、零流量即可播放”，供自动播放决策使用。三层信号按可信度依次：
 * 1) Cache Storage 命中——自有字节缓存，必定零流量（仅安全上下文可用）；
 * 2) 浏览器 HTTP 缓存探测（fetch only-if-cached，探测本身绝不产生网络请求）——
 *    远程 HTTP 访问（非安全上下文）没有 Cache Storage，而宿主端媒体响应带
 *    Cache-Control: max-age，视频字节实际躺在 HTTP 缓存里，命中即零流量；
 * 3) localStorage 元数据兜底——only-if-cached 不受支持的旧浏览器上，若元数据
 *    记录时间仍落在 cacheDays 窗口内，视作“大概率仍在 HTTP 缓存”。
 * @param cacheDays 宿主端配置的浏览器缓存天数（0=不缓存）；非正数时只信 Cache Storage。
 */
export async function isVideoCached(url: string, cacheDays: number): Promise<boolean> {
  // 1) 自有 Cache Storage 命中：最可信，直接判“已缓存”。
  if (await hasCachedVideo(url)) {
    log('缓存判定① Cache Storage 命中（零流量）')
    return true
  }
  // cacheDays 归一化：仅当宿主端明确允许缓存（>0）时，HTTP 缓存 / 元数据信号才有意义
  // （cacheDays=0 时宿主端回 no-store，HTTP 缓存必然为空，凭元数据自动播放会白耗流量）。
  const days = (typeof cacheDays === 'number' && Number.isFinite(cacheDays) && cacheDays > 0)
    ? cacheDays
    : 0
  if (days <= 0) {
    log('缓存判定：cacheDays=' + cacheDays + '，不使用 HTTP 缓存/元数据信号（仅 Cache Storage）')
    return false
  }
  // 2) HTTP 缓存探测：结果权威（true/false 都直接采信，false 意味着确定要耗流量）。
  const probed = await probeHttpCache(url)
  if (probed !== null) {
    log('缓存判定② HTTP 缓存探测：' + (probed ? '命中（零流量）' : '确定未命中'))
    return probed
  }
  // 3) 探测不可用（跨源 URL / 浏览器不支持 only-if-cached）：退回元数据启发式。
  const fresh = metaFresh(url, days)
  log('缓存判定③ 元数据兜底：' + (fresh ? '命中（' + days + ' 天窗口内，大概率仍在 HTTP 缓存）' : '无记录或已过期'))
  return fresh
}

/**
 * 探测浏览器 HTTP 缓存中是否已有该视频：`cache: 'only-if-cached'` 按规范只读缓存、
 * 绝不发起真实网络请求——命中回存储的 200，未命中回 504，因此探测本身零流量。
 * 返回 true=命中、false=确定未命中、null=无法判定（跨源 URL / 浏览器不支持 / 其他异常）。
 */
async function probeHttpCache(url: string): Promise<boolean | null> {
  // 规范要求 only-if-cached 必须搭配 mode:'same-origin'，跨源 URL（外部视频直链）无法探测。
  let sameOrigin = false
  try { sameOrigin = new URL(url, location.href).origin === location.origin } catch { return null }
  if (!sameOrigin) {
    log('缓存判定② HTTP 缓存探测跳过：非同源 URL（' + url + '）')
    return null
  }
  try {
    const resp = await fetch(url, { cache: 'only-if-cached', mode: 'same-origin' })
    // 命中：缓存直接给出存储的 200；未命中：以 504 表达。其余状态不应出现，
    // 一律按“确定未命中”处理（保守：不据此零流量自动播放）。
    return resp.ok
  } catch {
    log('缓存判定② HTTP 缓存探测不可用（浏览器不支持 only-if-cached？），退回元数据兜底')
    return null
  }
}

/** localStorage 元数据兜底：记录存在且落在 cacheDays 天窗口内 ⇒ 大概率仍在 HTTP 缓存。 */
function metaFresh(url: string, days: number): boolean {
  const m = readMetaMap()[url]
  if (!m || typeof m.savedAt !== 'number') return false
  return Date.now() - m.savedAt < days * 86400 * 1000
}

/**
 * 取得视频可播放的对象 URL：
 * 优先从 Cache Storage 命中（usedCache=true，不再消耗流量），否则 fetch 下载、
 * 存入 Cache Storage 并写 localStorage 元数据（标注 POINT-1 的元数据来源）。
 * 返回 null 表示获取失败（此时由调用方回退为直接使用原 URL 让浏览器自行加载）。
 */
export async function obtainVideo(url: string): Promise<{ objectUrl: string; size?: number; usedCache: boolean } | null> {
  // 1) 命中本地缓存：直接复用字节，零流量。
  if (cachesAvailable()) {
    try {
      const cache = await caches.open(CACHE_NAME)
      const resp = await cache.match(url)
      if (resp) {
        const blob = await resp.clone().blob()
        return { objectUrl: URL.createObjectURL(blob), size: blob.size, usedCache: true }
      }
    } catch { /* 命中失败则走网络 */ }
  }
  // 2) 未命中：下载并写入缓存。
  try {
    const resp = await fetch(url)
    if (!resp.ok) return null
    if (cachesAvailable()) {
      try {
        const cache = await caches.open(CACHE_NAME)
        await cache.put(url, resp.clone())
      } catch { /* 写入缓存失败不影响播放 */ }
    }
    const blob = await resp.clone().blob()
    writeMeta(url, blob.size)   // POINT-1：元数据（url/size/时间）写入 localStorage。
    return { objectUrl: URL.createObjectURL(blob), size: blob.size, usedCache: false }
  } catch { return null }
}

/**
 * 清理所有缓存动态背景：枚举并删除 Cache Storage 桶内的视频字节，
 * 同时清空 localStorage 元数据记录；返回清理的数量与总字节数（用于前端提示）。
 */
export async function clearCachedVideos(): Promise<{ count: number; totalBytes: number }> {
  let count = 0
  let totalBytes = 0
  if (cachesAvailable()) {
    try {
      const cache = await caches.open(CACHE_NAME)
      const keys = await cache.keys()
      for (const req of keys) {
        try {
          const resp = await cache.match(req)
          if (resp) {
            const blob = await resp.clone().blob()
            totalBytes += blob.size
          }
          await cache.delete(req)
          count++
        } catch { /* 单条失败继续 */ }
      }
    } catch { /* Cache Storage 不可用 */ }
  }
  // 无论 Cache Storage 是否可用，都清空 localStorage 元数据。
  try { localStorage.removeItem(META_KEY) } catch { /* ignore */ }
  return { count, totalBytes }
}

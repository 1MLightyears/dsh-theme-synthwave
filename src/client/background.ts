// 背景注入功能：在 #root 之前插入铺满视口的背景层，支持视频、多图轮播与无媒体时的默认气泡动画。
// 三种背景实现拆分为 playVideo / imageMerrygo / defaultBackground 三个函数，便于解耦与后续单独维护。
// 优先级按“实际播放”动态判定：视频真正播放前（等加载按钮/获取失败）先展示图片轮播或气泡兜底。

import { hueShift } from './color.ts'
import { formatBytes, isVideoCached, obtainVideo, shouldAutoplay } from './videoCache.ts'

/** 日志前缀，便于在 DevTools 控制台 grep 排错日志（与 ConfigForm 一致）。 */
const LOG_PREFIX = '[dsh-theme-synthwave]'

/** 输出一条浏览器端排错日志。 */
function log(message: string): void {
  console.log(LOG_PREFIX + ' ' + message)
}

/**
 * 把视频真正播放起来：优先复用本地缓存字节（objectUrl），否则触发网络下载。
 * @param forceMuted 自动播放路径必须静音（浏览器策略）；用户点击路径沿用配置的 muted。
 * 返回一个 Promise，resolve 表示已成功开始播放；reject 表示失败。
 */
async function startPlayback(v: HTMLVideoElement, url: string, forceMuted: boolean): Promise<boolean> {
  try {
    const got = await obtainVideo(url)
    if (got && got.objectUrl) {
      // usedCache=false 也可能是零流量：远程 HTTP（非安全上下文）下 Cache Storage 不可用，
      // 字节由浏览器 HTTP 缓存/网络提供，fetch 层无法区分，只如实标注。
      log('视频获取完成：usedCache=' + got.usedCache + '，size=' + formatBytes(got.size))
      v.src = got.objectUrl
    } else {
      log('视频获取失败：回退 <video> 直连原 URL（' + url + '）')
      // 获取失败回退：直接交给浏览器用原 URL 加载（依赖 HTTP 缓存）。
      v.src = url
    }
    if (forceMuted) v.muted = true    // 自动/后台播放必须静音，否则移动端会拒绝。
    const p = v.play()
    if (p && typeof p.catch === 'function') await p
    // 真正播放起来才亮出视频层：此前露出的是兜底背景（图片/气泡），播放后被视频层（zIndex 更高）覆盖。
    v.style.visibility = 'visible'
    return true
  } catch { return false }
}

/**
 * 创建一个悬浮的背景视频按钮（pointer-events:auto，不会被背景层吞掉点击）。
 * 同一按钮承载两种模式：cached=true 时内容已在本地，按钮是“播放”授权（点击零流量）；
 * cached=false 时是“下载”授权（点击消耗一次流量），需标注体积供用户判断网络是否划算。
 */
function buildPlayButton(v: HTMLVideoElement, video: any, disposers: Array<() => void>, cached: boolean): HTMLButtonElement {
  // 大小已知则标注字节数；远程 URL 拿不到大小则明确标注“大小未知”（仅下载模式需要）。
  const sizeLabel = (typeof video.size === 'number' && Number.isFinite(video.size)) ? formatBytes(video.size) : '大小未知'
  const label = cached ? '播放背景视频（无需流量）' : '加载动态背景（' + sizeLabel + '）'
  const busyLabel = cached ? '正在启动播放…' : '加载中…'
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.textContent = label
  btn.setAttribute('data-synthwave-play', '')
  Object.assign(btn.style, {
    position: 'fixed', right: '16px', bottom: '16px', zIndex: '2147483000',
    padding: '10px 18px', borderRadius: '999px', cursor: 'pointer',
    border: '1px solid #ff2a6d', background: 'rgba(20, 5, 40, 0.72)',
    color: '#f4f0ff', font: 'inherit', fontSize: '13px', lineHeight: '1.4',
    pointerEvents: 'auto', backdropFilter: 'blur(6px)',
    boxShadow: '0 4px 18px rgba(255, 42, 109, 0.35)',
  })
  btn.addEventListener('click', () => {
    btn.disabled = true
    btn.textContent = busyLabel
    void startPlayback(v, video.url, false).then((ok) => {
      if (ok) { btn.remove() } else { btn.disabled = false; btn.textContent = label + ' · 失败，重试' }
    })
  })
  document.body.appendChild(btn)
  disposers.push(() => { try { btn.remove() } catch { /* ignore */ } })
  return btn
}

/** 播放视频背景：按“流量决策”决定是否自动播放；需要用户操作时显示按钮（本地内容为播放授权，否则为下载授权）。 */
function playVideo(bg: HTMLElement, video: any, bgCfg: any, blurFilter: string, disposers: Array<() => void>): void {
  const v = document.createElement('video')
  v.loop = video.loop !== false
  v.muted = video.muted !== false   // 尊重配置；自动播放路径会在 startPlayback 内强制静音。
  v.setAttribute('playsinline', '')
  // zIndex 高于兜底层（图片/气泡，z-auto）；visibility 待真正播放再亮出（见 startPlayback）——
  // 否则未播放的 <video>（#000 底色）会把兜底背景盖成一块黑屏。
  Object.assign(v.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: video.objectFit || 'cover', background: '#000', filter: blurFilter, pointerEvents: 'none', zIndex: '1', visibility: 'hidden' })
  bg.appendChild(v)

  // 兜底背景（图片轮播 > 默认气泡）：视频未实际播放时才渲染，且只渲染一次。
  // 视频正常自动播放时完全不发出图片请求（省流量）；播放后视频层 zIndex 更高，天然盖住兜底层。
  let fallbackShown = false
  function showFallback(): void {
    if (fallbackShown) return
    fallbackShown = true
    if (bgCfg.images && bgCfg.images.length) imageMerrygo(bg, bgCfg, blurFilter, disposers)
    else defaultBackground(bg, typeof bgCfg.defaultEffect === 'number' ? bgCfg.defaultEffect : 1, blurFilter)
  }

  // 决定是否自动播放：本机已有缓存（Cache Storage / HTTP 缓存 / 元数据，见 isVideoCached）
  // 则始终自动播放，否则按 autoplay 策略（移动端默认 never）。
  const autoplay = typeof video.autoplay === 'string' ? video.autoplay : 'never'
  // 浏览器缓存天数与宿主端 Cache-Control 对应；缺失/非法按 0 处理（保守：不凭 HTTP 缓存自动播放）。
  const cacheDays = typeof video.cacheDays === 'number' && Number.isFinite(video.cacheDays) ? video.cacheDays : 0
  void (async () => {
    // isVideoCached 内部已全量兜底（Cache Storage 不可用/HTTP 缓存探测失败 → 逐层降级），不会再抛出。
    const cached = await isVideoCached(video.url, cacheDays)
    const shouldAuto = shouldAutoplay(autoplay, cached)
    log('动态背景决策：' + video.url + ' → ' + (shouldAuto ? '自动播放' : '显示加载按钮')
      + '（autoplay=' + autoplay + '，cacheDays=' + cacheDays + '，cached=' + cached + '）')

    if (shouldAuto) {
      // 尝试自动播放：成功则无需按钮；失败（如浏览器策略/低电量模式拒绝 play()）则回退显示按钮。
      // 注意此时 cached 可能为 true（字节已在本地）——按钮必须是“播放”模式而非“下载”授权。
      const ok = await startPlayback(v, video.url, true)
      if (!ok) {
        log('自动播放被浏览器拒绝（播放策略/低电量模式？），回退显示' + (cached ? '“播放背景视频”按钮' : '“加载动态背景”按钮'))
        if (v.src) {
          // 字节已就位（本地缓存直出的 blob 常见如此）：让视频以定格首帧充当兜底背景——
          // 比图片更贴切且零额外流量；帧未就绪时先上图片/气泡，loadeddata 后视频层（zIndex 更高）盖住。
          if (v.readyState >= 2) {
            v.style.visibility = 'visible'
          } else {
            v.addEventListener('loadeddata', () => { v.style.visibility = 'visible' }, { once: true })
            showFallback()
          }
        } else {
          showFallback()   // 字节未拿到（获取失败，无 src）：退回图片/气泡兜底。
        }
        buildPlayButton(v, video, disposers, cached)
      }
    } else {
      showFallback()   // 按钮拦截期间先展示兜底背景（图片/气泡），点击加载成功后被视频覆盖。
      buildPlayButton(v, video, disposers, cached)
    }
  })()
}

/** 轮播图片背景：插入多张 <img> 做淡入淡出切换；多张时启动定时轮播并把清理函数写入 disposers。 */
function imageMerrygo(bg: HTMLElement, cfg: any, blurFilter: string, disposers: Array<() => void>): void {
  // 有图片：插入多张 <img> 做淡入淡出轮播。
  const imgAlpha = typeof cfg.imagesAlpha === 'number' ? cfg.imagesAlpha : 0.85
  const imgs = cfg.images.map(function (u: string) {
    const el = document.createElement('img')
    el.src = u
    el.alt = ''
    Object.assign(el.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', opacity: '0', transition: 'opacity 1.2s ease', filter: blurFilter })
    bg.appendChild(el)
    return el
  })
  let idx = 0
  function show(i: number) { for (let j = 0; j < imgs.length; j++) imgs[j].style.opacity = (j === i) ? String(imgAlpha) : '0' }
  show(0)
  if (imgs.length > 1) {
    const slideshow = cfg.slideshow || {}
    const order = slideshow.order === 'random' ? 'random' : 'sequential'
    // 宿主端已把 intervalMs 钳制到 ≥1000ms；这里只兜住"fetch 失败的内置默认配置"缺字段的情况。
    const intervalMs = typeof slideshow.intervalMs === 'number' && Number.isFinite(slideshow.intervalMs)
      ? Math.max(1000, Math.round(slideshow.intervalMs))
      : 8000
    const timer = setInterval(function () {
      // 随机模式避免连续选中同一张。
      if (order === 'random') {
        let n = idx
        while (n === idx && imgs.length > 1) n = Math.floor(Math.random() * imgs.length)
        idx = n
      } else {
        idx = (idx + 1) % imgs.length
      }
      show(idx)
    }, intervalMs)
    disposers.push(() => clearInterval(timer))
  }
}

/** 绘制默认背景：生成若干随机颜色/大小/位置/寿命的漂浮气泡（effect=1 时附加位移动画）。 */
function defaultBackground(bg: HTMLElement, effect: number, blurFilter: string): void {
  // 无媒体：接下来绘制气泡 —— 生成 6 个随机颜色/大小/位置/寿命的漂浮气泡。
  const BASE_COLORS = ['#ff8a3d', '#8a4bff', '#ff2a6d', '#ff3860', '#2a6dff', '#05d9e8']
  const MIN_SIZE = 480
  const MAX_SIZE = 720
  const MIN_LIFE = 8000
  const MAX_LIFE = 20000
  for (let i = 0; i < 6; i++) {
    const el = document.createElement('div')
    el.className = 'dsh-synthwave-bubble'
    const base = BASE_COLORS[i]
    const delta = 7 + Math.random() * 11
    const size = MIN_SIZE + Math.random() * (MAX_SIZE - MIN_SIZE)
    const life = MIN_LIFE + Math.random() * (MAX_LIFE - MIN_LIFE)
    const x = -20 + Math.random() * 80
    const y = -20 + Math.random() * 80
    el.style.width = size.toFixed(0) + 'px'
    el.style.height = size.toFixed(0) + 'px'
    el.style.left = x.toFixed(1) + '%'
    el.style.top = y.toFixed(1) + '%'
    el.style.background = 'linear-gradient(to bottom, ' + hueShift(base, -delta) + ', ' + hueShift(base, delta) + ')'
    el.style.filter = blurFilter
    if (effect === 1) {
      // 效果开启时：为每个气泡随机偏移并绑定生命周期动画。
      el.style.setProperty('--dx', (Math.random() * 160 - 80).toFixed(0) + 'px')
      el.style.setProperty('--dy', (Math.random() * 160 - 80).toFixed(0) + 'px')
      el.style.animation = 'dshBubbleLife ' + life.toFixed(0) + 'ms ease-in-out infinite'
      el.style.animationDelay = (-Math.random() * life).toFixed(0) + 'ms'
    }
    bg.appendChild(el)
  }
}

/** 在文档里注入背景层并返回清理函数（卸载时移除 DOM 与定时器）。 */
export function injectBackground(cfg: any): () => void {
  if (typeof document === 'undefined') return () => {}
  const bg = document.createElement('div')
  bg.setAttribute('data-synthwave-bg', '')
  Object.assign(bg.style, {
    position: 'fixed', inset: '0', zIndex: '-1', pointerEvents: 'none', overflow: 'hidden',
    background: 'radial-gradient(circle at 50% 86%, rgba(255,160,90,0.55) 0%, rgba(255,70,120,0.28) 22%, rgba(255,42,109,0) 55%), linear-gradient(180deg, #0d0221 0%, #150733 40%, #230a45 68%, #3c0f4f 100%)',
  })

  const disposers: Array<() => void> = []
  const b = cfg.background || {}
  const blurPx = typeof b.blur === 'number' ? Math.max(0, Math.min(40, Math.round(b.blur))) : 2
  const blurFilter = blurPx > 0 ? ('blur(' + blurPx + 'px)') : 'none'

  // 按优先级选择背景实现：实际播放的视频 > 多图轮播 > 默认气泡。
  // 配置了视频时图片不再无条件让位：视频被按钮拦截/获取失败期间会先渲染图片（无图片则气泡）
  // 兜底，视频真正播放后才被视频层盖住（见 playVideo 的 showFallback）。
  if (b.video) {
    playVideo(bg, b.video, b, blurFilter, disposers)
  } else if (b.images && b.images.length) {
    imageMerrygo(bg, b, blurFilter, disposers)
  } else {
    defaultBackground(bg, typeof b.defaultEffect === 'number' ? b.defaultEffect : 1, blurFilter)
  }

  const root = document.getElementById('root')
  document.body.insertBefore(bg, root || document.body.firstChild)

  return function () {
    for (const d of disposers) { try { d() } catch (e) { /* ignore */ } }
    try { bg.remove() } catch (e) { /* ignore */ }
  }
}

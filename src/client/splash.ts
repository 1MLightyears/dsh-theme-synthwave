// 开屏动画控制器（浏览器端）：三阶段模型（开始 → 强调 → 结束）。
//
// 职责边界：
//  - CSS（shared/splashCss.ts）负责全部视觉与阶段样式；
//  - 宿主预注入的 body 阶段机（shared/splashBootScript.ts）在插件 JS 之前就开始播放，
//    本文件优先「接管」它：不重复注入 DOM/CSS，只做配置对账、就绪握手与生命周期清理；
//  - 无预注入（旧 DSH / splash.bootInject=false / 配置读取失败）时，本文件创建兜底实例，
//    用同一套 CSS 与同样的阶段机在浏览器端播放（Layer C）。
//
// 阶段：start（固定 START_MS）→ emphasis（不定长，直到 ready()）→ ending（固定 END_MS 淡出）。
// 跳过：点击画面 / Esc / Space / Enter → 快速淡出（SKIP_LEAVE_MS）。

import { buildSplashCss } from '../shared/splashCss.ts'
import { applyGlitchPulse, sampleGlitchPulse } from '../shared/glitchPulse.ts'
import { ACCENT_CLASS, AMBIENT_CLASS, applyAmbientAccent, applyLandingWave, sampleAmbientAccent, sampleLandingWave } from '../shared/accentPlan.ts'
import {
  END_MS,
  MAX_READY_WAIT_MS,
  MIN_EMPHASIS_MS,
  SKIP_LEAVE_MS,
  SPLASH_BOOT_SELECTOR,
  SPLASH_BOOT_STYLE_ATTR,
  SPLASH_GLOBAL_KEY,
  SPLASH_PROTOCOL_VERSION,
  SPLASH_SCENE_TEMPLATE,
  START_MS,
  nextGlitchGapMs,
} from '../shared/splashScene.ts'
import {
  commitSplashSeen,
  decideSplashPlay,
  normalizeSplashMode,
  SPLASH_SEEN_KEY,
  type SplashMode,
  type SplashStorageLike,
} from '../shared/splashGate.ts'
import { normalizeSplashText } from '../shared/splash.ts'

/** 浏览器端排错日志前缀（与插件其他模块一致，便于 grep）。 */
const LOG_PREFIX = '[dsh-theme-synthwave]'

/** 输出一条浏览器端排错日志。 */
function log(message: string): void {
  console.log(LOG_PREFIX + ' ' + message)
}

/** 开屏实例的控制接口。 */
export interface SplashHandle {
/**
 * 配置就绪后调用：决定播放/对账。重复调用无副作用。
 * @param mode 配置里的播放模式。
 * @param text 归一化后的开屏文字。
 * @param options.configFromHost 配置是否成功从宿主取得（失败时不要覆盖预注入文字）。
 * @param options.preview 预览模式（无条件播放、不写 localStorage）。
 */
start(mode: SplashMode, text: string, options?: { configFromHost?: boolean; preview?: boolean }): void
  /** 主界面就绪：让阶段机进入结束阶段（开始阶段内则等开始阶段固定结束）。 */
  ready(): void
  /** 立即跳过（快速淡出）。 */
  skip(): void
  /** 移除节点/样式/计时器（插件卸载）。 */
  dispose(): void
}

/** 空操作实例：宿主已明确"本次不播"或预注入实例已播放完毕。 */
const NOOP_HANDLE: SplashHandle = {
  start: function (): void { /* 不播 */ },
  ready: function (): void { /* 无实例 */ },
  skip: function (): void { /* 无实例 */ },
  dispose: function (): void { /* 无实例 */ },
}

/** 系统是否开启了「减少动态效果」。 */
function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** 安全包装 localStorage：隐私模式/被禁用时按"不可用"处理，不影响其余功能。 */
function safeStorage(): SplashStorageLike {
  return {
    getItem: function (key: string): string | null {
      try { return window.localStorage.getItem(key) } catch { return null }
    },
    setItem: function (key: string, value: string): void {
      try { window.localStorage.setItem(key, value) } catch { /* ignore */ }
    },
    removeItem: function (key: string): void {
      try { window.localStorage.removeItem(key) } catch { /* ignore */ }
    },
  }
}

/** 清除「启用一次」的已看标记（配置页重新选择「启用一次」/测试用）。 */
export function resetSplashSeen(): void {
  safeStorage().removeItem(SPLASH_SEEN_KEY)
}

/** 清理本插件遗留的开屏 DOM/样式（HMR、异常重建、半残预注入）。 */
function cleanupOwnDom(): void {
  try {
    const roots = document.querySelectorAll('[data-dsh-hg="boot"], [data-dsh-hg="client"]')
    for (let i = 0; i < roots.length; i++) roots[i].remove()
    const styles = document.querySelectorAll(
      '[' + SPLASH_BOOT_STYLE_ATTR + '="boot"], [' + SPLASH_BOOT_STYLE_ATTR + '="client"]',
    )
    for (let i = 0; i < styles.length; i++) styles[i].remove()
  } catch { /* ignore */ }
}

/**
 * 接管宿主预注入的开屏实例：不重复创建 DOM/CSS，只做配置对账、就绪与清理。
 * @param boot 预注入阶段机写入的全局控制器。
 */
function adoptBoot(boot: any): SplashHandle {
  let disposed = false
  return {
    start: function (mode: SplashMode, text: string, options?: { configFromHost?: boolean }): void {
      if (disposed) return
      try {
        if (mode === 'off') {
          boot.abort()
          return
        }
        if (options !== undefined && options.configFromHost === true && typeof boot.setText === 'function') {
          boot.setText(normalizeSplashText(text))
        }
      } catch (e) {
        log('开屏预注入实例对账失败：' + String((e as Error)?.message || e))
      }
    },
    ready: function (): void {
      if (disposed) return
      try { boot.ready() } catch (e) { log('开屏就绪信号失败：' + String((e as Error)?.message || e)) }
    },
    skip: function (): void {
      if (disposed) return
      try { boot.skip() } catch { /* ignore */ }
    },
    dispose: function (): void {
      if (disposed) return
      disposed = true
      try { boot.dispose() } catch { /* ignore */ }
    },
  }
}

/**
 * 创建浏览器端兜底开屏实例（Layer C）：与预注入实例共用同一份 CSS 与阶段语义。
 * @param initialPreview true = 配置页预览（无条件播放、不写 localStorage、强调阶段固定 600ms 演示）。
 */
function createLegacySplash(initialPreview: boolean): SplashHandle {
  cleanupOwnDom()

  const head = document.head || document.documentElement
  const body = document.body || document.documentElement

  const style = document.createElement('style')
  style.setAttribute(SPLASH_BOOT_STYLE_ATTR, 'client')
  style.setAttribute('data-plugin-css', 'splash')
  style.textContent = buildSplashCss()
  head.appendChild(style)

  const el = document.createElement('div')
  el.className = 'dsh-hg dsh-hg--wait'
  el.setAttribute('data-dsh-hg', 'client')
  el.setAttribute('role', 'presentation')
  el.innerHTML = SPLASH_SCENE_TEMPLATE
  body.appendChild(el)

  const glitch = el.querySelector('.dsh-hg-glitch') as HTMLElement | null
  const baseEl = el.querySelector('.dsh-hg-glitch__base')
  const pinkEl = el.querySelector('.dsh-hg-glitch__rgb--pink')
  const cyanEl = el.querySelector('.dsh-hg-glitch__rgb--cyan')

  let started = false
  let removed = false
  let phase = 'idle'
  let readyFlag = false
  let previewMode = initialPreview
  let emphasisStartedAt = 0
  let accentClearTimer: number | null = null
  const reduce = prefersReducedMotion()
  const timers: number[] = []

  /** 单调时钟（performance.now；不可用时回退 Date.now）。 */
  function nowMs(): number {
    try { return performance.now() } catch { return Date.now() }
  }

  function later(fn: () => void, ms: number): number {
    const id = window.setTimeout(function () {
      const at = timers.indexOf(id)
      if (at !== -1) timers.splice(at, 1)
      fn()
    }, ms)
    timers.push(id)
    return id
  }

  function clearTimers(): void {
    while (timers.length > 0) {
      const id = timers.pop()
      if (id !== undefined) window.clearTimeout(id)
    }
  }

  function applyText(text: string): void {
    const value = normalizeSplashText(text)
    if (baseEl !== null) baseEl.textContent = value
    if (pinkEl !== null) pinkEl.textContent = value
    if (cyanEl !== null) cyanEl.textContent = value
    el.classList.toggle('dsh-hg--with-text', value !== '')
  }

  function finish(): void {
    if (removed) return
    removed = true
    phase = 'done'
    clearTimers()
    detach()
    el.remove()
    style.remove()
  }

  function enterEnding(leaveMs: number): void {
    if (phase === 'ending' || phase === 'done') return
    phase = 'ending'
    clearTimers()
    accentClearTimer = null
    el.classList.remove(ACCENT_CLASS)
    if (glitch !== null) glitch.classList.remove('dsh-hg--pulse')
    el.classList.add('dsh-hg--ending')
    if (leaveMs === SKIP_LEAVE_MS) el.classList.add('dsh-hg--skip')
    later(finish, leaveMs)
  }

  function playGlitchPulse(): void {
    if (reduce || glitch === null) return
    const params = sampleGlitchPulse()
    applyGlitchPulse(el, glitch, params)
    later(function () { glitch.classList.remove('dsh-hg--pulse') }, params.dur + 30)
  }

  /** 开场落地余波：进入强调阶段时播一次软光带 + 环状波。 */
  function playLandingWave(): void {
    if (reduce) return
    const end = applyLandingWave(el, sampleLandingWave())
    if (accentClearTimer !== null) window.clearTimeout(accentClearTimer)
    accentClearTimer = later(function () {
      accentClearTimer = null
      el.classList.remove(ACCENT_CLASS)
    }, end + 40)
  }

  /** 环境浮动副光条：写一次随机参数 + 加类，之后完全交给 CSS 无限循环（无 JS 计时器）。 */
  function setupAmbientAccent(): void {
    if (reduce) return
    applyAmbientAccent(el, sampleAmbientAccent())
  }

  function scheduleNextGlitch(): void {
    if (reduce) return
    later(function () {
      if (phase !== 'emphasis' || readyFlag) return
      playGlitchPulse()
      scheduleNextGlitch()
    }, nextGlitchGapMs())
  }

  /** 强调阶段是否已满足最短显示时长（就绪早时也要把强调阶段完整播完）。 */
  function scheduleEndingWhenAllowed(): void {
    const elapsedInEmphasis = nowMs() - emphasisStartedAt
    const wait = MIN_EMPHASIS_MS - elapsedInEmphasis
    if (wait <= 0) { enterEnding(END_MS); return }
    later(function () { if (phase === 'emphasis') enterEnding(END_MS) }, wait)
  }

  function enterEmphasis(): void {
    if (phase !== 'start') return
    phase = 'emphasis'
    emphasisStartedAt = nowMs()
    el.classList.add('dsh-hg--emphasis')
    // 开场：播一次落地余波，并启动底部环境浮动副光条（之后独立于 glitch 调度）。
    playLandingWave()
    setupAmbientAccent()
    if (previewMode) {
      // 配置页预览：按最短强调时长演示一遍完整三段（开始 520 + 强调 780 + 结束 500）。
      later(function () { enterEnding(END_MS) }, MIN_EMPHASIS_MS)
      return
    }
    // 强调阶段必定出现：就绪信号在开始阶段内到达也一样，至少停留 MIN_EMPHASIS_MS。
    if (readyFlag) { scheduleEndingWhenAllowed(); return }
    scheduleNextGlitch()
  }

  function enterStart(): void {
    phase = 'start'
    el.classList.remove('dsh-hg--wait')
    if (reduce) el.classList.add('dsh-hg--reduce')
    el.classList.add('dsh-hg--start')
    el.addEventListener('click', onClick)
    window.addEventListener('keydown', onKey, true)
    later(enterEmphasis, START_MS)
    later(function () { if (phase !== 'done') enterEnding(END_MS) }, MAX_READY_WAIT_MS)
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      skip()
    }
  }

  function onClick(): void {
    skip()
  }

  function detach(): void {
    window.removeEventListener('keydown', onKey, true)
    el.removeEventListener('click', onClick)
  }

  function skip(): void {
    if (phase === 'done') return
    enterEnding(SKIP_LEAVE_MS)
  }

  function start(mode: SplashMode, text: string, options?: { configFromHost?: boolean; preview?: boolean }): void {
    if (started || removed) return
    started = true
    const preview = options !== undefined && options.preview === true
    previewMode = preview
    applyText(text)

    const effectiveMode: SplashMode = normalizeSplashMode(mode)
    let play = preview
    if (!play) {
      try {
        play = decideSplashPlay(effectiveMode, safeStorage())
      } catch {
        play = effectiveMode !== 'off'
      }
      if (play && document.visibilityState === 'hidden') {
        log('开屏动画：页面在后台打开，本次跳过（不消耗「启用一次」）')
        play = false
      }
    }
    if (!play) {
      log('开屏动画：本次不播放（mode=' + effectiveMode + '）')
      enterEnding(SKIP_LEAVE_MS)
      return
    }
    if (!preview) {
      try { commitSplashSeen(effectiveMode, safeStorage()) } catch { /* ignore */ }
    }
    log('开屏动画：开始播放（三阶段，mode=' + effectiveMode + (preview ? '，预览' : '') + '）')
    enterStart()
  }

  function ready(): void {
    if (phase === 'done' || phase === 'ending') return
    readyFlag = true
    // 强调阶段必定出现且至少播满 MIN_EMPHASIS_MS；开始阶段内就绪则等开始阶段固定结束后计时。
    if (phase === 'emphasis') scheduleEndingWhenAllowed()
  }

  function dispose(): void {
    if (removed) return
    removed = true
    phase = 'done'
    clearTimers()
    detach()
    el.remove()
    style.remove()
  }

  return { start, ready, skip, dispose }
}

/**
 * 挂载开屏：优先接管宿主预注入实例，否则创建浏览器端兜底实例。
 * 由 apply() 调用一次，并通过 ctx.effect 注册 dispose。
 */
export function mountSplash(): SplashHandle {
  let boot: any
  try { boot = (window as any)[SPLASH_GLOBAL_KEY] } catch { boot = undefined }
  let bootNode: Element | null = null
  try { bootNode = document.querySelector(SPLASH_BOOT_SELECTOR) } catch { bootNode = null }

  // ① 宿主明确说"本次不播"：不挂任何东西，也不走兜底（修掉 off 闪黑幕）。
  if (boot !== undefined && boot !== null && boot.v === SPLASH_PROTOCOL_VERSION && boot.state === 'off') {
    cleanupOwnDom()
    return NOOP_HANDLE
  }

  // ② 宿主已预注入且控制器可用：接管。
  if (
    boot !== undefined && boot !== null
    && boot.v === SPLASH_PROTOCOL_VERSION
    && typeof boot.ready === 'function'
    && bootNode !== null
  ) {
    log('开屏动画：接管宿主预注入实例（state=' + String(boot.state) + '）')
    return adoptBoot(boot)
  }

  // ③ 协议存在但没有可用实例（已播放完 / 半残）：不重复播放，只清理残留。
  if (boot !== undefined && boot !== null && boot.v === SPLASH_PROTOCOL_VERSION) {
    cleanupOwnDom()
    return NOOP_HANDLE
  }

  // ④ 无预注入（旧 DSH / bootInject=false / 配置读取失败）：浏览器端兜底。
  if (bootNode !== null) cleanupOwnDom()
  return createLegacySplash(false)
}

/** 配置页「预览开屏」的当前实例（重复预览时先清理上一次）。 */
let activePreview: SplashHandle | null = null

/**
 * 配置页「预览开屏」：无条件播放一次三阶段演示（开始 520ms → 强调 600ms → 结束 500ms），
 * 不写 localStorage、不影响「启用一次」的记录。
 * @param text 当前表单里的开屏文字（空字符串 = 预览无文字、亮线居中的版本）。
 */
export function previewSplash(text?: string): void {
  if (activePreview !== null) {
    try { activePreview.dispose() } catch { /* ignore */ }
    activePreview = null
  }
  const handle = createLegacySplash(true)
  activePreview = handle
  handle.start('always', normalizeSplashText(text), { preview: true })
}

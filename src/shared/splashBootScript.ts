// 宿主预注入的 body 阶段机脚本（生成器）。
//
// 脚本职责（设计见 design/splash-loading-placeholder.md §4.5）：
//   1. 开始阶段固定 START_MS 后进入强调阶段；
//   2. 强调阶段内按随机间隔（GLITCH_GAP_MIN..MAX）调度 glitch 脉冲，直到就绪/超时；
//   3. 主界面就绪（客户端调用 ready()）→ 结束阶段 END_MS 淡出后移除；
//   4. 跳过（点击 / Esc / Space / Enter）→ SKIP_LEAVE_S 快速淡出；
//   5. 上限 MAX_WAIT 毫秒强制进入结束阶段；
//   6. 向客户端暴露控制 API（ready/skip/abort/setText/dispose/elapsed/phase）。
//
// 本模块只生成字符串，不执行 DOM 操作；生成结果由宿主作为 `script`（body）注入。
// 约束：脚本内不得出现 `</script`（宿主会做兜底清理）。

import {
  ACCENT_BAND_AT_MAX_MS,
  ACCENT_BAND_BLUR_MAX_PX,
  ACCENT_BAND_BLUR_MIN_PX,
  ACCENT_BAND_DUR_MAX_MS,
  ACCENT_BAND_DUR_MIN_MS,
  ACCENT_BAND_HEIGHT_MAX_VH,
  ACCENT_BAND_HEIGHT_MIN_VH,
  ACCENT_BAND_PEAK_MAX,
  ACCENT_BAND_PEAK_MIN,
  ACCENT_BAND_SWEEP_MAX_VH,
  ACCENT_BAND_SWEEP_MIN_VH,
  ACCENT_BAND_Y0_MAX_VH,
  ACCENT_BAND_Y0_MIN_VH,
  ACCENT_CLASS,
  ACCENT_RING_AT_MAX_MS,
  ACCENT_RING_AT_MIN_MS,
  ACCENT_RING_DRIFT_MAX_VH,
  ACCENT_RING_DRIFT_MIN_VH,
  ACCENT_RING_DUR_MAX_MS,
  ACCENT_RING_DUR_MIN_MS,
  ACCENT_RING_PEAK_MAX,
  ACCENT_RING_PEAK_MIN,
  ACCENT_RING_TOP_MAX_VH,
  ACCENT_RING_TOP_MIN_VH,
  AMBIENT_BAND_COUNT,
  AMBIENT_BAND_HEIGHT_MAX_VH,
  AMBIENT_BAND_HEIGHT_MIN_VH,
  AMBIENT_BLUR_MAX_PX,
  AMBIENT_BLUR_MIN_PX,
  AMBIENT_CLASS,
  AMBIENT_DELAY_MAX_MS,
  AMBIENT_DELAY_MIN_MS,
  AMBIENT_DRIFT_MAX_VH,
  AMBIENT_DRIFT_MIN_VH,
  AMBIENT_DUR_MAX_MS,
  AMBIENT_DUR_MIN_MS,
  AMBIENT_HEIGHT_VH,
  AMBIENT_PEAK_MAX,
  AMBIENT_PEAK_MIN,
  AMBIENT_Y_MAX_VH,
  AMBIENT_Y_MIN_VH,
} from './accentPlan.ts'
import {
  END_MS,
  GLITCH_GAP_MAX_MS,
  GLITCH_GAP_MIN_MS,
  MAX_READY_WAIT_MS,
  MIN_EMPHASIS_MS,
  PULSE_DUR_MAX_MS,
  PULSE_DUR_MIN_MS,
  PULSE_SKEW_MAX_DEG,
  PULSE_SKEW_MIN_DEG,
  PULSE_SLICE_MAX_PCT,
  PULSE_SPLIT_MAX_PX,
  PULSE_SPLIT_MIN_PX,
  PULSE_X_MAX_PX,
  PULSE_X_MIN_PX,
  PULSE_Y_MAX_PX,
  PULSE_Y_MIN_PX,
  SKIP_LEAVE_MS,
  SPLASH_BOOT_SELECTOR,
  SPLASH_BOOT_STYLE_SELECTOR,
  SPLASH_GLOBAL_KEY,
  START_MS,
} from './splashScene.ts'

/**
 * 生成 body 阶段机脚本。
 * 脚本依赖 head 门控脚本写入的 `globalThis.__DSH_SYNTHWAVE_SPLASH__`。
 */
export function buildSplashBootScript(): string {
  return `(() => {
  try {
  const G = globalThis[${JSON.stringify(SPLASH_GLOBAL_KEY)}] || { state: 'off' }
  const ROOT_SELECTOR = ${JSON.stringify(SPLASH_BOOT_SELECTOR)}
  const STYLE_SELECTOR = ${JSON.stringify(SPLASH_BOOT_STYLE_SELECTOR)}
  const root = document.querySelector(ROOT_SELECTOR)
  const style = document.querySelector(STYLE_SELECTOR)
  const START_MS = ${START_MS}
  const END_MS = ${END_MS}
  const SKIP_LEAVE_MS = ${SKIP_LEAVE_MS}
  const MAX_WAIT = ${MAX_READY_WAIT_MS}
  const MIN_EMPHASIS_MS = ${MIN_EMPHASIS_MS}
  const GAP_MIN = ${GLITCH_GAP_MIN_MS}
  const GAP_MAX = ${GLITCH_GAP_MAX_MS}
  const PULSE_DUR_MIN = ${PULSE_DUR_MIN_MS}
  const PULSE_DUR_MAX = ${PULSE_DUR_MAX_MS}
  const PULSE_X_MIN = ${PULSE_X_MIN_PX}
  const PULSE_X_MAX = ${PULSE_X_MAX_PX}
  const PULSE_Y_MIN = ${PULSE_Y_MIN_PX}
  const PULSE_Y_MAX = ${PULSE_Y_MAX_PX}
  const PULSE_SKEW_MIN = ${PULSE_SKEW_MIN_DEG}
  const PULSE_SKEW_MAX = ${PULSE_SKEW_MAX_DEG}
  const PULSE_SPLIT_MIN = ${PULSE_SPLIT_MIN_PX}
  const PULSE_SPLIT_MAX = ${PULSE_SPLIT_MAX_PX}
  const PULSE_SLICE_MAX = ${PULSE_SLICE_MAX_PCT}
  const ACCENT_CLASS = ${JSON.stringify(ACCENT_CLASS)}
  const AMBIENT_CLASS = ${JSON.stringify(AMBIENT_CLASS)}
  const ACCENT = {
    bandAtMax: ${ACCENT_BAND_AT_MAX_MS},
    bandDurMin: ${ACCENT_BAND_DUR_MIN_MS},
    bandDurMax: ${ACCENT_BAND_DUR_MAX_MS},
    bandY0Min: ${ACCENT_BAND_Y0_MIN_VH},
    bandY0Max: ${ACCENT_BAND_Y0_MAX_VH},
    bandSweepMin: ${ACCENT_BAND_SWEEP_MIN_VH},
    bandSweepMax: ${ACCENT_BAND_SWEEP_MAX_VH},
    bandPeakMin: ${ACCENT_BAND_PEAK_MIN},
    bandPeakMax: ${ACCENT_BAND_PEAK_MAX},
    bandHeightMin: ${ACCENT_BAND_HEIGHT_MIN_VH},
    bandHeightMax: ${ACCENT_BAND_HEIGHT_MAX_VH},
    bandBlurMin: ${ACCENT_BAND_BLUR_MIN_PX},
    bandBlurMax: ${ACCENT_BAND_BLUR_MAX_PX},
    ringAtMin: ${ACCENT_RING_AT_MIN_MS},
    ringAtMax: ${ACCENT_RING_AT_MAX_MS},
    ringDurMin: ${ACCENT_RING_DUR_MIN_MS},
    ringDurMax: ${ACCENT_RING_DUR_MAX_MS},
    ringTopMin: ${ACCENT_RING_TOP_MIN_VH},
    ringTopMax: ${ACCENT_RING_TOP_MAX_VH},
    ringDriftMin: ${ACCENT_RING_DRIFT_MIN_VH},
    ringDriftMax: ${ACCENT_RING_DRIFT_MAX_VH},
    ringPeakMin: ${ACCENT_RING_PEAK_MIN},
    ringPeakMax: ${ACCENT_RING_PEAK_MAX},
    hues: [186, 266, 340]
  }
  const AMBIENT = {
    count: ${AMBIENT_BAND_COUNT},
    height: ${AMBIENT_HEIGHT_VH},
    yMin: ${AMBIENT_Y_MIN_VH},
    yMax: ${AMBIENT_Y_MAX_VH},
    hMin: ${AMBIENT_BAND_HEIGHT_MIN_VH},
    hMax: ${AMBIENT_BAND_HEIGHT_MAX_VH},
    blurMin: ${AMBIENT_BLUR_MIN_PX},
    blurMax: ${AMBIENT_BLUR_MAX_PX},
    peakMin: ${AMBIENT_PEAK_MIN},
    peakMax: ${AMBIENT_PEAK_MAX},
    driftMin: ${AMBIENT_DRIFT_MIN_VH},
    driftMax: ${AMBIENT_DRIFT_MAX_VH},
    durMin: ${AMBIENT_DUR_MIN_MS},
    durMax: ${AMBIENT_DUR_MAX_MS},
    delayMin: ${AMBIENT_DELAY_MIN_MS},
    delayMax: ${AMBIENT_DELAY_MAX_MS}
  }

  let phase = 'idle'
  let ready = false
  let startedAt = 0
  let emphasisStartedAt = 0
  const timers = []

  function nowMs() {
    try { return performance.now() } catch (error) { return Date.now() }
  }

  function later(fn, ms) {
    const id = window.setTimeout(fn, ms)
    timers.push(id)
    return id
  }

  function clearTimers() {
    while (timers.length > 0) {
      const id = timers.pop()
      if (id !== undefined) window.clearTimeout(id)
    }
  }

  function mark(name) {
    try { performance.mark(name) } catch (error) {}
  }

  function cleanup() {
    clearTimers()
    try { window.removeEventListener('keydown', onKey, true) } catch (error) {}
    if (root !== null) {
      try { root.removeEventListener('click', onClick) } catch (error) {}
      try { root.remove() } catch (error) {}
    }
    if (style !== null) { try { style.remove() } catch (error) {} }
  }

  if (root === null || G.state !== 'armed') {
    G.state = 'off'
    if (root !== null) { try { root.remove() } catch (error) {} }
    if (style !== null) { try { style.remove() } catch (error) {} }
    return
  }

  const glitch = root.querySelector('.dsh-hg-glitch')
  const baseEl = root.querySelector('.dsh-hg-glitch__base')
  const pinkEl = root.querySelector('.dsh-hg-glitch__rgb--pink')
  const cyanEl = root.querySelector('.dsh-hg-glitch__rgb--cyan')
  const accentBandA = root.querySelector('.dsh-hg-ripple--1')
  const accentBandB = root.querySelector('.dsh-hg-ripple--3')
  const accentRing = root.querySelector('.dsh-hg-ripple--2')
  const accentAmbientBands = root.querySelectorAll('.dsh-hg-ambient__band')
  let accentClearTimer = null

  function setText(text) {
    const value = typeof text === 'string' ? text : ''
    if (baseEl !== null) baseEl.textContent = value
    if (pinkEl !== null) pinkEl.textContent = value
    if (cyanEl !== null) cyanEl.textContent = value
    root.classList.toggle('dsh-hg--with-text', value !== '')
  }

  function finish() {
    if (phase === 'done') return
    phase = 'done'
    G.state = 'done'
    mark('splash:removed')
    cleanup()
  }

  function enterEnding(leaveMs) {
    if (phase === 'ending' || phase === 'done') return
    phase = 'ending'
    G.state = 'ending'
    clearTimers()
    accentClearTimer = null
    root.classList.remove(ACCENT_CLASS)
    const fast = leaveMs === SKIP_LEAVE_MS
    if (glitch !== null) glitch.classList.remove('dsh-hg--pulse')
    root.classList.add('dsh-hg--ending')
    if (fast) root.classList.add('dsh-hg--skip')
    mark('splash:ending')
    later(finish, leaveMs === undefined ? END_MS : leaveMs)
  }

  function scheduleNextGlitch() {
    if (G.reduce) return
    later(function () {
      if (phase !== 'emphasis' || ready) return
      playGlitchPulse()
      scheduleNextGlitch()
    }, Math.floor(GAP_MIN + (GAP_MAX - GAP_MIN) * Math.random()))
  }

  function glitchSign() {
    return Math.random() < 0.5 ? -1 : 1
  }

  function glitchRnd(min, max) {
    return min + Math.random() * (max - min)
  }

  function glitchRound2(value) {
    return Math.round(value * 100) / 100
  }

  function playGlitchPulse() {
    if (G.reduce || glitch === null) return
    const x = glitchRound2(glitchSign() * glitchRnd(PULSE_X_MIN, PULSE_X_MAX))
    const y = glitchRound2(glitchSign() * glitchRnd(PULSE_Y_MIN, PULSE_Y_MAX))
    const skew = glitchRound2(glitchSign() * glitchRnd(PULSE_SKEW_MIN, PULSE_SKEW_MAX))
    const split = glitchRound2(glitchRnd(PULSE_SPLIT_MIN, PULSE_SPLIT_MAX))
    const splitY = glitchRound2(glitchSign() * glitchRnd(0, 1.4))
    const dur = Math.round(glitchRnd(PULSE_DUR_MIN, PULSE_DUR_MAX))
    const sliceA = Math.round(Math.random() * PULSE_SLICE_MAX)
    const sliceB = Math.round(Math.random() * PULSE_SLICE_MAX)
    const s = root.style
    s.setProperty('--dsh-hg-pulse-x', x + 'px')
    s.setProperty('--dsh-hg-pulse-y', y + 'px')
    s.setProperty('--dsh-hg-pulse-skew', skew + 'deg')
    s.setProperty('--dsh-hg-pulse-split', split + 'px')
    s.setProperty('--dsh-hg-pulse-split-y', splitY + 'px')
    s.setProperty('--dsh-hg-pulse-dur', dur + 'ms')
    s.setProperty('--dsh-hg-pulse-slice-a', sliceA + '%')
    s.setProperty('--dsh-hg-pulse-slice-b', sliceB + '%')
    glitch.classList.remove('dsh-hg--pulse')
    void glitch.offsetWidth
    glitch.classList.add('dsh-hg--pulse')
    later(function () { glitch.classList.remove('dsh-hg--pulse') }, dur + 30)
  }

  // —— 副光条：开场落地余波（一次性） + 环境浮动（CSS 循环，独立于 glitch 调度）——
  function accentRnd(min, max) { return min + Math.random() * (max - min) }
  function accentSigned(min, max) { return (Math.random() < 0.5 ? -1 : 1) * accentRnd(min, max) }
  function accentRound2(v) { return Math.round(v * 100) / 100 }
  function accentPick(list) { return list[Math.min(list.length - 1, Math.floor(Math.random() * list.length))] }

  function accentRgb() {
    const white = Math.random() < 0.14
    const baseHue = accentPick(ACCENT.hues)
    const h = baseHue + accentRnd(-18, 18)
    const sat = white ? accentRnd(0.12, 0.3) : accentRnd(0.62, 0.98)
    const light = white ? accentRnd(0.8, 0.92) : accentRnd(0.46, 0.62)
    const c = (1 - Math.abs(2 * light - 1)) * sat
    const hp = ((((h % 360) + 360) % 360) / 60)
    const x = c * (1 - Math.abs((hp % 2) - 1))
    let r = 0
    let g = 0
    let b = 0
    if (hp < 1) { r = c; g = x } else if (hp < 2) { r = x; g = c } else if (hp < 3) { g = c; b = x } else if (hp < 4) { g = x; b = c } else if (hp < 5) { r = x; b = c } else { r = c; b = x }
    const m = light - c / 2
    const channel = function (v) { return Math.round(Math.max(0, Math.min(255, (v + m) * 255))) }
    return channel(r) + ', ' + channel(g) + ', ' + channel(b)
  }

  function accentSet(el, name, value) {
    if (el !== null && el !== undefined) el.style.setProperty(name, value)
  }

  function applyLandingBand(el) {
    if (el === null) return 0
    const at = Math.round(accentRnd(0, ACCENT.bandAtMax))
    const dur = Math.round(accentRnd(ACCENT.bandDurMin, ACCENT.bandDurMax))
    const y0 = accentRound2(accentRnd(ACCENT.bandY0Min, ACCENT.bandY0Max))
    const y1 = accentRound2(y0 + accentRnd(ACCENT.bandSweepMin, ACCENT.bandSweepMax))
    const yPeak = accentRound2(y0 + (y1 - y0) * 0.06)
    const peak = accentRound2(accentRnd(ACCENT.bandPeakMin, ACCENT.bandPeakMax))
    accentSet(el, '--dsh-hg-at', at + 'ms')
    accentSet(el, '--dsh-hg-dur', dur + 'ms')
    accentSet(el, '--dsh-hg-rc', accentRgb())
    accentSet(el, '--dsh-hg-rip-y0', y0 + 'vh')
    accentSet(el, '--dsh-hg-rip-ypeak', yPeak + 'vh')
    accentSet(el, '--dsh-hg-rip-y1', y1 + 'vh')
    accentSet(el, '--dsh-hg-rip-peak', String(peak))
    accentSet(el, '--dsh-hg-rip-mid', String(accentRound2(peak * 0.38)))
    accentSet(el, '--dsh-hg-rip-h', accentRound2(accentRnd(ACCENT.bandHeightMin, ACCENT.bandHeightMax)) + 'vh')
    accentSet(el, '--dsh-hg-rip-blur', accentRound2(accentRnd(ACCENT.bandBlurMin, ACCENT.bandBlurMax)) + 'px')
    return at + dur
  }

  function applyLandingRing(el) {
    if (el === null) return 0
    const at = Math.round(accentRnd(ACCENT.ringAtMin, ACCENT.ringAtMax))
    const dur = Math.round(accentRnd(ACCENT.ringDurMin, ACCENT.ringDurMax))
    accentSet(el, '--dsh-hg-at', at + 'ms')
    accentSet(el, '--dsh-hg-dur', dur + 'ms')
    accentSet(el, '--dsh-hg-rc', accentRgb())
    accentSet(el, '--dsh-hg-ring-top', accentRound2(accentRnd(ACCENT.ringTopMin, ACCENT.ringTopMax)) + 'vh')
    accentSet(el, '--dsh-hg-ring-drift', accentRound2(accentRnd(ACCENT.ringDriftMin, ACCENT.ringDriftMax)) + 'vh')
    accentSet(el, '--dsh-hg-ring-peak', String(accentRound2(accentRnd(ACCENT.ringPeakMin, ACCENT.ringPeakMax))))
    return at + dur
  }

  // 开场落地余波：进入强调阶段时播一次（软光带 + 环状波）。
  function playLandingWave() {
    if (G.reduce) return
    const end = Math.max(
      applyLandingBand(accentBandA),
      applyLandingBand(accentBandB),
      applyLandingRing(accentRing)
    )
    root.classList.remove(ACCENT_CLASS)
    void root.offsetWidth
    root.classList.add(ACCENT_CLASS)
    if (accentClearTimer !== null) window.clearTimeout(accentClearTimer)
    accentClearTimer = later(function () {
      accentClearTimer = null
      root.classList.remove(ACCENT_CLASS)
    }, end + 40)
  }

  // 环境浮动副光条：写一次随机参数 + 加类，之后完全交给 CSS 无限循环（无 JS 计时器）。
  function applyAmbientBand(el) {
    accentSet(el, '--dsh-hg-amb-y', accentRound2(accentRnd(AMBIENT.yMin, AMBIENT.yMax)) + 'vh')
    accentSet(el, '--dsh-hg-amb-h', accentRound2(accentRnd(AMBIENT.hMin, AMBIENT.hMax)) + 'vh')
    accentSet(el, '--dsh-hg-amb-blur', accentRound2(accentRnd(AMBIENT.blurMin, AMBIENT.blurMax)) + 'px')
    accentSet(el, '--dsh-hg-amb-peak', String(accentRound2(accentRnd(AMBIENT.peakMin, AMBIENT.peakMax))))
    accentSet(el, '--dsh-hg-amb-drift', accentSigned(AMBIENT.driftMin, AMBIENT.driftMax) + 'vh')
    accentSet(el, '--dsh-hg-amb-dur', Math.round(accentRnd(AMBIENT.durMin, AMBIENT.durMax)) + 'ms')
    accentSet(el, '--dsh-hg-amb-delay', Math.round(accentRnd(AMBIENT.delayMin, AMBIENT.delayMax)) + 'ms')
    accentSet(el, '--dsh-hg-amb-rc', accentRgb())
  }

  function setupAmbientAccent() {
    if (G.reduce) return
    for (let i = 0; i < accentAmbientBands.length; i++) applyAmbientBand(accentAmbientBands[i])
    root.classList.add(AMBIENT_CLASS)
  }

  // 强调阶段是否已经满足"最短显示时长"（就绪早时也要把强调阶段完整播完）。
  function scheduleEndingWhenAllowed() {
    const elapsedInEmphasis = nowMs() - emphasisStartedAt
    const wait = MIN_EMPHASIS_MS - elapsedInEmphasis
    if (wait <= 0) { enterEnding(); return }
    later(function () { if (phase === 'emphasis') enterEnding() }, wait)
  }

  function enterEmphasis() {
    if (phase !== 'start') return
    phase = 'emphasis'
    emphasisStartedAt = nowMs()
    G.state = 'emphasis'
    root.classList.add('dsh-hg--emphasis')
    mark('splash:emphasis')
    // 开场：播一次落地余波，并启动底部环境浮动副光条（之后独立于 glitch 调度）。
    playLandingWave()
    setupAmbientAccent()
    // 强调阶段必定出现：即使就绪信号已在开始阶段内到达，也至少停留 MIN_EMPHASIS_MS。
    if (ready) { scheduleEndingWhenAllowed(); return }
    scheduleNextGlitch()
  }

  function enterStart() {
    phase = 'start'
    G.state = 'start'
    startedAt = nowMs()
    root.classList.remove('dsh-hg--boot-pending')
    root.classList.add('dsh-hg--start')
    if (G.reduce) root.classList.add('dsh-hg--reduce')
    mark('splash:start')
    root.addEventListener('click', onClick)
    window.addEventListener('keydown', onKey, true)
    later(enterEmphasis, START_MS)
    later(function () { if (phase !== 'done') enterEnding() }, MAX_WAIT)
  }

  function reachReady() {
    if (ready) return
    ready = true
    // 强调阶段必定出现且至少播满 MIN_EMPHASIS_MS；开始阶段内就绪则等开始阶段结束后再计时。
    if (phase === 'emphasis') scheduleEndingWhenAllowed()
  }

  function skip() {
    if (phase === 'done') return
    enterEnding(SKIP_LEAVE_MS)
  }

  function abort() {
    if (phase === 'done') return
    enterEnding(SKIP_LEAVE_MS)
  }

  function dispose() {
    if (phase === 'done') return
    phase = 'done'
    G.state = 'done'
    cleanup()
  }

  function elapsed() {
    try { return performance.now() - startedAt } catch (error) { return Date.now() - startedAt }
  }

  function onKey(event) {
    if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      skip()
    }
  }

  function onClick() { skip() }

  G.ready = reachReady
  G.skip = skip
  G.abort = abort
  G.setText = setText
  G.dispose = dispose
  G.elapsed = elapsed
  G.phase = function () { return phase }
  enterStart()
  } catch (error) {
    // 兜底：任何意外都不能让开屏变成"永远不消失的遮罩"——置 off 并清理自己的节点/样式，
    // 浏览器端接管逻辑看到 state=off 时不会回放，界面直接可用。
    try {
      const globalState = globalThis[${JSON.stringify(SPLASH_GLOBAL_KEY)}]
      if (globalState !== undefined && globalState !== null) globalState.state = 'off'
      const rootEl = document.querySelector(${JSON.stringify(SPLASH_BOOT_SELECTOR)})
      if (rootEl !== null) rootEl.remove()
      const styleEl = document.querySelector(${JSON.stringify(SPLASH_BOOT_STYLE_SELECTOR)})
      if (styleEl !== null) styleEl.remove()
    } catch (cleanupError) {}
  }
})()`
}

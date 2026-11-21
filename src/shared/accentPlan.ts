// 开屏动画「副光条」的强调阶段表现：
//   1. 开场落地余波（一次性）：两条软光带 + 一个环状波，在进入强调阶段时播一次，
//      作为主光条落地的余波反馈；
//   2. 环境浮动（持续）：屏幕底部一定高度范围内（默认 0–30vh）的几条副光条，
//      以 CSS 无限循环缓慢上下浮动 + 淡入淡出。它与 glitch 的节奏完全解耦——
//      不使用 setTimeout，进入强调阶段时只做一次"写随机参数 + 加类"，之后交给 CSS。
//
// 随机范围集中在本文件顶部，便于调参；调参时请同步 splashBootScript.ts 里生成的内联实现
// （宿主预注入路径无法 import，数值通过本文件导出的常量烘焙进去）。
//
// 渲染是纯 CSS 动画：本模块只采样参数并写到对应元素的 CSS 变量上，keyframes 读取变量。
// 随机只追求「每次看起来不一样」，不要求可复现，直接用 Math.random()。

/** 副光条可用色相锚点：与主题 token 的青 / 紫 / 品红同族。 */
const PALETTE_HUES = [186, 266, 340]

// =============================================================================
// 开场落地余波（一次性）：软光带 / 环状波
// =============================================================================

/** 软光带：出现延迟、存活时长、纵向扫描范围、强度/形态。 */
export const ACCENT_BAND_AT_MAX_MS = 60
export const ACCENT_BAND_DUR_MIN_MS = 420
export const ACCENT_BAND_DUR_MAX_MS = 620
export const ACCENT_BAND_Y0_MIN_VH = -2
export const ACCENT_BAND_Y0_MAX_VH = 8
export const ACCENT_BAND_SWEEP_MIN_VH = 14
export const ACCENT_BAND_SWEEP_MAX_VH = 28
export const ACCENT_BAND_PEAK_MIN = 0.3
export const ACCENT_BAND_PEAK_MAX = 0.7
export const ACCENT_BAND_HEIGHT_MIN_VH = 12
export const ACCENT_BAND_HEIGHT_MAX_VH = 20
export const ACCENT_BAND_BLUR_MIN_PX = 2
export const ACCENT_BAND_BLUR_MAX_PX = 4.5

/** 环状波：出现延迟、存活时长、纵向位置 / 漂移 / 强度。 */
export const ACCENT_RING_AT_MIN_MS = 20
export const ACCENT_RING_AT_MAX_MS = 90
export const ACCENT_RING_DUR_MIN_MS = 460
export const ACCENT_RING_DUR_MAX_MS = 660
export const ACCENT_RING_TOP_MIN_VH = -19
export const ACCENT_RING_TOP_MAX_VH = -12
export const ACCENT_RING_DRIFT_MIN_VH = 3
export const ACCENT_RING_DRIFT_MAX_VH = 10
export const ACCENT_RING_PEAK_MIN = 0.28
export const ACCENT_RING_PEAK_MAX = 0.62

// =============================================================================
// 环境浮动副光条（持续）：底部 0–30vh 内缓慢上下浮动 + 淡入淡出
// =============================================================================

/** 环境浮动容器高度（屏幕底部起算，vh）。CSS 默认值与此一致，便于调参。 */
export const AMBIENT_HEIGHT_VH = 30

/** 光带条数（模板里固定数量的元素）。 */
export const AMBIENT_BAND_COUNT = 3

/** 纵向基准位置（相对容器底部，vh，0 = 容器最底）。 */
export const AMBIENT_Y_MIN_VH = 0
export const AMBIENT_Y_MAX_VH = 20

/** 光带高度（vh）。 */
export const AMBIENT_BAND_HEIGHT_MIN_VH = 8
export const AMBIENT_BAND_HEIGHT_MAX_VH = 16

/** 模糊半径（px）。 */
export const AMBIENT_BLUR_MIN_PX = 4
export const AMBIENT_BLUR_MAX_PX = 10

/** 峰值不透明度。 */
export const AMBIENT_PEAK_MIN = 0.12
export const AMBIENT_PEAK_MAX = 0.35

/** 上下浮动距离（vh，带符号：正 = 向下，负 = 向上；keyframes 从 0 漂到该值再回来）。 */
export const AMBIENT_DRIFT_MIN_VH = 3
export const AMBIENT_DRIFT_MAX_VH = 8

/** 单次浮动周期（ms）：比 glitch 慢得多。 */
export const AMBIENT_DUR_MIN_MS = 5200
export const AMBIENT_DUR_MAX_MS = 9000

/** 负延迟区间（ms）：让几条光带一开始就处于不同相位。 */
export const AMBIENT_DELAY_MIN_MS = -8000
export const AMBIENT_DELAY_MAX_MS = 0

/** 开场落地余波使用的触发类名。 */
export const ACCENT_CLASS = 'dsh-hg--accent'

/** 环境浮动生效的类名（进入强调阶段时加一次，结束前一直保留）。 */
export const AMBIENT_CLASS = 'dsh-hg--ambient'

/** 环境浮动光带元素选择器。 */
export const AMBIENT_BAND_SELECTOR = '.dsh-hg-ambient__band'

// =============================================================================
// 类型
// =============================================================================

/** 开场余波：一条软光带。 */
export interface AccentBandBurst {
  at: number
  dur: number
  y0: number
  yPeak: number
  y1: number
  peak: number
  mid: number
  height: number
  blur: number
  rgb: string
}

/** 开场余波：环状波。 */
export interface AccentRingBurst {
  at: number
  dur: number
  top: number
  drift: number
  peak: number
  rgb: string
}

/** 开场落地余波（一次性）。 */
export interface LandingWave {
  bands: AccentBandBurst[]
  ring: AccentRingBurst
}

/** 一条环境浮动副光条的随机参数。 */
export interface AmbientBand {
  /** 容器内纵向基准位置（vh，0 = 容器底部）。 */
  y: number
  /** 光带高度（vh）。 */
  height: number
  /** 模糊半径（px）。 */
  blur: number
  /** 峰值不透明度。 */
  peak: number
  /** 上下浮动距离（vh，带符号）。 */
  drift: number
  /** 浮动周期（ms）。 */
  dur: number
  /** 负延迟（ms），用于错开相位。 */
  delay: number
  /** 颜色 RGB 三元组。 */
  rgb: string
}

// =============================================================================
// 随机采样
// =============================================================================

/** 在 [min, max] 内取随机数。 */
function range(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

/** 取带随机符号的幅度。 */
function signed(min: number, max: number): number {
  return (Math.random() < 0.5 ? -1 : 1) * range(min, max)
}

/** 从长度为 length 的列表里随机取下标（不会越界）。 */
function pickIndex(length: number): number {
  return Math.min(length - 1, Math.floor(Math.random() * length))
}

/** 保留两位小数，避免 CSS 变量里出现一长串浮点尾数。 */
function round2(v: number): number {
  return Math.round(v * 100) / 100
}

/** HSL（0–360, 0–1, 0–1）转 CSS 的 "r, g, b" 三元组。 */
function hslToRgbTriple(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = ((((h % 360) + 360) % 360) / 60)
  const x = c * (1 - Math.abs((hp % 2) - 1))
  let r = 0
  let g = 0
  let b = 0
  if (hp < 1) { r = c; g = x } else if (hp < 2) { r = x; g = c } else if (hp < 3) { g = c; b = x } else if (hp < 4) { g = x; b = c } else if (hp < 5) { r = x; b = c } else { r = c; b = x }
  const m = l - c / 2
  const channel = (v: number): number => Math.round(Math.max(0, Math.min(255, (v + m) * 255)))
  return channel(r) + ', ' + channel(g) + ', ' + channel(b)
}

/** 在青 / 紫 / 品红同族色相范围内取一个颜色（少量偏白高光）。 */
function accentRgb(): string {
  const white = Math.random() < 0.14
  const baseHue = PALETTE_HUES[pickIndex(PALETTE_HUES.length)]
  const hue = baseHue + range(-18, 18)
  const sat = white ? range(0.12, 0.3) : range(0.62, 0.98)
  const light = white ? range(0.8, 0.92) : range(0.46, 0.62)
  return hslToRgbTriple(hue, sat, light)
}

/** 采样开场余波的一条软光带。 */
function sampleBand(): AccentBandBurst {
  const at = Math.round(range(0, ACCENT_BAND_AT_MAX_MS))
  const dur = Math.round(range(ACCENT_BAND_DUR_MIN_MS, ACCENT_BAND_DUR_MAX_MS))
  const y0 = round2(range(ACCENT_BAND_Y0_MIN_VH, ACCENT_BAND_Y0_MAX_VH))
  const y1 = round2(y0 + range(ACCENT_BAND_SWEEP_MIN_VH, ACCENT_BAND_SWEEP_MAX_VH))
  const yPeak = round2(y0 + (y1 - y0) * 0.06)
  const peak = round2(range(ACCENT_BAND_PEAK_MIN, ACCENT_BAND_PEAK_MAX))
  return {
    at,
    dur,
    y0,
    yPeak,
    y1,
    peak,
    mid: round2(peak * 0.38),
    height: round2(range(ACCENT_BAND_HEIGHT_MIN_VH, ACCENT_BAND_HEIGHT_MAX_VH)),
    blur: round2(range(ACCENT_BAND_BLUR_MIN_PX, ACCENT_BAND_BLUR_MAX_PX)),
    rgb: accentRgb(),
  }
}

/** 采样开场余波的环状波。 */
function sampleRing(): AccentRingBurst {
  return {
    at: Math.round(range(ACCENT_RING_AT_MIN_MS, ACCENT_RING_AT_MAX_MS)),
    dur: Math.round(range(ACCENT_RING_DUR_MIN_MS, ACCENT_RING_DUR_MAX_MS)),
    top: round2(range(ACCENT_RING_TOP_MIN_VH, ACCENT_RING_TOP_MAX_VH)),
    drift: round2(range(ACCENT_RING_DRIFT_MIN_VH, ACCENT_RING_DRIFT_MAX_VH)),
    peak: round2(range(ACCENT_RING_PEAK_MIN, ACCENT_RING_PEAK_MAX)),
    rgb: accentRgb(),
  }
}

/** 采样一次开场落地余波。 */
export function sampleLandingWave(): LandingWave {
  return {
    bands: [sampleBand(), sampleBand()],
    ring: sampleRing(),
  }
}

/** 采样一条环境浮动副光条。 */
function sampleAmbientBand(): AmbientBand {
  return {
    y: round2(range(AMBIENT_Y_MIN_VH, AMBIENT_Y_MAX_VH)),
    height: round2(range(AMBIENT_BAND_HEIGHT_MIN_VH, AMBIENT_BAND_HEIGHT_MAX_VH)),
    blur: round2(range(AMBIENT_BLUR_MIN_PX, AMBIENT_BLUR_MAX_PX)),
    peak: round2(range(AMBIENT_PEAK_MIN, AMBIENT_PEAK_MAX)),
    drift: round2(signed(AMBIENT_DRIFT_MIN_VH, AMBIENT_DRIFT_MAX_VH)),
    dur: Math.round(range(AMBIENT_DUR_MIN_MS, AMBIENT_DUR_MAX_MS)),
    delay: Math.round(range(AMBIENT_DELAY_MIN_MS, AMBIENT_DELAY_MAX_MS)),
    rgb: accentRgb(),
  }
}

/** 采样一组环境浮动副光条（进入强调阶段时一次）。 */
export function sampleAmbientAccent(): AmbientBand[] {
  const bands: AmbientBand[] = []
  for (let i = 0; i < AMBIENT_BAND_COUNT; i++) bands.push(sampleAmbientBand())
  return bands
}

// =============================================================================
// DOM 应用（浏览器端兜底/预览路径；宿主预注入脚本里有等价内联实现）
// =============================================================================

/** 一个可写 CSS 变量的元素（只需 style.setProperty）。 */
export interface AccentStyleTarget {
  style: { setProperty(name: string, value: string): void }
}

/** 承载副光条的根节点（需要 classList / querySelector / querySelectorAll / 一次 reflow）。 */
export interface AccentRootHost {
  classList: { add(token: string): void; remove(token: string): void }
  querySelector(selector: string): AccentStyleTarget | null
  querySelectorAll(selector: string): ArrayLike<AccentStyleTarget>
  offsetWidth?: number
}

/** 写开场余波的一条软光带，返回结束时刻（ms）。 */
function applyBand(el: AccentStyleTarget | null, band: AccentBandBurst): number {
  if (el === null) return 0
  el.style.setProperty('--dsh-hg-at', band.at + 'ms')
  el.style.setProperty('--dsh-hg-dur', band.dur + 'ms')
  el.style.setProperty('--dsh-hg-rc', band.rgb)
  el.style.setProperty('--dsh-hg-rip-y0', band.y0 + 'vh')
  el.style.setProperty('--dsh-hg-rip-ypeak', band.yPeak + 'vh')
  el.style.setProperty('--dsh-hg-rip-y1', band.y1 + 'vh')
  el.style.setProperty('--dsh-hg-rip-peak', String(band.peak))
  el.style.setProperty('--dsh-hg-rip-mid', String(band.mid))
  el.style.setProperty('--dsh-hg-rip-h', band.height + 'vh')
  el.style.setProperty('--dsh-hg-rip-blur', band.blur + 'px')
  return band.at + band.dur
}

/** 写开场余波的环状波，返回结束时刻（ms）。 */
function applyRing(el: AccentStyleTarget | null, ring: AccentRingBurst): number {
  if (el === null) return 0
  el.style.setProperty('--dsh-hg-at', ring.at + 'ms')
  el.style.setProperty('--dsh-hg-dur', ring.dur + 'ms')
  el.style.setProperty('--dsh-hg-rc', ring.rgb)
  el.style.setProperty('--dsh-hg-ring-top', ring.top + 'vh')
  el.style.setProperty('--dsh-hg-ring-drift', ring.drift + 'vh')
  el.style.setProperty('--dsh-hg-ring-peak', String(ring.peak))
  return ring.at + ring.dur
}

/**
 * 播一次开场落地余波（软光带 + 环状波）。
 * @returns 从触发到全部元素结束的最大时长（ms），用于安排类移除计时器。
 */
export function applyLandingWave(host: AccentRootHost, wave: LandingWave): number {
  const bandA = wave.bands[0]
  const bandB = wave.bands[1]
  const end = Math.max(
    bandA === undefined ? 0 : applyBand(host.querySelector('.dsh-hg-ripple--1'), bandA),
    bandB === undefined ? 0 : applyBand(host.querySelector('.dsh-hg-ripple--3'), bandB),
    applyRing(host.querySelector('.dsh-hg-ripple--2'), wave.ring),
  )
  host.classList.remove(ACCENT_CLASS)
  void host.offsetWidth
  host.classList.add(ACCENT_CLASS)
  return end
}

/**
 * 启动环境浮动副光条：把随机参数写到各光带元素并加 `.dsh-hg--ambient` 类。
 * 之后完全由 CSS 无限循环驱动，不再需要任何 JS 计时器。
 */
export function applyAmbientAccent(host: AccentRootHost, bands: AmbientBand[]): void {
  const nodes = host.querySelectorAll(AMBIENT_BAND_SELECTOR)
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    const band = bands[i]
    if (node === undefined || band === undefined) continue
    node.style.setProperty('--dsh-hg-amb-y', band.y + 'vh')
    node.style.setProperty('--dsh-hg-amb-h', band.height + 'vh')
    node.style.setProperty('--dsh-hg-amb-blur', band.blur + 'px')
    node.style.setProperty('--dsh-hg-amb-peak', String(band.peak))
    node.style.setProperty('--dsh-hg-amb-drift', band.drift + 'vh')
    node.style.setProperty('--dsh-hg-amb-dur', band.dur + 'ms')
    node.style.setProperty('--dsh-hg-amb-delay', band.delay + 'ms')
    node.style.setProperty('--dsh-hg-amb-rc', band.rgb)
  }
  host.classList.add(AMBIENT_CLASS)
}

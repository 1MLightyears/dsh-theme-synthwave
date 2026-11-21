// 开屏动画「Glitch Pulse · 故障脉冲」的单次演出参数与 DOM 应用。
//
// 新模型（见 design/splash-loading-placeholder.md §3.5）：glitch 不再预采样
// "命中次数 + 时刻"，而是在强调阶段内由 setTimeout 随机排下一次演出；每次演出
// 随机位移/斜切/切片/色散/时长，通过 CSS 变量驱动一段固定的 @keyframes。
//
// 边界：本模块不持有任何定时器——setTimeout 调度留在阶段机（splashBootScript.ts 生成的
// 内联脚本 / client/splash.ts 兜底控制器）里；每个强调事件 tick 会在调用 playGlitchPulse()
// 之后紧接着调用 playAccentBurst()（副光条爆发，见 accentPlan.ts）。
//
// 本模块不依赖 DOM 之外的东西；`applyGlitchPulse` 只被浏览器端兜底/预览路径使用，
// 宿主预注入的启动脚本里有等价的一小段内联实现（见 splashBootScript.ts），
// 两者参数范围共用 splashScene.ts 的常量。
//
// 随机只追求「每次看起来不一样」，不要求可复现，直接用 Math.random()。

import {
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
} from './splashScene.ts'

/** 一次 glitch 演出的随机参数。 */
export interface GlitchPulseParams {
  /** 整段文字横向 / 纵向位移（px，带符号）。 */
  x: number
  y: number
  /** 斜切角度（度，带符号）。 */
  skew: number
  /** 青 / 品红通道分离距离（px，正值：品红向右、青向左）。 */
  split: number
  /** 通道纵向分离（px，带符号）。 */
  splitY: number
  /** 演出时长（ms）。 */
  dur: number
  /** 切片上下边界（百分比）。 */
  sliceA: number
  sliceB: number
}

/** 在 [min, max] 内取随机数。 */
function range(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

/** 取带随机符号的幅度。 */
function signed(min: number, max: number): number {
  return (Math.random() < 0.5 ? -1 : 1) * range(min, max)
}

/** 保留两位小数。 */
function round2(v: number): number {
  return Math.round(v * 100) / 100
}

/** 采样一次 glitch 演出参数。 */
export function sampleGlitchPulse(): GlitchPulseParams {
  return {
    x: round2(signed(PULSE_X_MIN_PX, PULSE_X_MAX_PX)),
    y: round2(signed(PULSE_Y_MIN_PX, PULSE_Y_MAX_PX)),
    skew: round2(signed(PULSE_SKEW_MIN_DEG, PULSE_SKEW_MAX_DEG)),
    split: round2(range(PULSE_SPLIT_MIN_PX, PULSE_SPLIT_MAX_PX)),
    splitY: round2(signed(0, 1.4)),
    dur: Math.round(range(PULSE_DUR_MIN_MS, PULSE_DUR_MAX_MS)),
    sliceA: Math.round(Math.random() * PULSE_SLICE_MAX_PCT),
    sliceB: Math.round(Math.random() * PULSE_SLICE_MAX_PCT),
  }
}

/** 可按收 CSS 变量的元素（HTMLElement / SVGElement 等；这里只用到 style.setProperty）。 */
export interface PulseStyleHost {
  style: { setProperty(name: string, value: string): void }
}

/** 可按收 class 的元素。 */
export interface PulseClassHost {
  classList: { add(token: string): void; remove(token: string): void }
}

/**
 * 把一次演出参数写到 CSS 变量并重启脉冲动画。
 * 调用方负责在演出结束后移除脉冲类（或下一次演出前自动重启；本函数内部会先移除再添加，
 * 中间强制一次 reflow，保证 CSS 动画从头播放）。
 * @param styleHost 承载 CSS 变量的元素（通常为开屏根节点）。
 * @param classHost 承载脉冲类的元素（通常为 `.dsh-hg-glitch`）。
 * @param params 本次演出参数。
 * @param pulseClassName 脉冲类名，默认 `dsh-hg--pulse`。
 */
export function applyGlitchPulse(
  styleHost: PulseStyleHost,
  classHost: PulseClassHost & { offsetWidth?: number },
  params: GlitchPulseParams,
  pulseClassName = 'dsh-hg--pulse',
): void {
  const style = styleHost.style
  style.setProperty('--dsh-hg-pulse-x', params.x + 'px')
  style.setProperty('--dsh-hg-pulse-y', params.y + 'px')
  style.setProperty('--dsh-hg-pulse-skew', params.skew + 'deg')
  style.setProperty('--dsh-hg-pulse-split', params.split + 'px')
  style.setProperty('--dsh-hg-pulse-split-y', params.splitY + 'px')
  style.setProperty('--dsh-hg-pulse-dur', params.dur + 'ms')
  style.setProperty('--dsh-hg-pulse-slice-a', params.sliceA + '%')
  style.setProperty('--dsh-hg-pulse-slice-b', params.sliceB + '%')
  classHost.classList.remove(pulseClassName)
  // 读一次布局属性强制 reflow，让同一类名的动画可以重新开始。
  void classHost.offsetWidth
  classHost.classList.add(pulseClassName)
}

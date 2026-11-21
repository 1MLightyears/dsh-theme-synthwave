// 开屏动画「启用一次 / 每次 / 关闭」门控逻辑的唯一来源：
//  - 宿主预注入的 head 门控脚本由 buildSplashGateScript() 生成（在页面解析早期执行）；
//  - 客户端兜底路径用 decideSplashPlay()（TS 版，同一套语义）。
// 两边必须逐条同构，避免"预注入播了/客户端又播一次"或"once 机会被误消耗"。
//
// 本模块必须保持"无 DOM、无 Node 内建模块"。

import { SPLASH_GLOBAL_KEY } from './splashScene.ts'

/** 开屏效果三档：每次打开 / 仅下一次打开 / 关闭。 */
export type SplashMode = 'always' | 'once' | 'off'

/** 合法的开屏模式列表。 */
export const SPLASH_MODES: readonly SplashMode[] = ['always', 'once', 'off']

/** localStorage 键：记录「启用一次」是否已经用掉。 */
export const SPLASH_SEEN_KEY = 'dsh-theme-synthwave:splash-seen'

/** localStorage 键：记录上一次生效的模式；用户重新选择「启用一次」时据此重新给一次机会。 */
export const SPLASH_MODE_KEY = 'dsh-theme-synthwave:splash-mode'

/** 归一化 splash.mode；非法值回退 'once'（与宿主端默认值一致）。 */
export function normalizeSplashMode(value: unknown): SplashMode {
  return value === 'always' || value === 'off' || value === 'once' ? value : 'once'
}

/** 最小 storage 形状：浏览器 localStorage，或预注入脚本里的同名对象。 */
export interface SplashStorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/**
 * 判断本次页面打开是否播放，并顺手维护「上次模式」。
 * 语义：
 *  - always：每次打开都播；
 *  - off：不播；
 *  - once：没播过才播；若用户把模式改成 once（含 off/always → once），重新给一次机会。
 * 真正「用掉」这次机会由调用方在确认播放后 commitSplashSeen()（后台标签页不消耗）。
 */
export function decideSplashPlay(mode: SplashMode, storage: SplashStorageLike): boolean {
  const lastMode = storage.getItem(SPLASH_MODE_KEY)
  storage.setItem(SPLASH_MODE_KEY, mode)
  if (mode === 'off') return false
  if (lastMode !== mode) storage.removeItem(SPLASH_SEEN_KEY)
  if (mode === 'always') return true
  return storage.getItem(SPLASH_SEEN_KEY) !== '1'
}

/** 记录「启用一次」已经用掉（仅 once 模式）。 */
export function commitSplashSeen(mode: SplashMode, storage: SplashStorageLike): void {
  if (mode === 'once') storage.setItem(SPLASH_SEEN_KEY, '1')
}

/**
 * 生成预注入的 head 门控脚本。执行结果写入 `window.__DSH_SYNTHWAVE_SPLASH__`：
 *  - `state: 'armed'`：本趟播放；
 *  - `state: 'off'`：本趟不播（模式关闭 / once 已看过 / 后台标签页），客户端据此不兜底。
 * 同时补充 `reduce`（减少动态效果）与基础时长，供 body 启动脚本使用。
 * @param mode 宿主同步读到的配置模式。
 * @param timing 阶段时长（宿主从共享常量传入，事件用 JSON 序列化）。
 */
export function buildSplashGateScript(mode: SplashMode, timing: { startMs: number; endMs: number; maxWaitMs: number }): string {
  // 注意：不得包含 `</script`；所有可能的运行时错误各自 try/catch。
  return `(() => {
  const KEY_SEEN = ${JSON.stringify(SPLASH_SEEN_KEY)}
  const KEY_MODE = ${JSON.stringify(SPLASH_MODE_KEY)}
  const MODE = ${JSON.stringify(mode)}
  const g = { v: 1, state: 'off', mode: MODE, startMs: ${JSON.stringify(timing.startMs)}, endMs: ${JSON.stringify(timing.endMs)}, maxWaitMs: ${JSON.stringify(timing.maxWaitMs)} }
  try {
    let play = false
    const last = localStorage.getItem(KEY_MODE)
    localStorage.setItem(KEY_MODE, MODE)
    if (last !== MODE) localStorage.removeItem(KEY_SEEN)
    if (MODE === 'always') play = true
    else if (MODE === 'once') play = localStorage.getItem(KEY_SEEN) !== '1'
    if (play && document.visibilityState === 'hidden') play = false
    if (play) {
      if (MODE === 'once') localStorage.setItem(KEY_SEEN, '1')
      g.state = 'armed'
    }
  } catch (error) {
    g.state = 'armed'
  }
  try { g.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches } catch (error) {}
  globalThis[${JSON.stringify(SPLASH_GLOBAL_KEY)}] = g
})()`
}

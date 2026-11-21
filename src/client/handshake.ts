// 客户端开屏「就绪判定」：决定什么时候让开屏进入结束阶段。
//
// 判定原则（见 design/splash-loading-placeholder.md §5.3）：
//  1. 锚点（公开槽位契约）：本插件注册在 shell.overlay 的组件已挂载 = 应用外壳已挂载；
//  2. 可键入（通用判定）：页面上出现可编辑文本表面（contenteditable / textarea / 文本 input）。
//     不硬依赖 DSH 客户端内部 data-* 标记；外壳挂载后若一直找不到，给 SHELL_READY_GRACE_MS 宽限放行；
//  3. 本插件就绪：配置已返回且 token/glow/字号/背景 CSS 已注入（BackgroundController 完成），
//     带 THEME_READY_CAP_MS 上限，避免配置请求挂起拖长等待；
//  4. 总上限 MAX_READY_WAIT_MS：无论如何放行，与宿主阶段机自带的上限互为保险。
//
// 只读观测（querySelector / MutationObserver），不修改 DSH DOM、不抢焦点。

/** 外壳挂载后、可编辑表面仍未出现时的宽限放行（毫秒）。 */
export const SHELL_READY_GRACE_MS = 500

/** 本插件样式注入信号的最长等待（毫秒）。 */
export const THEME_READY_CAP_MS = 2000

/** 可编辑文本表面的通用判定选择器（不绑定 DSH 内部标记）。 */
const EDITABLE_SELECTOR = '[contenteditable="true"], textarea, input:not([type="hidden"])'

/** 就绪监听的控制面。 */
export interface SplashHandshake {
  /** 就绪（或总上限到点）时 resolve。 */
  promise: Promise<void>
  /** 清理定时器与 MutationObserver（插件卸载时调用）。 */
  dispose(): void
}

/** 就绪监听的输入。 */
export interface SplashHandshakeOptions {
  /** 应用外壳已挂载（本插件 shell.overlay 组件的 useEffect 触发）。 */
  shellMounted: Promise<void>
  /** 本插件主题样式已注入（BackgroundController 应用完 token/glow/字号/背景）。 */
  stylesApplied: Promise<void>
  /** 总上限（毫秒）；默认取共享常量时由调用方传入。 */
  maxWaitMs: number
}

/**
 * 创建就绪监听。
 * @param options 外壳挂载 / 样式注入两个信号 + 总上限。
 */
export function createSplashHandshake(options: SplashHandshakeOptions): SplashHandshake {
  let disposed = false
  let resolved = false
  let shellReady = false
  let editableReady = false
  let stylesReady = false
  let resolvePromise: () => void = () => {}
  const promise = new Promise<void>((resolve) => { resolvePromise = resolve })
  const timers: number[] = []
  let observer: MutationObserver | null = null
  let raf = 0

  function later(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      const at = timers.indexOf(id)
      if (at !== -1) timers.splice(at, 1)
      if (!disposed) fn()
    }, ms)
    timers.push(id)
  }

  function clearTimers(): void {
    while (timers.length > 0) {
      const id = timers.pop()
      if (id !== undefined) window.clearTimeout(id)
    }
  }

  function resolveNow(): void {
    if (resolved || disposed) return
    resolved = true
    dispose()
    resolvePromise()
  }

  function maybeResolve(): void {
    if (shellReady && editableReady && stylesReady) resolveNow()
  }

  function checkEditable(): void {
    if (editableReady) return
    let found = false
    try {
      found = document.querySelector(EDITABLE_SELECTOR) !== null
    } catch {
      found = false
    }
    if (!found) return
    editableReady = true
    // 等两帧，确保可编辑表面已经实际绘制出来（而不是刚插入 DOM）。
    raf = window.requestAnimationFrame(() => {
      raf = window.requestAnimationFrame(() => { raf = 0; maybeResolve() })
    })
  }

  function onShellMounted(): void {
    if (disposed || shellReady) return
    shellReady = true
    checkEditable()
    // 外壳挂载后再宽限一小段时间；到点仍未找到可编辑表面也放行（例如非输入型界面）。
    later(() => {
      if (!editableReady) {
        editableReady = true
        maybeResolve()
      }
    }, SHELL_READY_GRACE_MS)
  }

  function onStylesApplied(): void {
    if (disposed || stylesReady) return
    stylesReady = true
    maybeResolve()
  }

  options.shellMounted.then(onShellMounted, onShellMounted)
  options.stylesApplied.then(onStylesApplied, onStylesApplied)

  // 样式注入最长等待：到点即使没收到信号也放行（避免配置请求挂起拖长开屏）。
  later(onStylesApplied, THEME_READY_CAP_MS)

  // 可编辑表面可能在 shellMounted 之前出现，也可能随时出现：持续观察。
  try {
    observer = new MutationObserver(() => { checkEditable() })
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['contenteditable'],
    })
  } catch {
    observer = null
  }

  // 总上限：无论如何放行。
  later(resolveNow, Math.max(0, options.maxWaitMs))

  function dispose(): void {
    if (disposed) return
    disposed = true
    clearTimers()
    if (observer !== null) {
      try { observer.disconnect() } catch { /* ignore */ }
      observer = null
    }
    if (raf !== 0) {
      try { window.cancelAnimationFrame(raf) } catch { /* ignore */ }
      raf = 0
    }
  }

  return { promise, dispose }
}

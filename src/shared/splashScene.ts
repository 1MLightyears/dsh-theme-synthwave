// 开屏动画「三阶段模型」的共享场景定义：宿主预注入与浏览器端共用同一份模板/常量，
// 避免两处漂移。本模块必须保持"无 DOM、无 Node 内建模块"，浏览器 bundle 与宿主 bundle
// 都会内联它。
//
// 三阶段（设计见 design/splash-loading-placeholder.md）：
//   start（固定 START_MS）：落黑 / 点火 / 主光条自上而下扫过一次 / 落地爆闪
//   emphasis（不定长）：文字稳定可读 + 地平线呼吸 + 随机 glitch 脉冲链，直到主界面就绪
//   ending（固定 END_MS）：所有可见元素整体淡出，然后移除

/** 开屏实例的跨层全局键（宿主注入、浏览器接管共用）。 */
export const SPLASH_GLOBAL_KEY = '__DSH_SYNTHWAVE_SPLASH__'

/** 跨层协议版本：客户端只接管已知版本。 */
export const SPLASH_PROTOCOL_VERSION = 1

/** 根节点属性标记：宿主预注入实例为 `boot`，客户端兜底实例为 `client`。 */
export const SPLASH_ROOT_ATTR = 'data-dsh-hg'

/** 宿主预注入实例的根节点选择器。 */
export const SPLASH_BOOT_SELECTOR = '[' + SPLASH_ROOT_ATTR + '="boot"]'

/** 宿主预注入样式表标记。 */
export const SPLASH_BOOT_STYLE_ATTR = 'data-dsh-hg-style'
export const SPLASH_BOOT_STYLE_SELECTOR = '[' + SPLASH_BOOT_STYLE_ATTR + '="boot"]'

// =============================================================================
// 阶段时长（毫秒）
// =============================================================================

/** 开始阶段固定时长：0–100 点火 / 100–520 坠落 / 520 落地爆闪。 */
export const START_MS = 520

/** 结束阶段固定淡出时长。 */
export const END_MS = 500

/** 跳过时的快速淡出时长（与自然结束区分）。 */
export const SKIP_LEAVE_MS = 200

/** 从起播到强制进入结束阶段的上限（含开始阶段）。 */
export const MAX_READY_WAIT_MS = 15000

/**
 * 改动前固定总时长（约 1.8s）。作为默认最短开屏显示时长：保证不会因为主界面就绪得早
 * 而把强调阶段压成 0 —— 强调阶段必定出现，最少持续 MIN_EMPHASIS_MS。
 */
export const MIN_TOTAL_MS = 1800

/** 最短强调阶段时长 = MIN_TOTAL_MS − START_MS − END_MS（默认 780ms）。 */
export const MIN_EMPHASIS_MS = Math.max(0, MIN_TOTAL_MS - START_MS - END_MS)

/** 强调阶段两次"强调事件"的间隔区间（毫秒）。每次事件 = 文字 glitch + 副光条爆发。 */
export const GLITCH_GAP_MIN_MS = 300
export const GLITCH_GAP_MAX_MS = 1000

/** 单次 glitch 演出的动画时长区间（毫秒）。 */
export const PULSE_DUR_MIN_MS = 180
export const PULSE_DUR_MAX_MS = 260

/** 单次 glitch 演出的参数范围（供采样、调试与测试引用）。 */
export const PULSE_X_MIN_PX = 2
export const PULSE_X_MAX_PX = 6
export const PULSE_Y_MIN_PX = 0
export const PULSE_Y_MAX_PX = 3
export const PULSE_SKEW_MIN_DEG = 1
export const PULSE_SKEW_MAX_DEG = 4
export const PULSE_SPLIT_MIN_PX = 2
export const PULSE_SPLIT_MAX_PX = 8
export const PULSE_SLICE_MAX_PCT = 34

/** 强调阶段进入后，第一次 glitch 之前也走同一套随机间隔。 */
export function nextGlitchGapMs(): number {
  return Math.floor(GLITCH_GAP_MIN_MS + (GLITCH_GAP_MAX_MS - GLITCH_GAP_MIN_MS) * Math.random())
}

// =============================================================================
// 场景模板（无文字；文字由调用方以 textContent / 转义字符串写入）
// =============================================================================

/**
 * 场景装饰层模板。所有装饰层放进 `.dsh-hg-scene`（aria-hidden），跳过按钮留在
 * 外层保持可访问；根节点与跳过按钮由调用方包裹。
 */
export const SPLASH_SCENE_TEMPLATE =
  '<div class="dsh-hg-scene" aria-hidden="true">'
  + '  <div class="dsh-hg-layer dsh-hg-veil"></div>'
  + '  <div class="dsh-hg-ambient" aria-hidden="true">'
  + '    <span class="dsh-hg-ambient__band"></span>'
  + '    <span class="dsh-hg-ambient__band"></span>'
  + '    <span class="dsh-hg-ambient__band"></span>'
  + '  </div>'
  + '  <div class="dsh-hg-layer dsh-hg-haze dsh-hg-a"></div>'
  + '  <div class="dsh-hg-layer dsh-hg-scanlines"></div>'
  + '  <div class="dsh-hg-layer dsh-hg-vignette"></div>'
  + '  <div class="dsh-hg-stage dsh-hg-a">'
  + '    <div class="dsh-hg-ignite dsh-hg-a"></div>'
  + '    <div class="dsh-hg-impact dsh-hg-a"></div>'
  + '    <div class="dsh-hg-horizon">'
  + '      <div class="dsh-hg-fall dsh-hg-a">'
  + '        <div class="dsh-hg-trail dsh-hg-a"></div>'
  + '        <div class="dsh-hg-bloom dsh-hg-a"></div>'
  + '        <div class="dsh-hg-line dsh-hg-a"></div>'
  + '        <div class="dsh-hg-hot dsh-hg-a"></div>'
  + '      </div>'
  + '      <div class="dsh-hg-flash dsh-hg-a"></div>'
  + '      <div class="dsh-hg-ripples">'
  + '        <span class="dsh-hg-ripple dsh-hg-ripple--1 dsh-hg-ripple--band"></span>'
  + '        <span class="dsh-hg-ripple dsh-hg-ripple--2 dsh-hg-ripple--ring"></span>'
  + '        <span class="dsh-hg-ripple dsh-hg-ripple--3 dsh-hg-ripple--band"></span>'
  + '      </div>'
  + '      <div class="dsh-hg-dissolve"></div>'
  + '    </div>'
  + '  </div>'
  + '  <div class="dsh-hg-glitch">'
  + '    <span class="dsh-hg-glitch__line">'
  + '      <span class="dsh-hg-glitch__rgb dsh-hg-glitch__rgb--pink">{{TEXT}}</span>'
  + '      <span class="dsh-hg-glitch__rgb dsh-hg-glitch__rgb--cyan">{{TEXT}}</span>'
  + '      <span class="dsh-hg-glitch__base">{{TEXT}}</span>'
  + '    </span>'
  + '  </div>'
  + '</div>'
  + '<button class="dsh-hg-skip dsh-hg-a" type="button" aria-label="跳过开屏动画">跳过<span>SKIP</span></button>'

/** 转义写入 HTML 文本节点的用户文字（配置项 text 是用户输入）。 */
export function escapeHtmlText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * 生成开屏根节点标记（宿主预注入用；文字已转义写入三个文字层）。
 * @param text 归一化后的开屏文字；空字符串 = 不显示文字层。
 */
export function buildSplashMarkup(text: string): string {
  const inner = text === '' ? '' : escapeHtmlText(text)
  const withText = text !== '' ? ' dsh-hg--with-text' : ''
  // 用 split/join 而不是 String.replace：用户文字里的 `$&` 等不会被当成替换模式。
  const template = SPLASH_SCENE_TEMPLATE.split('{{TEXT}}').join(inner)
  return '<div class="dsh-hg' + withText + ' dsh-hg--boot-pending" ' + SPLASH_ROOT_ATTR + '="boot" role="presentation">'
    + template
    + '</div>'
}

/** 防止生成的脚本/样式文本提前闭合宿主元素。 */
export function sanitizeClosingTags(text: string, tag: 'script' | 'style'): string {
  return text.replace(new RegExp('</' + tag, 'gi'), '<\\/' + tag)
}

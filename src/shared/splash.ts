// 开屏动画「故障脉冲」文字：宿主端配置归一化与浏览器端渲染共用同一份默认值/上限，
// 避免「配置里校验一套、界面渲染另一套」的漂移。

/** 默认开屏文字。留空字符串表示不显示文字层，霓虹线回到屏幕正中（原有构图）。 */
export const SPLASH_TEXT_DEFAULT = 'DEEPSEEK HARNESS'

/** 开屏文字长度上限（按 Unicode 码点计）。再长会在窄屏溢出、也超出「中央一小段文字」的设计意图。 */
export const SPLASH_TEXT_MAX = 32

/**
 * 归一化开屏文字：
 *  - 非字符串（缺省 / 数字 / 对象等）→ 回退默认文案；
 *  - 字符串 → 折叠连续空白、去首尾空白；允许空字符串（= 关闭文字层，亮线回正中）；
 *  - 超过上限按码点截断，不切断 emoji 代理对。
 */
export function normalizeSplashText(value: unknown): string {
  if (typeof value !== 'string') return SPLASH_TEXT_DEFAULT
  const text = value.replace(/\s+/g, ' ').trim()
  if (text.length <= SPLASH_TEXT_MAX) return text
  return Array.from(text).slice(0, SPLASH_TEXT_MAX).join('')
}

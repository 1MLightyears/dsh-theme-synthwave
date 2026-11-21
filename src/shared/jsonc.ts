// JSONC（带注释的 JSON）解析：宿主端读配置与浏览器端「记录对象」反序列化共用同一份实现，
// 避免两端对注释/尾随逗号的处理出现漂移。
//
// 注意：这里只负责「读」。写配置统一走宿主 /synthwave-theme-config/save（接收序列化后的记录），
// 不再需要按字段原地改写的工具。

/**
 * 去掉 JSONC 文本中的注释，并清理尾随逗号，返回可直接交给 JSON.parse 的纯 JSON 字符串。
 * @param text 原始 JSONC 文本。
 */
export function stripJsoncComments(text: string): string {
  let out = ''
  let inString = false
  let inLine = false
  let inBlock = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    const n = text[i + 1]
    // 行注释状态：遇到换行结束。
    if (inLine) { if (c === '\n') { inLine = false; out += c } continue }
    // 块注释状态：遇到 */ 结束。
    if (inBlock) { if (c === '*' && n === '/') { inBlock = false; i++ } continue }
    // 字符串内部：原样保留，并跳过转义字符。
    if (inString) {
      out += c
      if (c === '\\' && n !== undefined) { out += n; i++; continue }
      if (c === '"') inString = false
      continue
    }
    if (c === '"') { inString = true; out += c; continue }
    if (c === '/' && n === '/') { inLine = true; i++; continue }
    if (c === '/' && n === '*') { inBlock = true; i++; continue }
    out += c
  }
  return out.replace(/,\s*([}\]])/g, '$1')
}

/** 解析 JSONC 文本为 JS 对象（注释会被忽略，允许尾随逗号）。 */
export function parseJsonc(text: string): any {
  return JSON.parse(stripJsoncComments(text))
}

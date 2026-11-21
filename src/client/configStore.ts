// 客户端「配置记录」：所有配置项值的唯一内存镜像。
//
// 生命周期（与宿主端点约定配套）：
//   1. 插件加载时创建记录对象（值为 null），此时 /save 处于锁定状态；
//   2. 拉取 GET /synthwave-theme-config，把响应里的 `config`（原始配置项形状）灌入记录，
//      并解锁 /save；
//   3. 之后所有配置项修改（开屏模式、动态背景选项、媒体源等）都先改记录对象；
//   4. 保存 = 把记录对象整体序列化后 POST /synthwave-theme-config/save；
//      编辑器「保存」则是先把文本反序列化进记录，再走同一条路径。
//
// 这样设置配置项只剩 /save 一个入口；/remove、/reorder 仍保留为媒体操作端点，成功后
// 由调用方 refresh 重新灌入记录即可。

import { parseJsonc } from '../shared/jsonc.ts'

/** 配置记录（原始配置项形状；未加载完成时为 null）。 */
let record: any = null

/** 记录是否已从宿主加载完成（解锁 /save）。 */
let ready = false

/** 配置记录是否已加载完成；未完成时不允许调用 /save。 */
export function isConfigReady(): boolean {
  return ready
}

/** 获取记录对象（只读使用；修改请走 updateConfigRecord / replaceConfigRecord）。 */
export function getConfigRecord(): any {
  return record
}

/**
 * 灌入宿主返回的配置项记录并解锁 /save。
 * @param config GET /synthwave-theme-config 响应中的 `config` 字段。
 * @returns 是否灌入成功（非对象/数组视为失败，保持锁定）。
 */
export function hydrateConfigRecord(config: unknown): boolean {
  if (config === null || typeof config !== 'object' || Array.isArray(config)) return false
  record = config
  ready = true
  return true
}

/** 清空记录并重新上锁（插件卸载/热重载时调用，避免旧记录被再次保存）。 */
export function resetConfigRecord(): void {
  record = null
  ready = false
}

/**
 * 修改记录中某个路径的值（对象不存在时自动创建）。
 * @param path 形如 ['background', 'video', 'autoplay']。
 * @returns 未加载完成或路径为空时返回 false。
 */
export function updateConfigRecord(path: string[], value: unknown): boolean {
  if (!ready || record === null || path.length === 0) return false
  let target = record
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i]
    if (target[key] === null || typeof target[key] !== 'object' || Array.isArray(target[key])) {
      target[key] = {}
    }
    target = target[key]
  }
  target[path[path.length - 1]] = value
  return true
}

/**
 * 用反序列化后的完整对象替换记录（编辑器「保存」用）。
 * @returns 未加载完成或值不是普通对象时返回 false。
 */
export function replaceConfigRecord(next: unknown): boolean {
  if (!ready) return false
  if (next === null || typeof next !== 'object' || Array.isArray(next)) return false
  record = next
  return true
}

/** 反序列化编辑器文本为配置对象（JSONC：允许注释与尾随逗号；非法时抛错）。 */
export function parseConfigText(text: string): any {
  return parseJsonc(text)
}

/** 深拷贝当前记录（JSON 值安全；用于保存失败时回滚，因为 updateConfigRecord 是原地修改）。 */
export function snapshotConfigRecord(): any {
  if (record === null) return null
  return JSON.parse(JSON.stringify(record))
}

/** 序列化记录对象（标准 JSON；/save 的写入内容）。 */
export function serializeConfigRecord(): string {
  return JSON.stringify(record, null, 2) + '\n'
}

/**
 * 把当前记录整体保存到宿主 /save。
 * 未加载完成时直接拒绝（对应初始化阶段「不允许调用 /save」的约束）。
 * @returns ok=true 时附带实际发送的序列化文本，便于编辑器同步「已保存」状态。
 */
export function saveConfigRecord(): Promise<{ ok: boolean; error?: string; raw?: string }> {
  if (!ready || record === null) {
    return Promise.resolve({ ok: false, error: '配置尚未加载完成，暂不可保存' })
  }
  let raw: string
  try {
    raw = serializeConfigRecord()
  } catch (e) {
    return Promise.resolve({ ok: false, error: '配置序列化失败：' + String((e as Error)?.message || e) })
  }
  return fetch('/synthwave-theme-config/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw }),
  })
    .then((res) => res.json().then((data: any) => ({ res, data })))
    .then(({ res, data }) => {
      if (!res.ok || data === null || data.ok !== true) {
        return { ok: false, error: String((data && data.error) || ('HTTP ' + res.status)) }
      }
      return { ok: true, raw }
    })
    .catch((e) => ({ ok: false, error: String((e as Error)?.message || e) }))
}

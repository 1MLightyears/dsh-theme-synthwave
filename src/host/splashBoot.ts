// 宿主侧开屏预注入：把本插件开屏所需的最少内容追加到 DSH 的 index 注入表。
//
// 不修改 DSH 本体、不改写其它插件的注入行：本模块只构造本插件自己的行，
// 由 host/index.ts 的 listener `table.push(...)` 追加（DSH 公开的 webserver/index-inject 事件）。
//
// 配置读取是同步的（注入回调同步执行）：只读 splash.mode / text / bootInject 三个字段，
// 不触发媒体解析、不做写操作；读不到（文件尚未创建/解析失败）返回 null → 本趟不注入，
// 由浏览器端兜底路径接管。

import { readFileSync } from 'node:fs'

import { parseJsonc } from './jsonc.ts'
import { normalizeSplashText } from '../shared/splash.ts'
import { normalizeSplashMode, type SplashMode } from '../shared/splashGate.ts'
import { buildSplashBootScript } from '../shared/splashBootScript.ts'
import { buildSplashCss } from '../shared/splashCss.ts'
import { buildSplashGateScript } from '../shared/splashGate.ts'
import {
  buildSplashMarkup,
  sanitizeClosingTags,
  END_MS,
  MAX_READY_WAIT_MS,
  SPLASH_GLOBAL_KEY,
  START_MS,
} from '../shared/splashScene.ts'

/** 宿主同步读到的开屏配置子集。 */
export interface SplashBootConfig {
  mode: SplashMode
  text: string
  /** 是否允许宿主预注入（splash.bootInject，默认 true）。 */
  bootInject: boolean
}

/**
 * DSH `IndexInjection` 的结构子集（本插件只用到 global/style/script/html 四种）。
 * 不 import DSH 包，避免运行期依赖；形状与 host webserver 的公开行类型一致。
 */
export type SplashIndexInjection =
  | { kind: 'global'; name: string; value: unknown }
  | { kind: 'style'; text: string }
  | { kind: 'script'; placement: 'head' | 'body'; text: string }
  | { kind: 'html'; placement: 'head' | 'body'; html: string }

/** 归一化 splash.bootInject：非布尔值回退 true（默认开启预注入）。 */
export function normalizeSplashBootInject(value: unknown): boolean {
  return typeof value === 'boolean' ? value : true
}

/**
 * 同步读取开屏配置子集（只读，不创建/不写配置文件）。
 * @param configPath profile 下本插件配置文件路径；null 表示未知 profile。
 * @returns 配置子集；文件不存在 / 读取失败 / 解析失败返回 null。
 */
export function readSplashBootConfigSync(configPath: string | null): SplashBootConfig | null {
  if (configPath === null) return null
  let raw: string
  try {
    raw = readFileSync(configPath, 'utf8')
  } catch {
    return null
  }
  let parsed: unknown
  try {
    parsed = parseJsonc(raw)
  } catch {
    return null
  }
  const root = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : {}
  const splashRaw = root.splash
  const splash = splashRaw !== null && typeof splashRaw === 'object' && !Array.isArray(splashRaw)
    ? splashRaw as Record<string, unknown>
    : {}
  return {
    mode: normalizeSplashMode(splash.mode),
    text: normalizeSplashText(splash.text),
    bootInject: normalizeSplashBootInject(splash.bootInject),
  }
}

/**
 * 构造本插件要追加到 index 注入表的行（顺序固定）。
 *  - 模式 off / 关闭预注入：只返回一枚「本次不播」global 标记（或空数组）；
 *  - 其余模式：global → 场景 CSS → 门控脚本（head）→ 场景 DOM → 阶段机脚本（body）。
 * @param cfg 同步读到的开屏配置。
 */
export function buildSplashInjections(cfg: SplashBootConfig): SplashIndexInjection[] {
  if (!cfg.bootInject) return []

  const base = {
    v: 1,
    mode: cfg.mode,
    startMs: START_MS,
    endMs: END_MS,
    maxWaitMs: MAX_READY_WAIT_MS,
  }

  // 关闭：只告诉浏览器端"本次不播"，不注入 CSS/DOM，避免任何可见帧。
  if (cfg.mode === 'off') {
    return [{ kind: 'global', name: SPLASH_GLOBAL_KEY, value: { ...base, state: 'off' } }]
  }

  const css = buildSplashCss()
  const gateScript = buildSplashGateScript(cfg.mode, {
    startMs: START_MS,
    endMs: END_MS,
    maxWaitMs: MAX_READY_WAIT_MS,
  })
  const bootScript = buildSplashBootScript()

  return [
    // 先放一份 armed 默认值：门控脚本随后按 localStorage 改成 off/armed。
    { kind: 'global', name: SPLASH_GLOBAL_KEY, value: { ...base, state: 'armed' } },
    { kind: 'style', text: sanitizeClosingTags(css, 'style') },
    { kind: 'script', placement: 'head', text: sanitizeClosingTags(gateScript, 'script') },
    { kind: 'html', placement: 'body', html: buildSplashMarkup(cfg.text) },
    { kind: 'script', placement: 'body', text: sanitizeClosingTags(bootScript, 'script') },
  ]
}

// dsh-theme-synthwave 浏览器端入口：开屏动画（三阶段 / 承载启动期加载占位）、霓虹发光、
// 半透明面板 token、背景（视频/图片/气泡）、字号缩放，并把合成波风格主题的配置表单挂到
// 侧边栏「插件」管理页。配置由宿主端 /synthwave-theme-config 提供。
//
// 与旧实现的关键差异（design/splash-loading-placeholder.md）：
//  1. 开屏不再等待 slots/theme 服务，也不等待配置请求：apply 一进来先接管宿主预注入实例
//     （没有预注入时创建兜底实例），保证开屏尽早存在/起播；
//  2. 主题相关注册挪进 ctx.inject(['slots','theme'])，等公开服务就绪后再做；
//  3. 就绪判定（应用外壳挂载 + 可键入表面 + 本插件样式注入）完成后通知开屏进入结束阶段。

import { createElement, useEffect } from 'react'
import { BundleConfigEntry } from './ConfigForm.ts'
import { buildTokens, buildGlowCss, buildAmbientCss } from './css.ts'
import { injectBackground } from './background.ts'
import { hydrateConfigRecord, resetConfigRecord } from './configStore.ts'
import { createSplashHandshake } from './handshake.ts'
import { mountSplash } from './splash.ts'
import { normalizeSplashMode } from '../shared/splashGate.ts'
import { MAX_READY_WAIT_MS } from '../shared/splashScene.ts'
import { SPLASH_TEXT_DEFAULT, normalizeSplashText } from '../shared/splash.ts'

/** 本插件的包名：plugins.bundle.config 槽位的 key 必须与 package.json 的 name 完全一致（宿主按 pkg.name 派发）。 */
const PLUGIN_NAME = '@1mlightyears/dsh-theme-synthwave'

/** 浏览器端排错日志前缀，便于在 DevTools 控制台 grep 本插件。 */
const LOG_PREFIX = '[dsh-theme-synthwave]'

/** 输出一条浏览器端排错日志（交互逻辑前调用，方便定位主题加载卡在哪一步）。 */
function log(message: string): void {
  console.log(LOG_PREFIX + ' ' + message)
}

/** 配置拉取失败时的最终兜底：与宿主 /synthwave-theme-config 的响应同构。 */
const FALLBACK_CONFIG: any = {
  textGlow: null,
  background: {
    video: null, images: [],
    slideshow: { intervalMs: 8000, order: 'sequential' },
    baseAlpha: 0.5, blur: 2, defaultEffect: 1, imagesAlpha: 0.85,
  },
  splash: { mode: 'once', text: SPLASH_TEXT_DEFAULT, bootInject: true },
  fontScale: 1,
}

/**
 * 浏览器端入口。注意：这里**不再**声明模块级 `inject = ['slots','theme']`——那会把整个
 * 插件的激活（包括开屏挂载）拖到 ui-theme/ui-renderer 依赖链之后。开屏只需要 DOM 与本地
 * storage；主题相关注册在函数内部用 ctx.inject 等公开服务就绪。
 */
export function apply(ctx: any): void {
  log('浏览器端主题插件加载')

  // ── ① 开屏优先：接管宿主预注入实例（或创建浏览器端兜底实例） ──────────────
  const splash = mountSplash()
  ctx.effect(() => () => splash.dispose())
  ctx.effect(() => () => resetConfigRecord())

  // ── ② 主题配置：开屏与背景控制器共用同一个请求（每次页面加载只发一次） ────
  let configFromHost = false
  const configPromise: Promise<any> = (async () => {
    try {
      log('拉取主题配置')
      const res = await fetch('/synthwave-theme-config')
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const payload = await res.json()
      // 配置记录：宿主返回原始配置项形状的 config；灌入后 /save 才解锁。
      // 拉取失败时记录保持锁定（保存按钮禁用），避免在未知状态下覆盖用户配置。
      if (payload && payload.config !== undefined) {
        if (!hydrateConfigRecord(payload.config)) {
          log('配置记录初始化失败：响应缺少 config 字段，/save 保持锁定')
        }
        configFromHost = true
      } else {
        log('配置记录初始化失败：响应缺少 config 字段，/save 保持锁定')
      }
      return payload
    } catch (e) {
      // 非静默：至少留下一条可 grep 的失败日志。
      log('拉取主题配置失败，使用内置默认配置：' + String((e as Error)?.message || e))
      return FALLBACK_CONFIG
    }
  })()

  configPromise.then((cfg) => {
    // 开屏文字：新宿主在派生字段 splash.text 提供；旧宿主（升级后尚未重启）回退读原始
    // 配置记录里的 config.splash.text；两者都没有时回退默认文案（normalizeSplashText）。
    const rawText = cfg?.splash?.text !== undefined ? cfg.splash.text : cfg?.config?.splash?.text
    splash.start(normalizeSplashMode(cfg?.splash?.mode), normalizeSplashText(rawText), { configFromHost })
  })

  // ── ③ 就绪判定 → 通知开屏进入结束阶段 ──────────────────────────────────────
  // 锚点 = 本插件 shell.overlay 组件挂载；可键入 = DOM 出现可编辑文本表面；
  // 本插件就绪 = token/glow/字号/背景 CSS 已注入。三级都满足或到达上限后放行。
  let resolveShellMounted!: () => void
  let resolveStylesApplied!: () => void
  const shellMounted = new Promise<void>((resolve) => { resolveShellMounted = resolve })
  const stylesApplied = new Promise<void>((resolve) => { resolveStylesApplied = resolve })
  const handshake = createSplashHandshake({ shellMounted, stylesApplied, maxWaitMs: MAX_READY_WAIT_MS })
  handshake.promise.then(() => splash.ready())
  ctx.effect(() => () => handshake.dispose())

  // ── ④ 主题/槽位相关：等公开服务就绪后再注册 ────────────────────────────────
  ctx.inject(['slots', 'theme'], (scope: any) => {
    const theme = scope.get('theme')
    const slots = scope.get('slots')
    if (theme === undefined || slots === undefined) return

    // 氛围/扫描线 CSS 作为插件自有的 <style> 标签注入，卸载时移除。
    const ambientTag = document.createElement('style')
    ambientTag.dataset.plugin = PLUGIN_NAME
    ambientTag.dataset.pluginCss = 'ambient'
    ambientTag.textContent = buildAmbientCss()
    document.head.appendChild(ambientTag)
    scope.effect(() => () => { ambientTag.remove() })

    /** 背景控制器组件：拉取配置并应用 token、发光、字号与背景，卸载时全部清理。 */
    function BackgroundController() {
      useEffect(() => {
        let disposed = false
        const disposers: Array<() => void> = []
        // 应用外壳已挂载（本组件注册在 shell.overlay 槽位里）。
        resolveShellMounted()
        void (async () => {
          const cfg: any = await configPromise
          if (disposed) { resolveStylesApplied(); return }
          try {
            disposers.push(theme.overrideTokens('dsh-theme-synthwave', buildTokens(cfg.background.baseAlpha)))

            // 注入霓虹发光样式。
            const glowTag = document.createElement('style')
            glowTag.dataset.plugin = PLUGIN_NAME
            glowTag.dataset.pluginCss = 'glow'
            glowTag.textContent = buildGlowCss(cfg.textGlow)
            document.head.appendChild(glowTag)
            disposers.push(() => { glowTag.remove() })

            // 根字号缩放 rem/em 排版，不改变布局或 Firefox 下固定定位弹窗的几何形状。
            const fs2 = typeof cfg.fontScale === 'number' && cfg.fontScale > 0 ? cfg.fontScale : 1
            const fontScaleTag = document.createElement('style')
            fontScaleTag.dataset.plugin = PLUGIN_NAME
            fontScaleTag.dataset.pluginCss = 'font-scale'
            fontScaleTag.textContent = 'html { font-size: ' + (Math.round(fs2 * 10000) / 100) + '%; }'
            document.head.appendChild(fontScaleTag)
            disposers.push(() => { fontScaleTag.remove() })

            // 注入背景（视频 / 图片轮播 / 气泡）。
            disposers.push(injectBackground(cfg))
          } catch (e) {
            log('应用主题样式失败：' + String((e as Error)?.message || e))
          } finally {
            // 无论成功/失败都放行开屏的"本插件就绪"信号（失败时由就绪判定的上限兜底）。
            resolveStylesApplied()
          }
        })()
        return () => {
          disposed = true
          resolveStylesApplied()
          for (const d of disposers) { try { d() } catch (e) { /* ignore */ } }
        }
      }, [])
      return null
    }

    // 把氛围叠加层注入 shell.overlay 槽位。
    slots.inject('shell.overlay', () => slots.register(
      { name: 'shell.overlay', id: 'dsh-theme-synthwave-hud', order: -1000 },
      () => createElement(
        'div',
        { className: 'dsh-synthwave-overlay', 'aria-hidden': 'true' },
        createElement('div', { className: 'dsh-synthwave-scanlines' }),
        createElement('div', { className: 'dsh-synthwave-glow' }),
        createElement('div', { className: 'dsh-synthwave-vignette' }),
        createElement(BackgroundController),
      ),
    ))

    // 把配置表单注入侧边栏「插件」管理页。DSH 0.1.6 起 ui-plugin-manager 在主列渲染
    // 「插件」管理页（侧边栏「新会话」下方的「插件」入口），并为自带配置的 bundle 声明
    // plugins.bundle.config keyed 槽位（见 ui-plugin-manager/src/client/slot-contract.ts）：
    // 页面按 pkg.name 派发，view: 'page' 渲染插件详情页里的完整表单，view: 'summary'
    // 渲染标题下的一行简介。槽位由 main#plugins 条目挂载时声明，slots.inject 会在其
    // 就绪后自动完成注册（管理页未打开过也不出错）。
    slots.inject('plugins.bundle.config', () => slots.register(
      { name: 'plugins.bundle.config', key: PLUGIN_NAME },
      BundleConfigEntry,
    ))

    // 如需把同一份配置表单同时留在左下角「设置 → 插件」分区（settings.plugins.tab
    // 标签页），取消下面的注释即可——两处共用同一 ConfigForm 组件，天然保持一致：
    // slots.inject('settings.plugins.tab', () => slots.register(
    //   { name: 'settings.plugins.tab', id: 'synthwave-theme', order: 20, label: '合成波风格主题' },
    //   () => createElement(BundleConfigEntry, { view: 'page' }),
    // ))
  })
}

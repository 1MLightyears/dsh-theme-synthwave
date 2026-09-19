// dsh-theme-synthwave 浏览器端入口：注入霓虹发光、半透明面板 token、背景（视频/图片/气泡）、
// 字号缩放，并把合成波风格主题的配置表单挂到侧边栏「插件」管理页。配置由宿主端
// /synthwave-theme-config 提供。

import { createElement, useEffect } from 'react'
import { BundleConfigEntry } from './ConfigForm.ts'
import { buildTokens, buildGlowCss, buildAmbientCss } from './css.ts'
import { injectBackground } from './background.ts'

/** 本插件的包名：plugins.bundle.config 槽位的 key 必须与 package.json 的 name 完全一致（宿主按 pkg.name 派发）。 */
const PLUGIN_NAME = '@1mlightyears/dsh-theme-synthwave'

/** 浏览器端排错日志前缀，便于在 DevTools 控制台 grep 本插件。 */
const LOG_PREFIX = '[dsh-theme-synthwave]'

/** 输出一条浏览器端排错日志（交互逻辑前调用，方便定位主题加载卡在哪一步）。 */
function log(message: string): void {
  console.log(LOG_PREFIX + ' ' + message)
}

/**
 * Cordis 服务注入声明：本入口依赖 `slots`（ui-renderer 提供）与 `theme`（ui-theme 提供）。
 * Loader 的 entry 激活是分组并行的（EntryGroup → Promise.allSettled）：不声明等待时，
 * 本插件可能先于 ui-theme/ui-renderer 激活，ctx.get 返回 undefined 走早退分支被静默吞掉，
 * 表现为「插件行在启动图里，但主题与配置页全都不出现」。声明后本 fiber 会等两个服务
 * 就绪才激活（与官方 ui-sidebar-terminal 等客户端插件同一机制）。
 */
export const inject = ['slots', 'theme']

export function apply(ctx: any): void {
  const theme = ctx.get('theme')
  const slots = ctx.get('slots')
  if (theme === undefined || slots === undefined) return
  log('浏览器端主题插件加载')
  // 氛围/发光 CSS 作为插件自有的 <style> 标签注入，卸载时移除。
  const ambientTag = document.createElement('style')
  ambientTag.dataset.plugin = PLUGIN_NAME
  ambientTag.dataset.pluginCss = 'ambient'
  ambientTag.textContent = buildAmbientCss()
  document.head.appendChild(ambientTag)
  ctx.effect(() => () => { ambientTag.remove() })

  /** 背景控制器组件：拉取配置并应用 token、发光、字号与背景，卸载时全部清理。 */
  function BackgroundController() {
    useEffect(() => {
      let disposed = false
      const disposers: Array<() => void> = []
      void (async () => {
        // 内置默认配置：与宿主 /synthwave-theme-config 的响应同构（fetch 失败/宿主 5xx 时的最终兜底）。
        let cfg: any = {
          textGlow: null,
          background: {
            video: null, images: [],
            slideshow: { intervalMs: 8000, order: 'sequential' },
            baseAlpha: 0.5, blur: 2, defaultEffect: 1, imagesAlpha: 0.85,
          },
          fontScale: 1,
        }
        try {
          log('拉取主题配置')
          const res = await fetch('/synthwave-theme-config')
          // 宿主 5xx（配置读取失败的降级响应）不再当作正常配置吞掉。
          if (!res.ok) throw new Error('HTTP ' + res.status)
          cfg = await res.json()
        } catch (e) {
          // 非静默：至少留下一条可 grep 的失败日志。
          log('拉取主题配置失败，使用内置默认配置：' + String((e as Error)?.message || e))
        }
        if (disposed) return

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
      })()
      return () => {
        disposed = true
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
}

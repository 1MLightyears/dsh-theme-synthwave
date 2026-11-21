// 合成波主题的配置表单：提供选择/上传背景媒体、移除媒体记录、编辑配置文件
// （含保存/取消）等交互，经侧边栏「插件」管理页呈现。
// DSH 0.1.6 起 ui-plugin-manager 在主列渲染「插件」管理页，并声明
// plugins.bundle.config keyed 槽位承载各 bundle 自带的配置表单（按包名派发，
// 见 ui-plugin-manager/src/client/slot-contract.ts）；本插件的配置表单即注册于该
// 槽位（页面的标题、图标与面包屑由宿主页自己绘制，这里只出表单本身）。

import { createElement, useEffect, useRef, useState } from 'react'
import css from './ConfigForm.module.css'
import { clearCachedVideos, formatBytes } from './videoCache.ts'
import {
  getConfigRecord, hydrateConfigRecord, isConfigReady, parseConfigText,
  replaceConfigRecord, saveConfigRecord, serializeConfigRecord, snapshotConfigRecord, updateConfigRecord,
} from './configStore.ts'
import { previewSplash, resetSplashSeen } from './splash.ts'
import { SPLASH_TEXT_DEFAULT, SPLASH_TEXT_MAX, normalizeSplashText } from '../shared/splash.ts'

type Kind = 'video' | 'image'

/** 日志前缀，便于在 DevTools 控制台 grep 本卡片的排错日志。 */
const LOG_PREFIX = '[dsh-theme-synthwave]'

/** 输出一条浏览器端排错日志（交互逻辑前调用）。 */
function log(message: string): void {
  console.log(LOG_PREFIX + ' ' + message)
}

/** 发送一个 JSON POST 请求并解析 JSON 响应。 */
function jsonPost(url: string, body: unknown): Promise<any> {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then((res) => res.json())
}

/** 宿主派发配置条目时的视图位：summary 是标题下的一行简介，page 是带保存控件的完整表单。 */
export interface BundleConfigEntryProps {
  /** 宿主请求的视图：`summary` 渲染一行简介；`page` 渲染完整配置表单（plugins.bundle.config 只会收到 page）。 */
  readonly view?: 'summary' | 'page'
}

/** 配置表单主体：挑选/上传背景媒体、移除媒体记录、编辑配置文件、打开当前配置或示例。 */
export function ConfigForm() {
  const [path, setPath] = useState('')
  const [hint, setHint] = useState('')

  // 内联 JSONC 编辑器状态（脏检查 + 保存 + 取消）。
  const [raw, setRaw] = useState('')
  const [savedRaw, setSavedRaw] = useState('')
  const [saving, setSaving] = useState(false)
  const [parseError, setParseError] = useState(false)
  const dirty = raw !== savedRaw

  // URL / 本地路径来源输入。
  const [sourceKind, setSourceKind] = useState<Kind>('video')
  const [sourceValue, setSourceValue] = useState('')

  // 当前媒体记录（原始引用），用于展示与移除。imagePaths 即背景轮播顺序。
  const [videoPath, setVideoPath] = useState('')
  const [imagePaths, setImagePaths] = useState<string[]>([])
  const [removing, setRemoving] = useState(false)

  // 缩略图网格：生成失败/远程/avif 走占位图；拖拽排序的瞬时状态。
  const [thumbFailed, setThumbFailed] = useState<Record<string, boolean>>({})
  const [dragRef, setDragRef] = useState<string | null>(null)
  const [overRef, setOverRef] = useState<string | null>(null)

  // 轻量 toast（上传/删除/排序等自动保存动作的结果提示）。
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null)
  const toastTimer = useRef<number | null>(null)

  // 上传进度。
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)

  // 动态背景选项：自动播放策略 + 浏览器缓存天数 + 清理缓存状态（修改后自动保存）。
  const [autoplay, setAutoplay] = useState('never')
  const [cacheDays, setCacheDays] = useState('30')
  const [clearing, setClearing] = useState(false)

  // 开屏动画：模式（always|once|off）与故障文字，修改后自动保存。
  // 文字留空 = 不显示文字层，霓虹线回到屏幕正中（与原构图一致）。
  const [splashMode, setSplashMode] = useState('once')
  const [splashText, setSplashText] = useState<string>(SPLASH_TEXT_DEFAULT)

  // 配置文件（JSONC）抽屉默认收起：结构化设置已覆盖常用需求，避免误编辑。
  const [editorOpen, setEditorOpen] = useState(false)

  // 自动保存：连续修改合并为一次整体 /save；保存失败时回滚到首次修改前的记录。
  const autoSaveTimer = useRef<number | null>(null)
  const autoSavePrevious = useRef<any>(null)
  const autoSaveOnSaved = useRef<(() => void) | null>(null)

  // 配置记录是否已从宿主加载完成；未加载前所有保存按钮禁用（/save 锁定）。
  const [configReady, setConfigReady] = useState(isConfigReady())

  const imageInput = useRef<HTMLInputElement | null>(null)
  const videoInput = useRef<HTMLInputElement | null>(null)

  /** 拉取配置原文（含解析状态）与当前媒体记录，回填到编辑器与媒体列表。 */
  const refresh = () => {
    log('刷新配置原文与媒体记录')
    fetch('/synthwave-theme-config/raw')
      .then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json() })
      .then((data) => {
        if (data && typeof data.path === 'string') setPath(data.path)
        if (data && typeof data.raw === 'string') { setRaw(data.raw); setSavedRaw(data.raw) }
        if (data && typeof data.parseError === 'boolean') setParseError(data.parseError)
      })
      .catch(() => setHint('配置原文读取失败（宿主端异常？）'))
    fetch('/synthwave-theme-config')
      .then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json() })
      .then((data) => {
        if (data && data.sources) {
          setVideoPath(typeof data.sources.video === 'string' ? data.sources.video : '')
          setImagePaths(Array.isArray(data.sources.images) ? data.sources.images.filter((p: any) => typeof p === 'string') : [])
        }
        // 动态背景选项：优先读 background.video（有视频时存在），否则读 background 级默认。
        const v = data && data.background && data.background.video
        const ap = (v && typeof v.autoplay === 'string') ? v.autoplay : (data && data.background && data.background.videoAutoplay)
        const cd = (v && typeof v.cacheDays === 'number') ? v.cacheDays : (data && data.background && data.background.videoCacheDays)
        if (typeof ap === 'string') setAutoplay(ap)
        if (typeof cd === 'number') setCacheDays(String(cd))
        // 开屏动画模式（宿主已归一化，非法值会回退 once）。
        const sm = data && data.splash && data.splash.mode
        if (sm === 'always' || sm === 'once' || sm === 'off') setSplashMode(sm)
        // 开屏文字：优先读宿主派生字段；旧宿主（升级后未重启）没有该字段时回退原始配置记录。
        const derivedText = data && data.splash ? data.splash.text : undefined
        const recordText = data && data.config && data.config.splash ? data.config.splash.text : undefined
        const st = derivedText !== undefined ? derivedText : recordText
        if (st !== undefined) setSplashText(normalizeSplashText(st))
        // 配置记录：宿主返回原始配置项形状的 config，灌入后解锁 /save。
        if (data && data.config !== undefined && hydrateConfigRecord(data.config)) setConfigReady(true)
        // 宿主合并配置时回退过非法字段（configIssues）：如实提示，不静默。
        if (data && Array.isArray(data.configIssues) && data.configIssues.length > 0) {
          setHint('配置存在无效字段：' + data.configIssues.join('；'))
        }
      })
      .catch(() => setHint('配置读取失败（宿主端异常？）'))
  }

  // 卡片挂载时先拉取一次配置。
  useEffect(() => {
    refresh()
  }, [])

  /** 复制配置路径到剪贴板；不可用时退化为直接展示路径。 */
  const copy = () => {
    log('复制配置路径')
    const clipboard = (navigator as any).clipboard
    if (clipboard === undefined) { setHint(path); return }
    clipboard.writeText(path).then(() => setHint('路径已复制'), () => setHint('复制失败'))
  }

  /** 请求宿主端打开当前 profile 配置文件。 */
  const openConfig = () => {
    log('打开配置文件')
    setHint('正在打开…')
    fetch('/synthwave-theme-config/open', { method: 'POST' })
      .then((res) => res.json())
      .then((result) => setHint(result && result.ok ? '已打开' : String((result && result.error) || '打开失败')))
      .catch(() => setHint('打开失败'))
  }

  /** 请求宿主端打开随包发布的示例配置。 */
  const openExample = () => {
    log('打开示例配置')
    setHint('正在打开示例…')
    fetch('/synthwave-theme-config/open-example', { method: 'POST' })
      .then((res) => res.json())
      .then((result) => setHint(result && result.ok ? '已打开示例配置' : String((result && result.error) || '打开失败')))
      .catch(() => setHint('打开失败'))
  }

  /**
   * 保存编辑器内容：先把文本反序列化进配置记录，再把记录整体序列化走 /save。
   * 有解析错误时不落盘；保存失败时把记录回滚到保存前的状态。
   */
  const save = () => {
    if (saving || !dirty) return
    if (!configReady) { setHint('配置记录尚未加载完成，暂不可保存'); return }
    let next: any
    try {
      next = parseConfigText(raw)
    } catch (e) {
      setHint('JSONC 解析失败：' + String((e as Error)?.message || e))
      return
    }
    if (next === null || typeof next !== 'object' || Array.isArray(next)) {
      setHint('保存失败：配置顶层必须是 JSON 对象')
      return
    }
    const previous = getConfigRecord()
    if (!replaceConfigRecord(next)) { setHint('保存失败：配置记录未就绪'); return }
    log('保存配置记录（编辑器）')
    setSaving(true)
    setHint('正在保存…')
    void saveConfigRecord().then((result) => {
      if (result.ok) {
        setRaw(result.raw || serializeConfigRecord())
        setSavedRaw(result.raw || serializeConfigRecord())
        setHint('已保存，硬刷新页面生效')
        refresh()
      } else {
        replaceConfigRecord(previous)
        setHint('保存失败：' + result.error)
      }
    }).finally(() => setSaving(false))
  }

  /** 取消未保存的文本修改：把编辑器还原到上次保存/加载的状态。 */
  const cancel = () => {
    if (!dirty) return
    log('取消未保存的修改')
    setRaw(savedRaw)
    setHint('已取消未保存的修改')
  }

  /** 从记录对象回填结构化设置控件（保存失败回滚后使用）。 */
  const syncStructuredOptionsFromRecord = () => {
    const rec = getConfigRecord()
    if (!rec) return
    const v = rec.background && rec.background.video
    if (v && typeof v.autoplay === 'string') setAutoplay(v.autoplay)
    if (v && typeof v.cacheDays === 'number') setCacheDays(String(v.cacheDays))
    const sm = rec.splash && rec.splash.mode
    if (sm === 'always' || sm === 'once' || sm === 'off') setSplashMode(sm)
    setSplashText(normalizeSplashText(rec.splash && rec.splash.text))
  }

  // 供自动保存回调读取最新的编辑器状态（避免 160ms 窗口内读到旧闭包值）。
  const rawRef = useRef(raw)
  rawRef.current = raw
  const savedRawRef = useRef(savedRaw)
  savedRawRef.current = savedRaw
  const editorOpenRef = useRef(editorOpen)
  editorOpenRef.current = editorOpen

  /**
   * 自动保存：把当前配置记录整体序列化后走 /save。
   * @param previous 本次修改前对记录拍的深拷贝快照（updateConfigRecord 原地修改，必须用拷贝回滚）。
   * 连续修改（160ms 内）合并为一次写入；失败时回滚到首次修改前的记录并回填控件。
   */
  const scheduleAutoSave = (previous: any, okHint: string, onSaved?: () => void) => {
    if (!configReady) { setHint('配置记录尚未加载完成，暂不可保存'); return }
    if (autoSavePrevious.current === null) autoSavePrevious.current = previous
    autoSaveOnSaved.current = onSaved || null
    if (autoSaveTimer.current !== null) window.clearTimeout(autoSaveTimer.current)
    autoSaveTimer.current = window.setTimeout(() => {
      autoSaveTimer.current = null
      const snapshot = autoSavePrevious.current
      autoSavePrevious.current = null
      const afterSave = autoSaveOnSaved.current
      autoSaveOnSaved.current = null
      setHint('正在保存配置…')
      void saveConfigRecord().then((result) => {
        if (result.ok) {
          if (afterSave) afterSave()
          // 落盘后磁盘内容是记录序列化结果；编辑器未手动修改时同步成最新文本，
          // 已手动修改时只更新“已保存”基线，让 dirty 状态继续提示用户。
          const serialized = result.raw || serializeConfigRecord()
          if (!editorOpenRef.current || rawRef.current === savedRawRef.current) {
            setRaw(serialized)
            setSavedRaw(serialized)
          } else {
            setSavedRaw(serialized)
          }
          setHint(okHint)
          showToast(okHint)
        } else {
          if (snapshot !== null) replaceConfigRecord(snapshot)
          syncStructuredOptionsFromRecord()
          setHint('保存失败：' + result.error)
        }
      })
    }, 160)
    setHint('修改将在稍后自动保存…')
  }

  /** 自动播放策略：立即改记录并触发自动保存。 */
  const changeAutoplay = (value: string) => {
    if (value !== 'always' && value !== 'wifi-only' && value !== 'never') return
    const previous = snapshotConfigRecord()
    setAutoplay(value)
    if (!updateConfigRecord(['background', 'video', 'autoplay'], value)) return
    log('自动保存自动播放策略：' + value)
    scheduleAutoSave(previous, '已保存自动播放策略')
  }

  /** 缓存天数：立即改记录并触发自动保存。 */
  const changeCacheDays = (value: string) => {
    const cd = parseInt(value, 10)
    if (!Number.isFinite(cd) || cd < 0) return
    const previous = snapshotConfigRecord()
    setCacheDays(value)
    if (!updateConfigRecord(['background', 'video', 'cacheDays'], cd)) return
    log('自动保存缓存天数：' + cd)
    scheduleAutoSave(previous, '已保存缓存时长')
  }

  /** 开屏动画模式：立即改记录并触发自动保存。 */
  const changeSplashMode = (value: 'always' | 'once' | 'off') => {
    const previous = snapshotConfigRecord()
    setSplashMode(value)
    if (!updateConfigRecord(['splash', 'mode'], value)) return
    log('自动保存开屏动画设置：' + value)
    scheduleAutoSave(
      previous,
      value === 'off' ? '已关闭开屏动画' : value === 'always' ? '已保存：每次打开页面都会播放' : '已保存：下一次打开页面播放一次',
      () => { if (value === 'once') resetSplashSeen() },
    )
  }

  /** 开屏故障文字：立即改记录并触发自动保存；空字符串 = 不显示文字、亮线回正中。 */
  const changeSplashText = (value: string) => {
    const previous = snapshotConfigRecord()
    setSplashText(value)
    const text = normalizeSplashText(value)
    if (!updateConfigRecord(['splash', 'text'], text)) return
    log('自动保存开屏文字：' + JSON.stringify(text))
    scheduleAutoSave(previous, text === '' ? '已清空开屏文字（霓虹线回到正中）' : '已保存开屏文字')
  }

  /** 清理所有缓存动态背景：枚举并删除 Cache Storage 字节 + 清空 localStorage 元数据。 */
  const clearVideoCache = () => {
    if (clearing) return
    log('清理所有缓存动态背景')
    setClearing(true)
    setHint('正在清理缓存动态背景…')
    void clearCachedVideos()
      .then(({ count, totalBytes }) => {
        setHint('已清理 ' + count + ' 个缓存动态背景，共释放 ' + formatBytes(totalBytes))
      })
      .catch(() => setHint('清理缓存失败'))
      .finally(() => setClearing(false))
  }

  /** 把输入的 URL / 裸文件名应用到对应媒体源（video 或 image）。 */
  const applySource = () => {
    const value = sourceValue.trim()
    if (!value) { setHint('请输入 URL 或本地路径'); return }
    // 与宿主原 /set 端点一致的校验规则（端点移除后由客户端把关）：http(s) URL 或裸文件名。
    const isUrl = /^https?:\/\//i.test(value)
    const isBare = !/[\/\\]/.test(value) && value !== '.' && value !== '..'
    if (!isUrl && !isBare) {
      setHint('只接受 http(s) URL 或裸文件名（文件需位于 dsh-theme-synthwave/images 或 video 目录）')
      return
    }
    if (!configReady) { setHint('配置记录尚未加载完成，暂不可保存'); return }
    const previous = snapshotConfigRecord()
    if (sourceKind === 'video') {
      updateConfigRecord(['background', 'video', 'path'], value)
    } else {
      const rec = getConfigRecord()
      const current = rec && rec.background && rec.background.images && Array.isArray(rec.background.images.paths)
        ? rec.background.images.paths.filter((p: any) => typeof p === 'string')
        : []
      const paths = current.indexOf(value) === -1 ? current.concat([value]) : current
      updateConfigRecord(['background', 'images', 'paths'], paths)
    }
    log('应用媒体源：' + sourceKind + ' -> ' + value)
    setHint('正在应用…')
    void saveConfigRecord().then((result) => {
      if (result.ok) { setHint('已更新，硬刷新页面生效'); setSourceValue(''); refresh() }
      else { replaceConfigRecord(previous); setHint('应用失败：' + result.error) }
    })
  }

  /** 移除动态背景记录（清空 video.path），成功后刷新配置与媒体列表。 */
  const removeVideo = () => {
    if (removing) return
    log('移除动态背景记录')
    setRemoving(true)
    setHint('正在移除动态背景…')
    jsonPost('/synthwave-theme-config/remove', { kind: 'video', value: '' })
      .then((result) => {
        if (result && result.ok) { setHint('已移除动态背景，硬刷新页面生效'); showToast('已移除动态背景并写入配置'); refresh() }
        else { setHint('移除失败：' + String((result && result.error) || '未知错误')); showToast('移除失败', false) }
      })
      .catch(() => { setHint('移除失败'); showToast('移除失败', false) })
      .finally(() => setRemoving(false))
  }

  /** 移除指定图片记录，成功后刷新配置与媒体列表。 */
  const removeImage = (value: string) => {
    if (removing) return
    log('移除图片：' + value)
    setRemoving(true)
    setHint('正在移除图片…')
    jsonPost('/synthwave-theme-config/remove', { kind: 'image', value })
      .then((result) => {
        if (result && result.ok) { setHint('已移除图片，硬刷新页面生效'); showToast('已移除图片并写入配置'); refresh() }
        else { setHint('移除失败：' + String((result && result.error) || '未知错误')); showToast('移除失败：' + String((result && result.error) || '未知错误'), false) }
      })
      .catch(() => { setHint('移除失败'); showToast('移除失败', false) })
      .finally(() => setRemoving(false))
  }

  /** 轻量 toast：直接替换上一条未消失的提示，到期自动隐藏。 */
  const showToast = (msg: string, ok = true) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    setToast({ msg, ok })
    toastTimer.current = window.setTimeout(() => { setToast(null); toastTimer.current = null }, 2800)
  }

  // 卸载时清掉未触发的 toast 与自动保存定时器（避免 setState 到已卸载组件）。
  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    // 离开页面/卸载时把尚未触发的自动保存立刻落盘，避免最后一次修改丢失。
    if (autoSaveTimer.current !== null) {
      window.clearTimeout(autoSaveTimer.current)
      autoSaveTimer.current = null
      void saveConfigRecord()
    }
  }, [])

  /** 缩略图地址：host 端按 ref 惰性生成（同 ref 幂等，命中缓存即零流量）。 */
  const thumbUrl = (p: string) => '/synthwave-theme-thumb/image/' + encodeURIComponent(p)

  /** 展示名：裸文件名/URL 都取最后一段（URL 去掉 query）。 */
  const displayName = (p: string) => {
    const last = p.split(/[\\/]/).filter(Boolean).pop() || p
    return last.split('?')[0]
  }

  /** 不请求缩略图、直接画占位图的三种情况：远程 URL、avif（host 无解码器）、已知生成失败。 */
  const needsPlaceholder = (p: string) =>
    /^https?:\/\//i.test(p) || /\.avif(\?|$)/i.test(p) || thumbFailed[p] === true

  /** 拖拽排序落点：乐观更新本地顺序 → 自动保存到 host，失败回滚并提示。 */
  const reorderImages = (src: string, target: string) => {
    const from = imagePaths.indexOf(src)
    const to = imagePaths.indexOf(target)
    if (from < 0 || to < 0 || from === to) return
    const next = imagePaths.slice()
    next.splice(from, 1)
    next.splice(to, 0, src)
    const prev = imagePaths
    setImagePaths(next)
    log('重排图片：' + src + ' → 第 ' + (to + 1) + ' 位')
    jsonPost('/synthwave-theme-config/reorder', { images: next })
      .then((result) => {
        // 成功不 refresh()：本地顺序已是服务端顺序，而 refresh 会把 JSONC 编辑器
        // 里未保存的文本一并覆盖（既有 upload/delete 的行为，排序不该再添一个触发源）。
        if (result && result.ok) {
          // 记录对象同步新顺序（不 refresh，避免覆盖编辑器里未保存的文本）。
          if (!updateConfigRecord(['background', 'images', 'paths'], next)) refresh()
          showToast('顺序已保存')
        } else { setImagePaths(prev); showToast('顺序保存失败：' + String((result && result.error) || '未知错误'), false) }
      })
      .catch(() => { setImagePaths(prev); showToast('顺序保存失败', false) })
  }

  /** 一张图片缩略图卡：缩略图/占位图 + 顶部透明名称条 + 右上角移除 + 拖拽排序。 */
  const renderThumbCard = (p: string) => {
    const cls = [
      css.thumbCard,
      dragRef === p ? css.thumbCardDragging : '',
      dragRef !== null && dragRef !== p && overRef === p ? css.thumbCardOver : '',
    ].filter(Boolean).join(' ')
    return createElement('div', {
      key: p,
      className: cls,
      draggable: true,
      onDragStart: (e: any) => {
        e.dataTransfer.effectAllowed = 'move'
        try { e.dataTransfer.setData('text/plain', p) } catch { /* 部分浏览器不支持 */ }
        setDragRef(p)
      },
      onDragEnd: () => { setDragRef(null); setOverRef(null) },
      onDragOver: (e: any) => {
        if (dragRef === null || dragRef === p) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (overRef !== p) setOverRef(p)
      },
      onDragLeave: () => { if (overRef === p) setOverRef(null) },
      onDrop: (e: any) => {
        e.preventDefault()
        let src = dragRef
        try { src = src || e.dataTransfer.getData('text/plain') } catch { /* ignore */ }
        setDragRef(null)
        setOverRef(null)
        if (src && src !== p) reorderImages(src, p)
      },
    },
      createElement('div', { className: css.thumbBox },
        needsPlaceholder(p)
          ? createElement('div', { className: css.thumbPlaceholder, title: '无缩略图（远程地址 / 不支持的格式 / 生成失败）' })
          : createElement('img', {
              className: css.thumbImg,
              src: thumbUrl(p),
              alt: displayName(p),
              loading: 'lazy',
              draggable: false,
              onError: () => setThumbFailed((m) => (m[p] ? m : { ...m, [p]: true })),
            }),
      ),
      createElement('div', { className: css.thumbName, title: p }, displayName(p)),
      createElement('button', {
        className: css.thumbRemove,
        title: '移除该图片',
        draggable: false,
        disabled: removing,
        onClick: (e: any) => { e.stopPropagation(); removeImage(p) },
      }, '✕'),
    )
  }

  /** 通过 XHR 上传媒体文件（带进度），成功后刷新配置与媒体列表。 */
  const upload = (kind: Kind, file: File) => {
    if (uploading) return
    log('上传媒体：' + kind + ' -> ' + file.name)
    setUploading(true)
    setProgress(0)
    setHint('')
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/synthwave-theme-upload?kind=' + kind + '&name=' + encodeURIComponent(file.name))
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100)) }
    xhr.onload = () => {
      setUploading(false)
      let result: any = null
      try { result = JSON.parse(xhr.responseText) } catch { /* 响应不是合法 JSON，忽略 */ }
      if (result && result.ok) {
        setHint('已上传：' + (result.path || '') + '，硬刷新页面生效')
        showToast('已上传 ' + file.name + '，已写入配置')
        refresh()
      } else {
        const msg = String((result && result.error) || '未知错误')
        setHint('上传失败：' + msg)
        showToast('上传失败：' + msg, false)
      }
    }
    xhr.onerror = () => { setUploading(false); setHint('上传失败'); showToast('上传失败', false) }
    xhr.send(file)
  }

  /** 文件选择框 change 回调：取首个文件并触发上传，随后清空选择以便重复选择同一文件。 */
  const onFileChange = (kind: Kind) => (e: any) => {
    const file = e && e.target && e.target.files && e.target.files[0]
    if (file) upload(kind, file)
    if (e && e.target) e.target.value = ''
  }

  return createElement('div', {
    className: css.card,
  },
    createElement('div', { className: css.body },
          createElement('div', { className: css.path }, path || '未找到配置文件'),
          createElement('div', { className: css.actions },
            createElement('button', { className: css.button, onClick: openConfig }, '打开配置文件'),
            createElement('button', { className: css.button, onClick: openExample }, '打开示例配置'),
            createElement('button', { className: css.button, onClick: copy }, '复制路径'),
          ),
          parseError
            ? createElement('div', { className: css.warning },
                '⚠ 配置文件解析失败：当前已临时套用默认配置（未修改原文件）。建议删除该配置文件让插件自动重建默认配置，或参考 config.dsh-theme-synthwave.example.jsonc 修复。')
            : null,
          configReady
            ? null
            : createElement('div', { className: css.warning }, '⏳ 配置记录尚未加载完成：保存已锁定，等待宿主配置返回…'),
          createElement('div', { className: css.sectionTitle }, '当前背景媒体'),
          videoPath === '' && imagePaths.length === 0
            ? createElement('div', { className: css.mediaEmpty }, '未设置背景媒体')
            : createElement('div', { className: css.mediaList },
                videoPath === ''
                  ? null
                  : createElement('div', { className: css.mediaRow, key: 'video' },
                      createElement('span', { className: css.mediaKind }, '动态背景'),
                      createElement('span', { className: css.mediaName }, videoPath),
                      createElement('button', { className: css.buttonDanger, onClick: removeVideo, disabled: removing }, '移除'),
                    ),
                imagePaths.length === 0
                  ? null
                  : createElement('div', { className: css.thumbGrid, 'aria-label': '背景图片（可拖动排序）' },
                      ...imagePaths.map((p) => renderThumbCard(p)),
                    ),
              ),
          createElement('div', { className: css.sectionTitle }, '选择背景媒体'),
          createElement('div', { className: css.actions },
            createElement('button', { className: css.button, onClick: () => imageInput.current && imageInput.current.click(), disabled: uploading }, '选择图片'),
            createElement('button', { className: css.button, onClick: () => videoInput.current && videoInput.current.click(), disabled: uploading }, '选择动态背景'),
          ),
          createElement('input', { ref: imageInput, type: 'file', accept: 'image/*', style: { display: 'none' }, onChange: onFileChange('image') }),
          createElement('input', { ref: videoInput, type: 'file', accept: 'video/*', style: { display: 'none' }, onChange: onFileChange('video') }),
          uploading
            ? createElement('div', { className: css.progressRow },
                createElement('div', { className: css.progressBar },
                  createElement('div', { className: css.progressFill, style: { width: progress + '%' } }),
                ),
                createElement('span', { className: css.progressText }, progress + '%'),
              )
            : null,
          createElement('div', { className: css.sourceRow },
            createElement('select', { className: css.select, value: sourceKind, onChange: (e: any) => setSourceKind(e.target.value) },
              createElement('option', { value: 'video' }, '动态背景'),
              createElement('option', { value: 'image' }, '图片'),
            ),
            createElement('input', { className: css.input, value: sourceValue, placeholder: 'http(s) URL 或裸文件名', onChange: (e: any) => setSourceValue(e.target.value) }),
            createElement('button', { className: css.button, onClick: applySource, disabled: !configReady }, '应用'),
          ),
          createElement('div', { className: css.sectionTitle }, '动态背景选项'),
          createElement('div', { className: css.sourceRow },
            createElement('span', { className: css.optionLabel }, '自动播放'),
            createElement('select', { className: css.select, value: autoplay, disabled: !configReady, onChange: (e: any) => changeAutoplay(e.target.value) },
              createElement('option', { value: 'never' }, '从不（默认）'),
              createElement('option', { value: 'wifi-only' }, '仅 WiFi'),
              createElement('option', { value: 'always' }, '始终'),
            ),
          ),
          createElement('div', { className: css.sourceRow },
            createElement('span', { className: css.optionLabel }, '缓存时长'),
            createElement('select', { className: css.select, value: cacheDays, disabled: !configReady, onChange: (e: any) => changeCacheDays(e.target.value) },
              createElement('option', { value: '0' }, '不缓存'),
              createElement('option', { value: '1' }, '1 天'),
              createElement('option', { value: '3' }, '3 天'),
              createElement('option', { value: '7' }, '7 天'),
              createElement('option', { value: '15' }, '15 天'),
              createElement('option', { value: '30' }, '30 天'),
            ),
          ),
          createElement('div', { className: css.actions },
            createElement('button', { className: css.button, onClick: clearVideoCache, disabled: clearing }, clearing ? '清理中…' : '清理所有缓存动态背景'),
          ),
          createElement('div', { className: css.sectionTitle }, '开屏动画'),
          createElement('div', { className: css.sourceRow },
            createElement('span', { className: css.optionLabel }, '播放'),
            createElement('select', { className: css.select, value: splashMode, disabled: !configReady, onChange: (e: any) => changeSplashMode(e.target.value as 'always' | 'once' | 'off') },
              createElement('option', { value: 'always' }, '每次'),
              createElement('option', { value: 'once' }, '仅一次（默认）'),
              createElement('option', { value: 'off' }, '关闭'),
            ),
          ),
          createElement('div', { className: css.sourceRow },
            createElement('span', { className: css.optionLabel }, '文字'),
            createElement('input', {
              className: css.input,
              value: splashText,
              placeholder: '开屏故障文字（留空则不显示，霓虹线回到正中）',
              maxLength: SPLASH_TEXT_MAX,
              spellCheck: false,
              disabled: !configReady,
              onChange: (e: any) => changeSplashText(e.target.value),
            }),
            createElement('button', { className: css.button, onClick: () => previewSplash(normalizeSplashText(splashText)) }, '预览开屏'),
            createElement('button', { className: css.button, onClick: resetSplashSeen }, '下次展示开屏'),
          ),
          createElement('button', {
            type: 'button',
            className: css.drawerHeader + (editorOpen ? ' ' + css.drawerHeaderOpen : ''),
            onClick: () => setEditorOpen((open) => !open),
            'aria-expanded': editorOpen,
            'aria-controls': 'dsh-synthwave-config-editor',
          },
            createElement('span', { className: css.drawerChevron, 'aria-hidden': 'true' }, '▸'),
            createElement('span', { className: css.sectionTitle }, '配置文件（JSONC）'),
            dirty ? createElement('span', { className: css.dirty }, '● 未保存') : null,
          ),
          editorOpen
            ? createElement('div', { className: css.drawerBody },
                createElement('textarea', { id: 'dsh-synthwave-config-editor', className: css.textarea, value: raw, spellCheck: false, onChange: (e: any) => setRaw(e.target.value) }),
                createElement('div', { className: css.actions },
                  createElement('button', { className: css.button, onClick: save, disabled: !dirty || saving || !configReady }, saving ? '保存中…' : '保存'),
                  createElement('button', { className: css.button, onClick: cancel, disabled: !dirty || saving }, '取消'),
                ),
              )
            : null,
          hint === '' ? null : createElement('div', { className: css.hint }, hint),
          toast === null
            ? null
            : createElement('div', { className: toast.ok ? css.toast : css.toastError, role: 'status' }, toast.msg),
    ),
  )
}


/**
 * plugins.bundle.config 槽位条目：按宿主请求的视图分发。`summary` 给一行简介
 * （管理页把它放在标题下），`page` 给完整表单；缺省视图按 page 处理，避免
 * 宿主不传 view 时整块配置消失。
 */
export function BundleConfigEntry({ view }: BundleConfigEntryProps) {
  if (view === 'summary') {
    return createElement('span', null, '霓虹发光、半透明面板、背景媒体与字号缩放配置')
  }
  return createElement(ConfigForm)
}

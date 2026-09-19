// 合成波主题的配置表单：提供选择/上传背景媒体、移除媒体记录、编辑配置文件
// （含保存/取消）等交互，经侧边栏「插件」管理页呈现。
// DSH 0.1.6 起 ui-plugin-manager 在主列渲染「插件」管理页，并声明
// plugins.bundle.config keyed 槽位承载各 bundle 自带的配置表单（按包名派发，
// 见 ui-plugin-manager/src/client/slot-contract.ts）；本插件的配置表单即注册于该
// 槽位（页面的标题、图标与面包屑由宿主页自己绘制，这里只出表单本身）。

import { createElement, useEffect, useRef, useState } from 'react'
import css from './ConfigForm.module.css'
import { clearCachedVideos, formatBytes } from './videoCache.ts'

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

  // 当前媒体记录（原始引用），用于展示与移除。
  const [videoPath, setVideoPath] = useState('')
  const [imagePaths, setImagePaths] = useState<string[]>([])
  const [removing, setRemoving] = useState(false)

  // 上传进度。
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)

  // 动态背景选项：自动播放策略 + 浏览器缓存天数 + 清理缓存状态。
  const [autoplay, setAutoplay] = useState('never')
  const [cacheDays, setCacheDays] = useState('30')
  const [savingOptions, setSavingOptions] = useState(false)
  const [clearing, setClearing] = useState(false)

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

  /** 保存编辑器里的配置原文到宿主端。 */
  const save = () => {
    if (saving || !dirty) return
    log('保存配置')
    setSaving(true)
    setHint('正在保存…')
    jsonPost('/synthwave-theme-config/save', { raw })
      .then((result) => {
        if (result && result.ok) { setSavedRaw(raw); setHint('已保存，硬刷新页面生效'); refresh() }
        else setHint('保存失败：' + String((result && result.error) || '未知错误'))
      })
      .catch(() => setHint('保存失败'))
      .finally(() => setSaving(false))
  }

  /** 取消未保存的文本修改：把编辑器还原到上次保存/加载的状态。 */
  const cancel = () => {
    if (!dirty) return
    log('取消未保存的修改')
    setRaw(savedRaw)
    setHint('已取消未保存的修改')
  }

  /** 保存动态背景选项（自动播放策略 / 缓存天数）到宿主端配置。 */
  const saveVideoOptions = () => {
    if (savingOptions) return
    log('保存动态背景选项：autoplay=' + autoplay + ', cacheDays=' + cacheDays)
    setSavingOptions(true)
    setHint('正在保存动态背景选项…')
    const payload: any = {}
    if (autoplay === 'always' || autoplay === 'wifi-only' || autoplay === 'never') payload.autoplay = autoplay
    const cd = parseInt(cacheDays, 10)
    if (Number.isFinite(cd) && cd >= 0) payload.cacheDays = cd
    jsonPost('/synthwave-theme-config/video-options', payload)
      .then((result) => {
        if (result && result.ok) { setHint('已保存动态背景选项'); refresh() }
        else setHint('保存失败：' + String((result && result.error) || '未知错误'))
      })
      .catch(() => setHint('保存失败'))
      .finally(() => setSavingOptions(false))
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
    log('应用媒体源：' + sourceKind + ' -> ' + value)
    setHint('正在应用…')
    jsonPost('/synthwave-theme-config/set', { kind: sourceKind, value })
      .then((result) => {
        if (result && result.ok) { setHint('已更新，硬刷新页面生效'); setSourceValue(''); refresh() }
        else setHint('应用失败：' + String((result && result.error) || '未知错误'))
      })
      .catch(() => setHint('应用失败'))
  }

  /** 移除动态背景记录（清空 video.path），成功后刷新配置与媒体列表。 */
  const removeVideo = () => {
    if (removing) return
    log('移除动态背景记录')
    setRemoving(true)
    setHint('正在移除动态背景…')
    jsonPost('/synthwave-theme-config/remove', { kind: 'video', value: '' })
      .then((result) => {
        if (result && result.ok) { setHint('已移除动态背景，硬刷新页面生效'); refresh() }
        else setHint('移除失败：' + String((result && result.error) || '未知错误'))
      })
      .catch(() => setHint('移除失败'))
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
        if (result && result.ok) { setHint('已移除图片，硬刷新页面生效'); refresh() }
        else setHint('移除失败：' + String((result && result.error) || '未知错误'))
      })
      .catch(() => setHint('移除失败'))
      .finally(() => setRemoving(false))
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
      if (result && result.ok) { setHint('已上传：' + (result.path || '') + '，硬刷新页面生效'); refresh() }
      else setHint('上传失败：' + String((result && result.error) || '未知错误'))
    }
    xhr.onerror = () => { setUploading(false); setHint('上传失败') }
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
                ...imagePaths.map((p, i) =>
                  createElement('div', { className: css.mediaRow, key: 'img-' + i },
                    createElement('span', { className: css.mediaKind }, '图片'),
                    createElement('span', { className: css.mediaName }, p),
                    createElement('button', { className: css.buttonDanger, onClick: () => removeImage(p), disabled: removing }, '移除'),
                  ),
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
            createElement('button', { className: css.button, onClick: applySource }, '应用'),
          ),
          createElement('div', { className: css.sectionTitle }, '动态背景选项'),
          createElement('div', { className: css.sourceRow },
            createElement('span', { className: css.optionLabel }, '自动播放'),
            createElement('select', { className: css.select, value: autoplay, onChange: (e: any) => setAutoplay(e.target.value) },
              createElement('option', { value: 'never' }, '从不（默认）'),
              createElement('option', { value: 'wifi-only' }, '仅 WiFi'),
              createElement('option', { value: 'always' }, '始终'),
            ),
          ),
          createElement('div', { className: css.sourceRow },
            createElement('span', { className: css.optionLabel }, '缓存时长'),
            createElement('select', { className: css.select, value: cacheDays, onChange: (e: any) => setCacheDays(e.target.value) },
              createElement('option', { value: '0' }, '不缓存'),
              createElement('option', { value: '1' }, '1 天'),
              createElement('option', { value: '3' }, '3 天'),
              createElement('option', { value: '7' }, '7 天'),
              createElement('option', { value: '15' }, '15 天'),
              createElement('option', { value: '30' }, '30 天'),
            ),
          ),
          createElement('div', { className: css.actions },
            createElement('button', { className: css.button, onClick: saveVideoOptions, disabled: savingOptions }, savingOptions ? '保存中…' : '保存选项'),
            createElement('button', { className: css.button, onClick: clearVideoCache, disabled: clearing }, clearing ? '清理中…' : '清理所有缓存动态背景'),
          ),
          createElement('div', { className: css.editorHeader },
            createElement('span', { className: css.sectionTitle }, '配置文件（JSONC）'),
            dirty ? createElement('span', { className: css.dirty }, '● 未保存') : null,
          ),
          createElement('textarea', { className: css.textarea, value: raw, spellCheck: false, onChange: (e: any) => setRaw(e.target.value) }),
          createElement('div', { className: css.actions },
            createElement('button', { className: css.button, onClick: save, disabled: !dirty || saving }, saving ? '保存中…' : '保存'),
            createElement('button', { className: css.button, onClick: cancel, disabled: !dirty || saving }, '取消'),
          ),
          hint === '' ? null : createElement('div', { className: css.hint }, hint),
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

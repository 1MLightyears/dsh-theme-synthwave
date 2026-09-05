// 资源包落装层：把解压出的媒体文件复制进 profile 媒体目录，并复用 jsonc.ts 的
// applyConfigEdit / extractSources 回写 background.video.path 与 background.images.paths。
// profileDir 的唯一来源是 root context 的 baseUrl（host/system.ts），因此本模块只能在
// 宿主运行时执行；postinstall 阶段没有 profileDir，只做 pack.ts 的下载缓存。
//
// 关键约束（来自 host/config.ts 顶部注释与 media.ts 的 bareNameOf）：
//  - 配置里的媒体引用必须是“裸文件名”，解析到 <profile>/dsh-theme-synthwave/{video,images}/，
//    不支持本地绝对路径——所以资源包文件必须物理复制进媒体目录。
//  - background.video.path 是单字符串，只引用一个视频；多视频时只取排序后的第一个落盘，
//    其余保留在缓存 zip 中（未被引用的文件不会被媒体服务，复制纯属浪费）。
//  - background.images.paths 是字符串数组，包内全部图片逐个追加。
//  - 只填空字段：用户已手动配置（引用非空）时绝不覆盖，除非显式 overwrite。

import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { CONFIG_FILENAME, DEFAULT_CONFIG_JSONC } from './config.ts'
import { basename, reconcileMedia, sanitizeName, uniqueFilePath, validExtFor } from './media.ts'
import { applyConfigEdit, extractSources } from './jsonc.ts'
import { extractPack, fetchPack } from './pack.ts'

/** 资源包落装标记：落装成功后写入 <profile>/dsh-theme-synthwave/.pack.json。
 *  幂等语义：标记存在即跳过（即使媒体文件事后被手动删除也不自动重装）；
 *  强制重新落装 = 删除标记后重启宿主。 */
const PACK_MARKER = '.pack.json'

/** 资源包在 profile 内的落装根目录（与 index.ts 的 MEDIA_ROOT 同构）。 */
const MEDIA_ROOT_NAME = 'dsh-theme-synthwave'

export interface ApplyPackOptions {
  profileDir: string
  /** 缺省 = join(profileDir, CONFIG_FILENAME)；宿主运行时直接传入已解析的 configPath。 */
  configPath?: string | null
  /** 默认 false：只填空字段，不覆盖用户手动配置。 */
  overwrite?: boolean
  log?: (s: string) => void
}

/** 与 index.ts 的 ensureConfigFile 同语义：不存在则按默认模板独占创建（wx），绝不覆盖。 */
async function ensureConfigFile(configPath: string): Promise<void> {
  await mkdir(dirname(configPath), { recursive: true })
  try {
    await writeFile(configPath, DEFAULT_CONFIG_JSONC, { flag: 'wx' })
  } catch (e: any) {
    if ((e as NodeJS.ErrnoException)?.code !== 'EEXIST') throw e
  }
}

/** 递归收集解压目录中的媒体文件；扩展名白名单复用 media.ts 的 validExtFor（单一来源）。 */
async function collectMedia(dir: string): Promise<{ videos: string[]; images: string[] }> {
  const videos: string[] = []
  const images: string[] = []
  async function walk(d: string): Promise<void> {
    for (const entry of await readdir(d, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const full = join(d, entry.name)
      if (entry.isDirectory()) { await walk(full); continue }
      if (validExtFor('video', entry.name)) videos.push(full)
      else if (validExtFor('image', entry.name)) images.push(full)
    }
  }
  await walk(dir)
  return { videos: videos.sort(), images: images.sort() }
}

/** 把解压出的资源包落装进一个 profile：复制文件 → 回写配置 → 写标记。幂等（有标记即跳过）。 */
export async function applyPack(extractedDir: string, opts: ApplyPackOptions): Promise<{ video: string; images: number }> {
  const configPath = opts.configPath ?? join(opts.profileDir, CONFIG_FILENAME)
  const markerPath = join(opts.profileDir, MEDIA_ROOT_NAME, PACK_MARKER)
  if (!opts.overwrite && existsSync(markerPath)) {
    opts.log?.('资源包已落装（存在 .pack.json 标记），跳过')
    return { video: '', images: 0 }
  }

  const { videos, images } = await collectMedia(extractedDir)
  if (videos.length === 0 && images.length === 0) throw new Error('资源包为空或不含受支持的媒体类型')

  await ensureConfigFile(configPath)
  let raw = await readFile(configPath, 'utf8')
  const before = raw
  // 容错读回当前引用（即使配置整体解析失败也尽量读出），实现“只填空字段”。
  const sources = extractSources(raw)
  let appliedVideo = ''
  let appliedImages = 0

  // 视频：schema 为单字符串。多视频时只引用排序后的第一个，其余不落盘。
  if (videos.length > 0 && (opts.overwrite || sources.video === '')) {
    const dir = join(opts.profileDir, MEDIA_ROOT_NAME, 'video')
    await mkdir(dir, { recursive: true })
    const dest = uniqueFilePath(dir, sanitizeName(basename(videos[0])))
    await cp(videos[0], dest)
    raw = applyConfigEdit(raw, 'video', basename(dest))
    appliedVideo = basename(dest)
    if (videos.length > 1) {
      opts.log?.(`资源包含 ${videos.length} 个视频；background.video.path 仅支持单个，已引用 ${appliedVideo}，其余保留在缓存 zip 中`)
    }
  }

  // 图片：逐个落盘并追加引用（applyConfigEdit 的原地追加不去重，先按同名引用去重）。
  for (const img of images) {
    if (!opts.overwrite && sources.images.includes(sanitizeName(basename(img)))) continue
    const dir = join(opts.profileDir, MEDIA_ROOT_NAME, 'images')
    await mkdir(dir, { recursive: true })
    const dest = uniqueFilePath(dir, sanitizeName(basename(img)))
    await cp(img, dest)
    raw = applyConfigEdit(raw, 'image', basename(dest))
    appliedImages++
  }

  if (raw !== before) {
    await writeFile(configPath, raw, 'utf8')
    // 与上传/设置接口一致：配置变更后按“引用即存活”清理。本流程默认只增引用，通常
    // 无文件被清；overwrite 替换 video.path 时旧引用文件在此回收。
    await reconcileMedia(opts.profileDir, before, raw)
  }
  await writeFile(markerPath, JSON.stringify({
    appliedAt: new Date().toISOString(),
    video: appliedVideo,
    imagesApplied: appliedImages,
  }, null, 2) + '\n')
  return { video: appliedVideo, images: appliedImages }
}

export interface BootstrapPackOptions extends ApplyPackOptions {
  /** true：无视标记与缓存，重新下载并重新落装。 */
  force?: boolean
  onProgress?: (received: number, total: number) => void
}

/** 宿主激活期入口：无标记 → 取缓存 zip（无则按路由下载）→ 解压 → 落装 → 清理临时目录。
 *  抛错由调用方降级处理（记录含手动指引的日志，插件继续用无配置默认 fallback）。 */
export async function bootstrapPack(opts: BootstrapPackOptions): Promise<{ video: string; images: number }> {
  const markerPath = join(opts.profileDir, MEDIA_ROOT_NAME, PACK_MARKER)
  if (!opts.force && existsSync(markerPath)) {
    opts.log?.('资源包已落装（存在 .pack.json 标记），跳过')
    return { video: '', images: 0 }
  }
  const zip = await fetchPack({ force: opts.force, onProgress: opts.onProgress })
  const dir = await extractPack(zip)
  try {
    return await applyPack(dir, opts)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

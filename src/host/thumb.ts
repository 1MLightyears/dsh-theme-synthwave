// 图片缩略图：host 端「惰性生成」——只有路由需要发送缩略图、而磁盘上还没有时才处理；
// 产物写入 <profile>/dsh-theme-synthwave/thumbs/<sha1(ref)>[.webp|.jpg]，与引用一一对应，
// 因此不需要索引文件：reconcileMedia 删引用时按 sha1 前缀删同名文件即可（见 media.ts）。
//
// 能力边界（按既定设计，全部为实测结论）：
//  - png/jpg/jpeg/gif/bmp/tiff → jimp-compact（纯 JS，1.3MB，零原生依赖）解码 + 缩放；
//  - webp → webp-wasm（libwebp 的 wasm 构建，552KB）解码；产物统一优先编码为 webp，
//    webp 编码不可用时退回 jimp 的 JPEG（两者都远小于原图）；
//  - svg → 矢量图无需栅格化，路由层直接透传原文件（见 index.ts 的 thumb 路由）；
//  - avif → 没有轻量解码器，明确不支持：路由直接 404，前端画占位图；
//  - 不依赖系统 ffmpeg、不下载任何二进制、绝不在浏览器里拉取原图。
//
// 失败语义：生成失败（格式不认/解码报错/超限）返回 null，并做 5 分钟负缓存，
// 避免坏文件每次请求都重跑一遍解码。

import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import Jimp from 'jimp-compact'
import webpDecoderFactory from 'webp-wasm/webp_node_dec.js'
import webpEncoderFactory from 'webp-wasm/webp_node_enc.js'

/** 缩略图最长边（像素）。 */
const THUMB_WIDTH = 320
/** webp 编码质量（实测 320px 风景图 ≈2-3KB）。 */
const WEBP_QUALITY = 72
/** webp 编码失败时的 JPEG 回退质量。 */
const JPEG_QUALITY = 80
/** 源文件字节上限：超过则放弃生成（缩略图场景不需要更大的输入，避免解码爆内存）。 */
const MAX_SOURCE_BYTES = 32 * 1024 * 1024
/** 同一 key 生成失败后的负缓存时长。 */
const FAIL_TTL_MS = 5 * 60 * 1000
/** 缩略图缓存子目录名（位于 MEDIA_ROOT 下）。 */
export const THUMB_DIR_NAME = 'thumbs'

/** 可由 host 端处理的位图格式（jimp-compact 覆盖 png/jpg/gif/bmp/tiff，webp 走 webp-wasm）。 */
const PROCESSABLE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'tif', 'webp'])

export type ThumbKind = 'process' | 'passthrough' | 'unsupported'

/** 按扩展名分类缩略图处理策略：process=host 生成，passthrough=矢量原文件透传，unsupported=占位图。 */
export function classifyImageExt(ext: string): ThumbKind {
  const e = String(ext).toLowerCase()
  if (e === 'svg') return 'passthrough'
  return PROCESSABLE_EXTS.has(e) ? 'process' : 'unsupported'
}

/** 引用 → 缩略图文件名主键（sha1 十六进制）。前后端只需同规则即可，无需索引。 */
export function thumbKeyOf(ref: string): string {
  return createHash('sha1').update(String(ref)).digest('hex')
}

// webp-wasm 的 emscripten 产物需要全局 ImageData 构造器（Node 没有，浏览器有）。
class NodeImageData {
  data: Uint8ClampedArray
  width: number
  height: number
  constructor(data: Uint8ClampedArray, width: number, height: number) {
    this.data = data
    this.width = width
    this.height = height
  }
}
const g = globalThis as any
if (typeof g.ImageData !== 'function') g.ImageData = NodeImageData

// wasm 位置：构建期 scripts/copy-wasm.mjs 会把两份 .wasm 拷进 lib/（lib 必须自包含，
// 运行环境不保证有插件的 node_modules）；找不到时回退到源码树里的包目录。
const HERE = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = dirname(HERE)

async function wasmBytes(name: string): Promise<Buffer> {
  for (const p of [join(HERE, name), join(PKG_ROOT, 'node_modules', 'webp-wasm', name)]) {
    try { return await readFile(p) } catch { /* 试下一个候选 */ }
  }
  throw new Error('webp wasm 未找到：' + name)
}

/** 解码器模块实例（懒加载，进程内只编译一次）。 */
let decoderMod: Promise<any> | null = null
/** 编码器模块实例（懒加载，进程内只编译一次）。 */
let encoderMod: Promise<any> | null = null

function getDecoder(): Promise<any> {
  decoderMod ??= wasmBytes('webp_node_dec.wasm').then((b) => (webpDecoderFactory as any)({ wasmBinary: new Uint8Array(b) }))
  return decoderMod
}

function getEncoder(): Promise<any> {
  encoderMod ??= wasmBytes('webp_node_enc.wasm').then((b) => (webpEncoderFactory as any)({ wasmBinary: new Uint8Array(b) }))
  return encoderMod
}

/** 精确切出 Buffer 背后的字节（Node Buffer 复用内存池，直接交 .buffer 会带上别人的数据）。 */
function exactBuffer(bytes: Buffer): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

/** 用 webp-wasm 解码 webp → RGBA 位图。 */
async function decodeWebp(bytes: Buffer): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const mod = await getDecoder()
  const img = mod.decode(exactBuffer(bytes))
  if (!img || !img.data || !img.width || !img.height) throw new Error('webp 解码失败')
  return { data: img.data, width: img.width, height: img.height }
}

// embind 把 WebPEncodingOptions 声明成了「所有字段必填」的 struct（缺 lossless 会直接
// BindingError: Missing field），因此必须全量传入。数值抄自 webp-wasm 上游 index.js 的
// DEFAULT_ENCODE_OPTS（仅改 quality）：与上游对齐，避免隐式默认漂移。
const WEBP_ENCODE_OPTS = {
  quality: WEBP_QUALITY,
  target_size: 0,
  target_PSNR: 0,
  method: 4,
  sns_strength: 50,
  filter_strength: 60,
  filter_sharpness: 0,
  filter_type: 1,
  partitions: 0,
  segments: 4,
  pass: 1,
  show_compressed: 0,
  preprocessing: 0,
  autofilter: 0,
  partition_limit: 0,
  alpha_compression: 1,
  alpha_filtering: 1,
  alpha_quality: 100,
  lossless: 0,
  exact: 0,
  emulate_jpeg_size: 0,
  thread_level: 0,
  low_memory: 0,
  near_lossless: 100,
  use_delta_palette: 0,
  use_sharp_yuv: 0,
  image_hint: 0,
}

/** 把 RGBA 位图编码为 webp 字节。 */
async function encodeWebp(bitmap: { data: Uint8Array | Buffer | Uint8ClampedArray; width: number; height: number }): Promise<Buffer> {
  const mod = await getEncoder()
  const src = bitmap.data
  const data = src instanceof Uint8ClampedArray
    ? src
    : new Uint8ClampedArray(src.buffer, src.byteOffset, src.byteLength)
  // embind 签名是 4 个位置参数 (data, width, height, opts)（与上游 index.js 一致）。
  const out = mod.encode(data, bitmap.width, bitmap.height, WEBP_ENCODE_OPTS)
  if (ArrayBuffer.isView(out)) return Buffer.from(out.buffer, out.byteOffset, out.byteLength)
  return Buffer.from(out as ArrayBuffer)
}

export interface GeneratedThumb {
  bytes: Buffer
  mime: string
  ext: string
}

/**
 * 生成一张缩略图：解码（webp 走 wasm，其余走 jimp）→ 缩到 320px 宽 → 优先编码 webp，
 * 失败退回 JPEG。返回 null 表示"host 处理不了"（调用方按占位图处理并做负缓存）。
 */
export async function generateThumbnail(source: Buffer, ext: string): Promise<GeneratedThumb | null> {
  if (classifyImageExt(ext) !== 'process') return null
  if (source.length > MAX_SOURCE_BYTES) return null
  try {
    let img: any
    if (String(ext).toLowerCase() === 'webp') {
      const bm = await decodeWebp(source)
      img = new (Jimp as any)({ data: Buffer.from(bm.data), width: bm.width, height: bm.height })
    } else {
      img = await (Jimp as any).read(source)
    }
    if (img.bitmap.width > THUMB_WIDTH) img.resize(THUMB_WIDTH, (Jimp as any).AUTO)
    try {
      const webp = await encodeWebp(img.bitmap)
      if (webp.length > 0) return { bytes: webp, mime: 'image/webp', ext: 'webp' }
      throw new Error('空的 webp 产物')
    } catch {
      // webp 编码不可用（wasm 缺失等）→ JPEG 回退：jimp 从位图编码 JPEG 不依赖 wasm。
      if (typeof img.quality === 'function') img.quality(JPEG_QUALITY)
      const jpeg = await img.getBufferAsync((Jimp as any).MIME_JPEG)
      return { bytes: Buffer.from(jpeg), mime: 'image/jpeg', ext: 'jpg' }
    }
  } catch (e) {
    console.error('[dsh-theme-synthwave] 缩略图生成失败：', String((e as Error)?.message || e))
    return null
  }
}

/** 按 key 在缩略图目录里找已存在的产物（兼容 .webp/.jpg 等不同扩展名）。 */
export async function findThumbnail(profileDir: string, ref: string): Promise<string | null> {
  const dir = join(profileDir, 'dsh-theme-synthwave', THUMB_DIR_NAME)
  const key = thumbKeyOf(ref)
  try {
    const entries = await readdir(dir)
    const hit = entries.find((e) => e === key || e.startsWith(key + '.'))
    return hit === undefined ? null : join(dir, hit)
  } catch { return null }
}

/** 该 key 是否处于"生成失败"负缓存窗口内（是则路由直接 404，不再重试）。 */
const failedAt = new Map<string, number>()

function failKey(profileDir: string, ref: string): string {
  return profileDir + ':' + thumbKeyOf(ref)
}

export function isThumbnailFailureCached(profileDir: string, ref: string): boolean {
  const until = failedAt.get(failKey(profileDir, ref))
  return until !== undefined && Date.now() < until
}

function markThumbnailFailure(profileDir: string, ref: string): void {
  failedAt.set(failKey(profileDir, ref), Date.now() + FAIL_TTL_MS)
}

/** 同 key 的并发生成合并为一个 Promise，避免同页多请求重复解码。 */
const inflight = new Map<string, Promise<string | null>>()

/**
 * 确保 ref 的缩略图已落盘：命中直接返回路径；否则用 source 字节生成并写入。
 * 返回 null = 处理不了/失败（已做负缓存）。source 只在确实需要生成时才会被消费，
 * 调用方应先 findThumbnail 判定再读源文件。
 */
export async function ensureThumbnail(profileDir: string, ref: string, source: Buffer, ext: string): Promise<string | null> {
  const hit = await findThumbnail(profileDir, ref)
  if (hit !== null) return hit
  if (isThumbnailFailureCached(profileDir, ref)) return null
  const ck = profileDir + ':' + thumbKeyOf(ref)
  const running = inflight.get(ck)
  if (running !== undefined) return running
  const task = (async () => {
    try {
      const gen = await generateThumbnail(source, ext)
      if (gen === null) { markThumbnailFailure(profileDir, ref); return null }
      const dir = join(profileDir, 'dsh-theme-synthwave', THUMB_DIR_NAME)
      await mkdir(dir, { recursive: true })
      const out = join(dir, thumbKeyOf(ref) + '.' + gen.ext)
      await writeFile(out, gen.bytes, { flag: 'w' })
      return out
    } catch (e) {
      console.error('[dsh-theme-synthwave] 缩略图写盘失败：', String((e as Error)?.message || e))
      markThumbnailFailure(profileDir, ref)
      return null
    } finally {
      inflight.delete(ck)
    }
  })()
  inflight.set(ck, task)
  return task
}

/** 删除某个引用的缩略图（reconcileMedia 在引用消失时调用；目录/文件可能不存在，静默忽略）。 */
export async function removeThumbnail(profileDir: string, ref: string): Promise<void> {
  const dir = join(profileDir, 'dsh-theme-synthwave', THUMB_DIR_NAME)
  const key = thumbKeyOf(ref)
  let entries: string[]
  try { entries = await readdir(dir) } catch { return }
  for (const e of entries) {
    if (e !== key && !e.startsWith(key + '.')) continue
    try { await unlink(join(dir, e)) } catch { /* 已被并发删除，忽略 */ }
  }
  failedAt.delete(failKey(profileDir, ref))
}

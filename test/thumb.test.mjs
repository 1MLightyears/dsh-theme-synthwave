// 缩略图功能测试：分类、生成、缓存、清理与重排写回。
// 运行：node test/thumb.test.mjs（需先 pnpm build）
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  generateThumbnail, ensureThumbnail, findThumbnail, removeThumbnail,
  thumbKeyOf, classifyImageExt, applyConfigReorderImages, reconcileMedia,
} from '../lib/index.js'

const TMP = mkdtempSync(path.join(os.tmpdir(), 'thumb-test-'))
const MEDIA = path.join(TMP, 'dsh-theme-synthwave', 'images')
const THUMBS = path.join(TMP, 'dsh-theme-synthwave', 'thumbs')
mkdirSync(MEDIA, { recursive: true })

// 1x1 PNG 夹具（不依赖外部文件）。
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64')

let passed = 0
const failures = []
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name) }
  catch (e) { failures.push(name); console.log('  ✗ ' + name + '\n    ' + String(e?.message || e)) }
}

await test('classify：png 可处理 / svg 透传 / avif 不支持', () => {
  assert.equal(classifyImageExt('png'), 'process')
  assert.equal(classifyImageExt('JPEG'), 'process')
  assert.equal(classifyImageExt('svg'), 'passthrough')
  assert.equal(classifyImageExt('avif'), 'unsupported')
  assert.equal(classifyImageExt('mp4'), 'unsupported')
})

await test('generate：PNG → webp 缩略图（≤320px 宽）', async () => {
  const out = await generateThumbnail(PNG_1X1, 'png')
  assert.ok(out, '应产出缩略图')
  assert.equal(out.ext, 'webp')
  assert.equal(out.mime, 'image/webp')
  assert.ok(out.bytes.length > 0 && out.bytes.length < 64 * 1024, '体积应远小于原图')
  assert.equal(out.bytes.slice(0, 12).toString('hex').slice(0, 8), '52494646', 'RIFF 头')
})

await test('generate：avif/svg 明确返回 null（→ 前端占位图）', async () => {
  assert.equal(await generateThumbnail(PNG_1X1, 'avif'), null)
  assert.equal(await generateThumbnail(PNG_1X1, 'svg'), null)
})

await test('generate：坏字节不抛错，返回 null（负缓存由 ensure 负责）', async () => {
  assert.equal(await generateThumbnail(Buffer.from('not an image'), 'png'), null)
})

await test('ensure：落盘 → find 命中 → 二次 ensure 不重复生成', async () => {
  const ref = 'demo.png'
  const p1 = await ensureThumbnail(TMP, ref, PNG_1X1, 'png')
  assert.ok(p1 && existsSync(p1), '应写入缩略图文件')
  assert.equal(path.basename(p1), thumbKeyOf(ref) + '.webp', '文件名 = sha1(ref) + 扩展名')
  assert.equal(await findThumbnail(TMP, ref), p1)
  const p2 = await ensureThumbnail(TMP, ref, Buffer.from('garbage'), 'png')
  assert.equal(p2, p1, '已有缓存时不应重新生成（即使源字节非法）')
})

await test('ensure：webp 源走 wasm 解码路径', async () => {
  const first = await generateThumbnail(PNG_1X1, 'png')
  const out = await generateThumbnail(first.bytes, 'webp')
  assert.ok(out && out.ext === 'webp', 'webp 解码 + 重编码应成功')
})

await test('ensure：失败结果被负缓存，find 仍为 null', async () => {
  const ref = 'broken.png'
  const out = await ensureThumbnail(TMP, ref, Buffer.from('garbage'), 'png')
  assert.equal(out, null)
  assert.equal(await findThumbnail(TMP, ref), null)
})

await test('remove：按 sha1 前缀删除缩略图', async () => {
  const ref = 'gone.png'
  const p = await ensureThumbnail(TMP, ref, PNG_1X1, 'png')
  assert.ok(existsSync(p))
  await removeThumbnail(TMP, ref)
  assert.equal(existsSync(p), false)
  assert.equal(await findThumbnail(TMP, ref), null)
})

await test('reorder：原地重写 images.paths 且保留块外注释', () => {
  const raw = `{
  // 顶部注释应保留
  "background": {
    "images": {
      // 轮播列表
      "paths": ["a.png", "b.png", "c.png"],
      "intervalMs": 8000
    }
  }
}
`
  const next = applyConfigReorderImages(raw, ['c.png', 'a.png', 'b.png'])
  assert.match(next, /顶部注释应保留/, '块外注释保留')
  assert.match(next, /"intervalMs"/, '同级字段保留')
  const paths = JSON.parse(next.replace(/\/\/[^\n]*/g, '')).background.images.paths
  assert.deepEqual(paths, ['c.png', 'a.png', 'b.png'])
})

await test('reconcile：引用消失时同时删除媒体文件与缩略图', async () => {
  // 夹具：两张图 + 各自的缩略图。
  for (const name of ['keep.png', 'drop.png']) {
    writeFileSync(path.join(MEDIA, name), PNG_1X1)
    await ensureThumbnail(TMP, name, PNG_1X1, 'png')
  }
  assert.ok(await findThumbnail(TMP, 'drop.png'))
  const before = `{"background":{"images":{"paths":["keep.png","drop.png"]}}}`
  const after = `{"background":{"images":{"paths":["keep.png"]}}}`
  await reconcileMedia(TMP, before, after)
  assert.ok(existsSync(path.join(MEDIA, 'keep.png')), '仍被引用的媒体保留')
  assert.equal(existsSync(path.join(MEDIA, 'drop.png')), false, '失引媒体删除')
  assert.equal(await findThumbnail(TMP, 'drop.png'), null, '失引缩略图删除')
  assert.ok(await findThumbnail(TMP, 'keep.png'), '仍被引用的缩略图保留')
})

// 清理。
rmSync(TMP, { recursive: true, force: true })
console.log(failures.length === 0
  ? `\n通过 ${passed} 项`
  : `\n通过 ${passed} 项，失败 ${failures.length} 项：${failures.join('；')}`)
process.exit(failures.length === 0 ? 0 : 1)

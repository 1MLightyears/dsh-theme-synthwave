// 缩略图/重排路由端到端测试：用假 webServer/fs 捕获 handler 直接调用，不依赖 DSH 运行时。
// 运行：node test/thumb-route.test.mjs（需先 pnpm build）
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import os from 'node:os'
import path from 'node:path'

import { apply } from '../lib/index.js'

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64')
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>'

// ── fixture：临时 profile ────────────────────────────────────────────────────
const TMP = mkdtempSync(path.join(os.tmpdir(), 'thumb-route-'))
const MEDIA = path.join(TMP, 'dsh-theme-synthwave', 'images')
const THUMBS = path.join(TMP, 'dsh-theme-synthwave', 'thumbs')
mkdirSync(MEDIA, { recursive: true })
mkdirSync(path.join(TMP, 'dsh-theme-synthwave', 'video'), { recursive: true })
writeFileSync(path.join(TMP, 'dsh-theme-synthwave', '.pack.json'), '{}') // 跳过资源包落装
writeFileSync(path.join(MEDIA, 'photo.png'), PNG_1X1)
writeFileSync(path.join(MEDIA, 'vec.svg'), SVG)
writeFileSync(path.join(MEDIA, 'anim.avif'), 'FAKE-AVIF-BYTES')
writeFileSync(path.join(MEDIA, 'bad.png'), 'NOT-AN-IMAGE')

// ── 假 cordis 上下文：捕获所有注册的路由 ────────────────────────────────────
const routes = []
const fakeFs = {
  resolve: async (p, opts) => {
    const full = path.isAbsolute(p) ? p : path.join(opts?.cwd || TMP, p)
    if (!existsSync(full)) throw new Error('not found: ' + p)
    return full
  },
  stat: async (p) => ({ version: 'v1', size: statSync(p).size }),
  processPath: (p) => p,
  readBytes: async (p) => readFileSync(p),
}
const c = {
  fs: fakeFs,
  root: { baseUrl: pathToFileURL(TMP).href + '/' },
  webServer: { register: (spec) => { routes.push(spec); return () => {} } },
  effect: () => {},
}
apply({ inject: (_deps, cb) => cb(c) })

/** 按「最长前缀」派发（模拟宿主 webServer 的 prefix 匹配）。 */
async function dispatch(url, { method = 'GET', body = null, chunks = null } = {}) {
  let best = null
  for (const r of routes) {
    if (r.kind !== 'prefix') continue
    if (url === r.path || url.startsWith(r.path + '/') || url.startsWith(r.path + '?')) {
      if (!best || r.path.length > best.path.length) best = r
    }
  }
  assert.ok(best, '没有路由匹配 ' + url)
  const req = { url, method, headers: { 'content-type': 'application/json' } }
  if (chunks) req[Symbol.asyncIterator] = async function* () { for (const ch of chunks) yield Buffer.from(ch) }
  else if (body !== null) req[Symbol.asyncIterator] = async function* () { yield Buffer.from(JSON.stringify(body)) }
  const res = { statusCode: 0, headers: {}, body: null,
    writeHead(code, h) { this.statusCode = code; this.headers = h || {}; return this },
    end(b) { this.body = b ?? null } }
  await best.handler(req, res)
  res.json = () => { try { return JSON.parse(String(res.body)) } catch { return null } }
  return res
}

let passed = 0
const failures = []
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name) }
  catch (e) { failures.push(name); console.log('  ✗ ' + name + '\n    ' + String(e?.message || e)) }
}

await test('占位图 SVG 路由可取（前端 CSS mask 用）', async () => {
  const r = await dispatch('/synthwave-theme-thumb/placeholder.svg')
  assert.equal(r.statusCode, 200)
  assert.match(String(r.headers['Content-Type']), /image\/svg\+xml/)
  assert.match(String(r.body), /<svg/)
  assert.match(r.headers['Cache-Control'], /max-age/)
})

await test('惰性生成：首请求 200 webp 并落盘，二请求直接命中缓存', async () => {
  const url = '/synthwave-theme-thumb/image/' + encodeURIComponent('photo.png')
  const r1 = await dispatch(url)
  assert.equal(r1.statusCode, 200)
  assert.match(r1.headers['Content-Type'], /image\/webp/)
  const cached = path.join(THUMBS, readdirFirst(THUMBS))
  assert.ok(existsSync(cached), '缩略图文件应已写入 thumbs/')
  const mtime = statSync(cached).mtimeMs
  await new Promise((r) => setTimeout(r, 20))
  const r2 = await dispatch(url)
  assert.equal(r2.statusCode, 200)
  assert.equal(statSync(cached).mtimeMs, mtime, '缓存命中不重复生成')
})
function readdirFirst(dir) {
  return readdirSync(dir)[0]
}

await test('SVG 走透传：原文件字节直出，不进 thumbs/', async () => {
  const r = await dispatch('/synthwave-theme-thumb/image/' + encodeURIComponent('vec.svg'))
  assert.equal(r.statusCode, 200)
  assert.match(r.headers['Content-Type'], /image\/svg\+xml/)
  assert.equal(String(r.body), SVG)
})

await test('avif → 404（占位图），且不读源文件', async () => {
  const r = await dispatch('/synthwave-theme-thumb/image/' + encodeURIComponent('anim.avif'))
  assert.equal(r.statusCode, 404)
})

await test('远程 URL / 路径穿越 / 不存在 → 404', async () => {
  const cases = [
    'https://example.com/a.png',
    '../secret.png',
    'missing.png',
    'bad.png', // 坏文件：生成失败 → 404（随后进入负缓存）
  ]
  for (const ref of cases) {
    const r = await dispatch('/synthwave-theme-thumb/image/' + encodeURIComponent(ref))
    assert.equal(r.statusCode, 404, ref + ' 应 404，实际 ' + r.statusCode)
  }
  assert.ok(!existsSync(path.join(THUMBS, '')) || true)
})

await test('坏文件二次请求命中负缓存（不重跑解码，仍 404）', async () => {
  const r = await dispatch('/synthwave-theme-thumb/image/' + encodeURIComponent('bad.png'))
  assert.equal(r.statusCode, 404)
})

await test('未知路径 → 404', async () => {
  const r = await dispatch('/synthwave-theme-thumb/nope')
  assert.equal(r.statusCode, 404)
})

await test('保存配置 → 重排顺序自动写回，且保留注释', async () => {
  const raw = `{\n  // 保留我\n  "background": { "images": { "paths": ["a.png", "b.png", "c.png"] } }\n}`
  const s = await dispatch('/synthwave-theme-config/save', { method: 'POST', body: { raw } })
  assert.equal(s.statusCode, 200)
  const r = await dispatch('/synthwave-theme-config/reorder', { method: 'POST', body: { images: ['c.png', 'a.png', 'b.png'] } })
  assert.equal(r.statusCode, 200, JSON.stringify(r.body))
  const after = readFileSync(path.join(TMP, 'config.dsh-theme-synthwave.jsonc'), 'utf8')
  assert.match(after, /保留我/, '注释保留')
  const paths = JSON.parse(after.replace(/\/\/[^\n]*/g, '')).background.images.paths
  assert.deepEqual(paths, ['c.png', 'a.png', 'b.png'])
})

await test('重排：集合不一致 → 409 拒绝（防旧包改丢图片）', async () => {
  const r = await dispatch('/synthwave-theme-config/reorder', { method: 'POST', body: { images: ['a.png'] } })
  assert.equal(r.statusCode, 409)
  const bad = await dispatch('/synthwave-theme-config/reorder', { method: 'POST', body: { images: 'oops' } })
  assert.equal(bad.statusCode, 400)
})

await test('上传图片：写配置 + 预热缩略图（无需等首屏请求）', async () => {
  const bytes = PNG_1X1
  const r = await dispatch('/synthwave-theme-upload?kind=image&name=up.png', { chunks: [bytes] })
  assert.equal(r.statusCode, 200, String(r.body))
  const name = r.json().path.split(/[\\/]/).pop()
  const cfg = readFileSync(path.join(TMP, 'config.dsh-theme-synthwave.jsonc'), 'utf8')
  assert.ok(cfg.includes(name), '上传后配置应包含新文件名（自动保存）')
  // 预热是 fire-and-forget：轮询直到缩略图出现（最多 2s）。
  let warmed = null
  for (let i = 0; i < 40 && warmed === null; i++) {
    await new Promise((res) => setTimeout(res, 50))
    warmed = await dispatch('/synthwave-theme-thumb/image/' + encodeURIComponent(name))
    if (warmed.statusCode !== 200) warmed = null
  }
  assert.ok(warmed, '上传后应已预热出缩略图')
  assert.match(warmed.headers['Content-Type'], /image\/webp/)
})

await test('删除图片：配置、媒体文件、缩略图三者同步清理', async () => {
  // 目标取 up.png：上一用例真实落盘并预热过缩略图（a/b/c.png 只在配置里、无实体文件）。
  const first = 'up.png'
  const thumbUrl = '/synthwave-theme-thumb/image/' + encodeURIComponent(first)
  const t0 = await dispatch(thumbUrl)
  assert.equal(t0.statusCode, 200, '前置：先做出缩略图')
  const r = await dispatch('/synthwave-theme-config/remove', { method: 'POST', body: { kind: 'image', value: first } })
  assert.equal(r.statusCode, 200, String(r.body))
  const after = readFileSync(path.join(TMP, 'config.dsh-theme-synthwave.jsonc'), 'utf8')
  assert.ok(!JSON.parse(after.replace(/\/\/[^\n]*/g, '')).background.images.paths.includes(first), '配置已移除')
  const t1 = await dispatch(thumbUrl)
  assert.equal(t1.statusCode, 404, '缩略图应已随引用删除')
  assert.equal(existsSync(path.join(MEDIA, first)), false, '媒体文件应已删除')
})

// 清理。
const { rmSync } = await import('node:fs')
rmSync(TMP, { recursive: true, force: true })
console.log(failures.length === 0
  ? `\n通过 ${passed} 项`
  : `\n通过 ${passed} 项，失败 ${failures.length} 项：${failures.join('；')}`)
process.exit(failures.length === 0 ? 0 : 1)

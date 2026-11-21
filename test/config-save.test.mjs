// 统一配置保存接口测试：GET 返回原始配置记录、/save 整体序列化写回、
// 媒体源也通过记录保存、旧专用端点（/set、/options、/video-options）已移除。
// 运行：node --test test/config-save.test.mjs（需先 pnpm build）。
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import os from 'node:os'
import path from 'node:path'

import { apply } from '../lib/index.js'

// ── fixture：临时 profile（跳过资源包落装，避免联网）──────────────────────────
const TMP = mkdtempSync(path.join(os.tmpdir(), 'config-save-'))
const CONFIG = path.join(TMP, 'config.dsh-theme-synthwave.jsonc')
const PACK_DIR = path.join(TMP, 'dsh-theme-synthwave')
mkdirSync(PACK_DIR, { recursive: true })
writeFileSync(path.join(PACK_DIR, '.pack.json'), '{}')

const INITIAL_CONFIG = `{
  // KEEP: 这段注释在保存后会被序列化的 JSON 取代（记录对象不含注释）
  "fontScale": 1.06,
  "myNote": "keep-me",
  "background": {
    "video": { "path": "", "loop": true, "muted": true, "objectFit": "cover" },
    "images": { "paths": [], "alpha": 0.85, "intervalMs": 8000, "order": "sequential" }
  }
}
`
writeFileSync(CONFIG, INITIAL_CONFIG)

// ── 假 cordis 上下文：捕获路由并模拟 prefix 派发 ─────────────────────────────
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

async function dispatch(url, { method = 'GET', body = null } = {}) {
  let best = null
  for (const r of routes) {
    if (r.kind !== 'prefix') continue
    if (url === r.path || url.startsWith(r.path + '/') || url.startsWith(r.path + '?')) {
      if (!best || r.path.length > best.path.length) best = r
    }
  }
  assert.ok(best, '没有路由匹配 ' + url)
  const req = { url, method, headers: { 'content-type': 'application/json' } }
  if (body !== null) req[Symbol.asyncIterator] = async function* () { yield Buffer.from(JSON.stringify(body)) }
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

const getPayload = async () => {
  const r = await dispatch('/synthwave-theme-config')
  assert.equal(r.statusCode, 200)
  return r.json()
}

// ── 用例 ────────────────────────────────────────────────────────────────────
await test('GET /synthwave-theme-config：返回原始配置项形状的 config 记录', async () => {
  const p = await getPayload()
  assert.equal(typeof p.config, 'object')
  assert.equal(p.config.splash.mode, 'once')                 // 默认值
  assert.equal(p.config.splash.text, 'DEEPSEEK HARNESS')     // 默认开屏文字
  assert.equal(p.splash.text, 'DEEPSEEK HARNESS')            // 派生字段同步
  assert.equal(p.config.background.video.autoplay, 'never')  // 默认值
  assert.equal(p.config.fontScale, 1.06)
  assert.equal(p.config.myNote, 'keep-me')                   // 用户扩展字段也保留
  assert.equal(p.config.background.video.path, '')
})

await test('POST /save：记录整体序列化写回（splash + 字号）', async () => {
  const p = await getPayload()
  const next = JSON.parse(JSON.stringify(p.config))
  next.splash.mode = 'always'
  next.fontScale = 1.2
  const r = await dispatch('/synthwave-theme-config/save', { method: 'POST', body: { raw: JSON.stringify(next, null, 2) } })
  assert.equal(r.statusCode, 200)
  const text = readFileSync(CONFIG, 'utf8')
  const onDisk = JSON.parse(text)                            // /save 落盘为纯 JSON
  assert.equal(onDisk.splash.mode, 'always')
  assert.equal(onDisk.fontScale, 1.2)
  assert.equal(onDisk.myNote, 'keep-me')
  const after = await getPayload()
  assert.equal(after.config.splash.mode, 'always')
  assert.equal(after.splash.mode, 'always')                  // 派生字段同步
})

await test('POST /save：开屏文字写回、清空语义与派生字段', async () => {
  const p = await getPayload()
  const next = JSON.parse(JSON.stringify(p.config))
  next.splash.text = 'SYNTHWAVE'
  let r = await dispatch('/synthwave-theme-config/save', { method: 'POST', body: { raw: JSON.stringify(next, null, 2) } })
  assert.equal(r.statusCode, 200)
  let after = await getPayload()
  assert.equal(after.config.splash.text, 'SYNTHWAVE')
  assert.equal(after.splash.text, 'SYNTHWAVE')               // 派生字段同步

  // 空字符串是「关闭文字层」的合法值，不能被归一化成默认文案。
  const cleared = JSON.parse(JSON.stringify(after.config))
  cleared.splash.text = ''
  r = await dispatch('/synthwave-theme-config/save', { method: 'POST', body: { raw: JSON.stringify(cleared, null, 2) } })
  assert.equal(r.statusCode, 200)
  after = await getPayload()
  assert.equal(after.config.splash.text, '')
  assert.equal(after.splash.text, '')
})

await test('GET /synthwave-theme-config：非法 splash.text 回退默认值并记入 configIssues', async () => {
  const p = await getPayload()
  const next = JSON.parse(JSON.stringify(p.config))
  next.splash.text = 42
  const r = await dispatch('/synthwave-theme-config/save', { method: 'POST', body: { raw: JSON.stringify(next, null, 2) } })
  assert.equal(r.statusCode, 200)
  const after = await getPayload()
  assert.equal(after.config.splash.text, 'DEEPSEEK HARNESS')
  assert.equal(after.splash.text, 'DEEPSEEK HARNESS')
  assert.ok(Array.isArray(after.configIssues) && after.configIssues.some((m) => String(m).includes('splash.text')))
})

await test('POST /save：媒体源也通过记录保存（/set 已移除）', async () => {
  const p = await getPayload()
  const next = JSON.parse(JSON.stringify(p.config))
  next.background.video.path = 'https://example.com/bg.mp4'
  const r = await dispatch('/synthwave-theme-config/save', { method: 'POST', body: { raw: JSON.stringify(next, null, 2) } })
  assert.equal(r.statusCode, 200)
  const after = await getPayload()
  assert.equal(after.sources.video, 'https://example.com/bg.mp4')
  assert.equal(after.config.background.video.path, 'https://example.com/bg.mp4')
})

await test('POST /save：非法 JSON 回 400，文件不变', async () => {
  const before = readFileSync(CONFIG, 'utf8')
  const r = await dispatch('/synthwave-theme-config/save', { method: 'POST', body: { raw: '{ not-json' } })
  assert.equal(r.statusCode, 400)
  assert.equal(readFileSync(CONFIG, 'utf8'), before)
})

await test('端点收敛：/save 保留，/set、/options、/video-options 已移除，/remove、/reorder 保留', () => {
  const paths = routes.map((r) => r.path)
  assert.ok(paths.includes('/synthwave-theme-config/save'))
  assert.ok(paths.includes('/synthwave-theme-config/remove'))
  assert.ok(paths.includes('/synthwave-theme-config/reorder'))
  assert.ok(!paths.includes('/synthwave-theme-config/set'))
  assert.ok(!paths.includes('/synthwave-theme-config/options'))
  assert.ok(!paths.includes('/synthwave-theme-config/video-options'))
})

// ── 收尾 ────────────────────────────────────────────────────────────────────
rmSync(TMP, { recursive: true, force: true })
console.log('\n==== ' + passed + '/' + (passed + failures.length) + ' passed ====')
if (failures.length > 0) process.exitCode = 1

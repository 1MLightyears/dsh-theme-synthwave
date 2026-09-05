// 资源包下载/落装 e2e 测试：通过 DSH_THEME_PACK_URL 把“GitHub Release”指到本地 HTTP
// 服务器，不依赖外网。覆盖：
//   A. parseLatestTagFromLocation 单元
//   B. fetchPack 下载成功 + 缓存命中不联网
//   C. Range 断点续传（预置半截 .part）
//   D. 全路由失败 → 抛错且文案含手动指引
//   E. bootstrapPack 全新 profile：复制媒体 + 回写配置 + 写标记
//   F. 幂等：标记存在即跳过
//   G. 只填空字段：已有 video.path / images.paths 时不覆盖
//   H. overwrite 重落：引用替换后旧文件被 reconcileMedia 清理
// 运行：node test/pack-install.test.mjs（需先 pnpm build）
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { fetchPack, parseLatestTagFromLocation, bootstrapPack } from '../lib/index.js'

const TMP = mkdtempSync(path.join(os.tmpdir(), 'pack-test-'))
let passed = 0
const failures = []
const requests = [] // 由下方服务器填充；test() 通过 mark 快照统计增量
let mark = 0

async function test(name, fn) {
  mark = requests.length
  try { await fn(); passed++; console.log('  ✓ ' + name) }
  catch (e) { failures.push(name); console.log('  ✗ ' + name + '\n    ' + String(e?.message || e)) }
  finally { process.env.DSH_THEME_PACK_URL = base }
}

// ── 夹具：资源包 zip（含多视频、多图片、非媒体文件）─────────────────────────────
const staging = path.join(TMP, 'staging')
mkdirSync(path.join(staging, 'videos'), { recursive: true })
mkdirSync(path.join(staging, 'images'), { recursive: true })
writeFileSync(path.join(staging, 'videos', 'take-1.mp4'), Buffer.from('VIDEO-SYNTH-BYTES'))
writeFileSync(path.join(staging, 'videos', 'take-2.mp4'), Buffer.from('VIDEO-OTHER-BYTES'))
writeFileSync(path.join(staging, 'images', 'pic-a.png'), Buffer.from('PNG-A-BYTES'))
writeFileSync(path.join(staging, 'images', 'pic-b.jpg'), Buffer.from('JPG-B-BYTES'))
writeFileSync(path.join(staging, 'notes.txt'), 'not media')
execFileSync('zip', ['-qr', path.join(TMP, 'fixture.zip'), '.'], { cwd: staging })
const fixtureBytes = readFileSync(path.join(TMP, 'fixture.zip'))

// ── 本地“Release”服务器：支持 Range，记录请求 ─────────────────────────────────
const server = http.createServer((req, res) => {
  const range = typeof req.headers.range === 'string' ? req.headers.range : null
  requests.push({ url: req.url, range: range !== null })
  if (range !== null) {
    const start = Number(/bytes=(\d+)-/.exec(range)?.[1] ?? 0)
    const slice = fixtureBytes.subarray(start)
    res.writeHead(206, {
      'Content-Type': 'application/zip',
      'Content-Length': String(slice.length),
      'Content-Range': 'bytes ' + start + '-' + (fixtureBytes.length - 1) + '/' + fixtureBytes.length,
    })
    res.end(slice)
  } else {
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': String(fixtureBytes.length) })
    res.end(fixtureBytes)
  }
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const base = 'http://127.0.0.1:' + server.address().port + '/resource_pack.zip'

// 环境收口：URL 覆盖 + 禁用公共代理（真实外网零请求）+ 各测试独立缓存目录。
process.env.DSH_THEME_PACK_PROXIES = ''
process.env.DSH_THEME_PACK_URL = base
const cache = (n) => { const d = path.join(TMP, 'cache' + n); mkdirSync(d, { recursive: true }); process.env.DSH_THEME_PACK_CACHE_DIR = d; return d }
const seedZip = (d) => { mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, 'resource_pack.zip'), fixtureBytes) }

// 测试 G/H 的预置配置：与包内 DEFAULT_CONFIG_JSONC 同构的最小模板。
const PRESET_TEMPLATE = `{
  // 模板注释：自动播放策略
  "background": {
    "video": { "path": "", "autoplay": "never" },
    "images": { "paths": [] }
  }
}`

console.log('资源包下载 / 落装测试')

await test('A. parseLatestTagFromLocation', () => {
  assert.equal(parseLatestTagFromLocation('https://github.com/o/r/releases/tag/v1.2.3'), 'v1.2.3')
  assert.equal(parseLatestTagFromLocation('https://github.com/o/r/releases/tag/v0.1.0?x=1'), 'v0.1.0')
  assert.equal(parseLatestTagFromLocation('https://example.com/other'), null)
})

await test('B. fetchPack 下载成功 + 缓存命中不联网', async () => {
  cache(1)
  const z = await fetchPack()
  assert.equal(z, path.join(process.env.DSH_THEME_PACK_CACHE_DIR, 'resource_pack.zip'))
  assert.equal(readFileSync(z).length, fixtureBytes.length)
  assert.equal(requests.length - mark, 1, '只应有一次下载请求（URL 覆盖路由不解析 tag）')
  await fetchPack()
  assert.equal(requests.length - mark, 1, '缓存命中不应发起请求')
})

await test('C. Range 断点续传', async () => {
  const d = cache(2)
  const half = fixtureBytes.subarray(0, Math.floor(fixtureBytes.length / 2))
  writeFileSync(path.join(d, 'resource_pack.zip.part'), half)
  writeFileSync(path.join(d, 'part.json'), JSON.stringify({ tag: 'unknown' }))
  const z = await fetchPack()
  assert.equal(readFileSync(z).length, fixtureBytes.length, '续传后应得到完整 zip')
  assert.ok(requests.slice(mark).some(r => r.range), '应发出 Range 请求')
})

await test('D. 全路由失败 → 抛错并附手动指引', async () => {
  cache(3)
  process.env.DSH_THEME_PACK_URL = 'http://127.0.0.1:9/resource_pack.zip'
  await assert.rejects(() => fetchPack(), /手动完成/)
})

await test('E. bootstrapPack 全新 profile：落装 + 回写 + 标记', async () => {
  const profile = path.join(TMP, 'profile-e')
  seedZip(cache(4))
  const logs = []
  await bootstrapPack({ profileDir: profile, log: s => logs.push(s) })
  const cfg = readFileSync(path.join(profile, 'config.dsh-theme-synthwave.jsonc'), 'utf8')
  assert.ok(cfg.includes('"path": "take-1.mp4"'), 'video.path 应为裸文件名 take-1.mp4')
  assert.ok(cfg.includes('"pic-a.png"') && cfg.includes('"pic-b.jpg"'), 'images.paths 应含两张图')
  const videoDir = path.join(profile, 'dsh-theme-synthwave', 'video')
  const imageDir = path.join(profile, 'dsh-theme-synthwave', 'images')
  assert.deepEqual(readdirSync(videoDir).sort(), ['take-1.mp4'], '多视频只落盘被引用的第一个')
  assert.deepEqual(readdirSync(imageDir).sort(), ['pic-a.png', 'pic-b.jpg'])
  assert.ok(existsSync(path.join(profile, 'dsh-theme-synthwave', '.pack.json')), '应写入落装标记')
  assert.equal(requests.length - mark, 0, '缓存 zip 命中不应发起请求')
})

await test('F. 幂等：标记存在即跳过', async () => {
  const profile = path.join(TMP, 'profile-e')
  const cfgPath = path.join(profile, 'config.dsh-theme-synthwave.jsonc')
  const before = readFileSync(cfgPath, 'utf8')
  const logs = []
  await bootstrapPack({ profileDir: profile, log: s => logs.push(s) })
  assert.ok(logs.some(s => s.includes('跳过')), '应记录跳过日志')
  assert.equal(readFileSync(cfgPath, 'utf8'), before, '配置不应被改动')
  assert.equal(requests.length - mark, 0, '不应发起请求')
})

await test('G. 只填空字段：不覆盖用户手动配置', async () => {
  const profile = path.join(TMP, 'profile-g')
  seedZip(cache(5))
  const pre = PRESET_TEMPLATE.replace('"path": ""', '"path": "user.mp4"').replace('"paths": []', '"paths": ["mine.png"]')
  mkdirSync(profile, { recursive: true })
  writeFileSync(path.join(profile, 'config.dsh-theme-synthwave.jsonc'), pre)
  await bootstrapPack({ profileDir: profile })
  const cfg = readFileSync(path.join(profile, 'config.dsh-theme-synthwave.jsonc'), 'utf8')
  assert.ok(cfg.includes('"path": "user.mp4"'), '已有 video.path 不应被覆盖')
  assert.ok(cfg.includes('"mine.png"') && cfg.includes('"pic-a.png"') && cfg.includes('"pic-b.jpg"'), '空缺图片应被追加')
  assert.ok(!cfg.includes('"take-1.mp4"'), 'video 已配置时资源包视频不应写入')
})

await test('H. overwrite 重落：引用替换后旧文件被 GC 清理', async () => {
  const profile = path.join(TMP, 'profile-h')
  seedZip(cache(6))
  const pre = PRESET_TEMPLATE.replace('"path": ""', '"path": "old.mp4"')
  mkdirSync(path.join(profile, 'dsh-theme-synthwave', 'video'), { recursive: true })
  writeFileSync(path.join(profile, 'config.dsh-theme-synthwave.jsonc'), pre)
  writeFileSync(path.join(profile, 'dsh-theme-synthwave', 'video', 'old.mp4'), 'OLD')
  await bootstrapPack({ profileDir: profile, overwrite: true })
  const cfg = readFileSync(path.join(profile, 'config.dsh-theme-synthwave.jsonc'), 'utf8')
  assert.ok(cfg.includes('"path": "take-1.mp4"'), 'overwrite 应替换 video.path')
  assert.ok(!existsSync(path.join(profile, 'dsh-theme-synthwave', 'video', 'old.mp4')), '旧引用文件应被 reconcileMedia 清理')
})

console.log('\n结果: ' + passed + ' 通过, ' + failures.length + ' 失败' + (failures.length ? ' → ' + failures.join('; ') : ''))
if (failures.length) { console.log('（临时目录保留供排查: ' + TMP + '）'); process.exitCode = 1 } else { rmSync(TMP, { recursive: true, force: true }) }
server.close()

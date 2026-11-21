// 构建后自检：node 半产物必须自包含——只允许 Node 内建模块与相对导入，不允许任何
// 第三方 bare import 残留。背景：依赖未安装时 tsdown/rolldown 会把无法解析的包
// 「静默降级为外部依赖」（UNRESOLVED_IMPORT 仅是 warning），产物要到插件加载期才
// 爆炸（Cannot find package 'xxx'）。此守卫把同类失败提前到构建期。
//
// 判定细则：
//  - Node 内建统一放行：内联 CJS 依赖（如 undici→crypto/http2/buffer）会产出不带
//    node: 前缀的裸内建导入，用 isBuiltin() 判定而非前缀匹配。
//  - 仅匹配单行导入语句，避免误吃跨行代码。
//  - 扫描范围：lib/index.js 与 lib/pack*.js（node 产物）。lib/client.js 是浏览器
//    bundle，其 bare require 由 harness 模块表解析，属预期行为，不在检查之列。
import { readdirSync, readFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const libDir = fileURLToPath(new URL('../lib/', import.meta.url))
const files = readdirSync(libDir)
  .filter(f => f.endsWith('.js') && !f.endsWith('.map') && (f === 'index.js' || f.startsWith('pack')))

const offenders = []
for (const f of files) {
  const text = readFileSync(path.join(libDir, f), 'utf8')
  const re = /(?:from\s*|import\s*\(\s*|require\s*\(\s*)["']([^"'\n]+)["']/g
  let m
  while ((m = re.exec(text)) !== null) {
    const spec = m[1]
    if (spec.startsWith('node:') || spec.startsWith('./') || spec.startsWith('../') || isBuiltin(spec)) continue
    // 模块说明符永不含空白：内联三方代码里的英文散文（如 jimp 的 "... type from \" + x + ..."）
    // 会被 from\s* 规则误命中，含空格的一律视为误报跳过。
    if (/\s/.test(spec)) continue
    offenders.push(`${f}: ${spec}`)
  }
}

if (offenders.length > 0) {
  console.error('[build-check] lib 存在未内联的外部依赖，发布包必须自包含：')
  for (const o of offenders) console.error('  · ' + o)
  console.error('[build-check] 修复：先安装依赖再重建')
  console.error('  pnpm add -D <缺失的包>   # 本仓库用 pnpm，不要用 npm install（会破坏 pnpm 布局的 node_modules）')
  process.exit(1)
}
console.log('[build-check] lib 自包含检查通过（' + files.length + ' 个 node 产物）')

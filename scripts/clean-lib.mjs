// 构建前清理：删除 node 半产物（index.js 与 pack*.js 含 chunk 与 map）。
// 构建预设固定 clean:false（防止清掉同一次调用里先产出的另一半），陈旧 chunk 会
// 无限累积并混进发布包，这里只清 node 半边，不触碰 lib/client.js*。
import { readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const libDir = fileURLToPath(new URL('../lib/', import.meta.url))
let removed = 0
for (const f of readdirSync(libDir)) {
  if (/^(index|pack.*)\.js(\.map)?$/.test(f)) { rmSync(path.join(libDir, f)); removed++ }
}
console.log('[clean-lib] 已清理 node 半产物 ' + removed + ' 个文件')

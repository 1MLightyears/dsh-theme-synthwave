// 把 webp-wasm 的两份 wasm 产物拷进 lib/：lib 必须自包含（DSH 以 loader entry 直接
// 加载 lib/index.js，运行环境不保证有插件的 node_modules）。thumb.ts 运行时优先读
// lib/ 下的同名文件，找不到才回退到源码树的 node_modules（开发兜底）。
import { copyFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const pkgRoot = fileURLToPath(new URL('../', import.meta.url))
const files = ['webp_node_dec.wasm', 'webp_node_enc.wasm']
for (const f of files) {
  const src = pkgRoot + 'node_modules/webp-wasm/' + f
  if (!existsSync(src)) {
    console.error('[copy-wasm] 缺少 ' + f + '：请先安装依赖（pnpm install）')
    process.exit(1)
  }
  copyFileSync(src, pkgRoot + 'lib/' + f)
}
console.log('[copy-wasm] 已复制 ' + files.join(', ') + ' → lib/')

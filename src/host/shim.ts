// 全局 __dirname 垫片：lib/index.js 是 ESM，作用域里没有 __dirname；但被打包进来的
// 三方产物会在模块初始化/工厂调用时读它——
//   · jimp-compact（ncc 打包）：__nccwpck_require__.ab = __dirname + "/"；
//   · webp-wasm（emscripten 胶水）：ENVIRONMENT_IS_NODE 分支 scriptDirectory = __dirname + "/"。
// 这里提供一个全局兜底（裸标识符查不到作用域时回落到 globalThis），值取**本产物文件**
// 所在目录：本包 node 侧只有 lib/index.js 一个产物（见 tsdown.config.ts 注释），
// 因此该目录恒为 lib/——wasm 已由 scripts/copy-wasm.mjs 拷到 lib/，路径正好吻合。
//
// 必须保证本模块是 index.ts **第一个被求值的本地依赖**：ESM 按 import 声明顺序
// 深度优先求值，先于 media.ts → thumb.ts（jimp/webp-wasm）执行，垫片才来得及生效。
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const g = globalThis as any
if (typeof g.__dirname !== 'string') {
  g.__dirname = dirname(fileURLToPath(import.meta.url))
}

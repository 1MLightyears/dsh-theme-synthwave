/**
 * Standalone build config for the dsh-theme-synthwave plugin.
 * Reuses the vendored DSH client-bundle preset (build/tsdown.client.ts):
 * node-half lib/index.js plus the browser bundle lib/client.js.
 * 单一 node 入口：资源包工具经 index.ts 再导出（见其尾部），postinstall 与
 * 测试直接引用 lib/index.js——多入口会触发 chunk 拆分与哈希文件名，徒增噪音。
 */
import { clientBundle } from './build/tsdown.client.ts'

export default clientBundle('@1mlightyears/dsh-theme-synthwave', [
  'src/host/index.ts',
], {
  // undici / yauzl / jimp-compact / webp-wasm 必须内联进 node bundle：本插件的 lib/
  // 需要保持零运行时依赖的自包含形态（DSH 以 loader entry 直接加载 lib/，加载环境不保证
  // 有插件的 node_modules；此前外置 undici 导致 harness 加载即 ERR_MODULE_NOT_FOUND）。
  // tsdown 对 dependencies/devDependencies 默认都外部化，这里显式覆盖；
  // webp-wasm 用正则命中子路径（webp-wasm/webp_node_{dec,enc}.js）。
  lib: { noExternal: ['undici', 'yauzl', /^jimp-compact($|\/)/, /^webp-wasm($|\/)/] },
})

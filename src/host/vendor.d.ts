// 第三方包的补缺类型声明：
//  - webp-wasm 自带的 d.ts 只声明了包根（module "webp-wasm"），我们直接引用两个
//    emscripten 产物子路径（包没有 exports 字段，子路径可自由 import），这里补上；
//  - jimp-compact 自带 dist/jimp.d.ts（default export），但它依赖未安装的 @jimp/core
//    类型链，会污染编辑器诊断——本仓库不跑 tsc（tsdown 只做转译），故此处不再引用。
declare module 'webp-wasm/webp_node_dec.js' {
  const factory: (opts: { wasmBinary: Uint8Array }) => Promise<any>
  export default factory
}
declare module 'webp-wasm/webp_node_enc.js' {
  const factory: (opts: { wasmBinary: Uint8Array }) => Promise<any>
  export default factory
}

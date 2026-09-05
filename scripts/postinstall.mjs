// 尽力而为的资源包预下载：只填 pack.ts 的缓存层，不触碰 profile——安装脚本阶段
// 既没有 profileDir（baseUrl 只在宿主根上下文上存在），也可能同时存在多个 profile。
// 失败不打扰安装过程：宿主首次加载时会自动重试（并按需展示手动指引）。
// 注意：pnpm v10 默认不执行依赖包的生命周期脚本，本脚本被跳过是预期内的降级路径。
try {
  const { fetchPack } = await import('../lib/index.js')
  await fetchPack({ maxDurationMs: 5 * 60_000 })
} catch {
  console.warn('[dsh-theme-synthwave] 资源包未预下载成功，插件首次加载时会自动重试。')
}

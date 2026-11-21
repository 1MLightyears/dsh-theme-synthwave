# dsh-theme-synthwave

> 📖 English documentation: [README_en.md](./README_en.md)

给 DSH（DeepSeek Harness）Web UI 用的合成波 / Synthwave 主题插件。

单包同时包含 host 端（配置读取、媒体文件服务）与 client 端（主题 token、霓虹发光、背景媒体、字号缩放），安装即用。背景支持本地图片轮播或视频，面板可半透明透出媒体，并带有可配置的霓虹 glow、模糊与全局字号缩放。

> **DSH 版本适配**：v0.3.0 起适配 **DSH v0.1.6-alpha.2**。0.1.6 的三处相关变化均已跟进：① 浏览器端入口按「loader 行名 == 包清单 name」精确匹配，本插件的补丁行名与 bundle id 已统一为小写包名；② 插件配置迁入侧边栏「插件」管理页（`plugins.bundle.config` keyed 槽位，按包名挂到本插件的详情页），不再使用左下角设置面板；③ 客户端插件需声明 `inject` 服务依赖（`['slots', 'theme']`），避免并行激活竞态导致主题不生效。更早的 DSH 版本（≤ 0.1.5）请使用 v0.2.1。

![showcase](showcase.png)

## ✨ 功能

- **霓虹发光 hover/focus**：对链接、按钮、`role="button"` 等可点击控件添加多层 text-shadow 发光，hover/focus 时切换颜色。
- **半透明面板透出背景**：通过 `background.baseAlpha` 调整应用底色/侧边栏透明度，透出背后的图片或视频。
- **背景图片轮播**：多张图片按顺序或随机轮播，可配置透明度和切换间隔。
- **背景视频**：支持本地视频或 `http(s)` 视频地址，可配置循环、静音与 `object-fit`。
- **背景媒体/默认气泡模糊**：`blur` 0~40px，只作用于渲染层，不修改源文件。
- **根字号缩放 `fontScale`**：通过根字号缩放文本，避免 Firefox 下 CSS `zoom` 导致的命中区域和弹窗定位异常。
- **开屏动画「极光扫描 + 故障脉冲」（启动期加载占位）**：开屏采用三阶段结构——**开始阶段**（固定 520ms：落黑/点火 → 一条霓虹地平线自上而下扫过可见区域 → 落地爆闪）、**强调阶段**（长度不定：文字稳定可读、地平线点亮呼吸；进入时先播一次落地余波，之后每隔 0.3–1.0s 触发一次文字故障脉冲（「切片位移 + RGB 色散」，幅度/方向/时长随机）；同时屏幕底部 0–30vh 范围内的副光条以 5–9 秒周期缓慢上下浮动、淡入淡出（独立于 glitch 节奏，不随每次故障重播）；直到主界面可以键入）、**结束阶段**（固定 500ms：所有可见元素整体淡出后清理）。因此动画总时长随启动速度浮动但**有下限也有上限**：强调阶段必定出现且至少 780ms——最短总时长保持改动前的约 1.8s（= 开始 520 + 强调 780 + 结束 500），启动慢时强调阶段自动延长（上限约 15.5s 强制揭幕）。宿主通过 DSH 公开的 index 注入接口在 index.html 里**预注入**开屏（不修改 DSH 本体），因此动画在插件 JS 包下载/执行之前就已起播，承担启动期加载占位；也可用配置项 `splash.bootInject` 关闭预注入、退回旧行为。文字默认 `DEEPSEEK HARNESS`，可在配置页修改（最长 32 字符；留空则只播地平线，亮线回到屏幕正中）。支持三档设置——`always` 每次打开页面都播放、`once` 仅下一次打开播放一次（localStorage 记录，默认）、`off` 关闭；支持点击/键盘跳过与 `prefers-reduced-motion` 降级。移动端与桌面端共用同一套阶段机与判定逻辑。
- **深浅色自适应 token**：深色模式保持合成波霓虹观感；浅色模式自动切换为浅底深字，避免白字看不清。
- **配置页快捷入口**：在侧边栏「插件」→ 点击「dsh-theme-synthwave」进入插件详情页，在配置区块提供「打开配置文件」「复制路径」按钮，快速打开或复制当前 profile 的 `config.dsh-theme-synthwave.jsonc`。
- **媒体记录可移除**：在配置页中可移除已设置的视频，并在每张图片缩略图卡片的右上角移除单张图片，改动即时写回本地配置。
- **缩略图网格 + 拖拽排序**：图片以 320px 缩略图网格展示（悬停醒目描边、顶部半透明名称叠加、右上角移除按钮），拖动缩略图即可调整轮播顺序；上传、删除、排序都会自动写回配置，并用 toast 提示结果。
- **缩略图由宿主端惰性生成**：`jimp-compact` + `webp-wasm`（纯 JS/wasm，无需系统 ffmpeg、不引入原生二进制）在「需要发送而磁盘上还没有」时于宿主端生成，缓存在 `<profile>/dsh-theme-synthwave/thumbs/`（webp，约 1–3KB/张）；SVG 原文件直接透传，avif 与远程 URL 显示占位图——打开配置页只加载缩略图，不会把全部高清原图一次性拉进浏览器。视频暂不生成缩略图（保持文字条目）。
- **编辑安全**：结构化设置修改即自动保存；配置文件原文编辑器收进默认收起的「配置文件（JSONC）」抽屉，避免误编辑，展开后仍支持「取消」撤销未保存修改；配置解析出错时自动兜底为默认配置（不改动原文件），并在界面给出提示。

## 🚀 快速开始

1. **安装插件**

   ```bash
   # 本地目录
   dsh plugin --profile web add link:<本仓库根目录>

   # Git 仓库（发布到 GitHub 后）
   dsh plugin --profile web add "git+https://github.com/<你的用户名>/dsh-theme-synthwave.git"

   # npm（发布后）
   dsh plugin --profile web add @1mlightyears/dsh-theme-synthwave
   ```

   > **Git 安装说明**：`git+` 安装拉取的是**源码**（不是构建产物），DSH/pnpm 会在安装后运行本包的 `prepare` 脚本，从 `src/` 构建出 `lib/`。pnpm ≥10 出于安全默认拒绝运行 git 依赖的 `prepare`：第一次 `add` 会失败，`dsh` 会提示把 pnpm 打印的**确切包键**复制进该 profile 的 `pnpm-workspace.yaml`，例如：
   >
   > ```yaml
   > allowBuilds:
   >   '@1mlightyears/dsh-theme-synthwave': true
   > ```
   >
   > 然后重新执行 `add` 即可。建议锁定 commit（`git+https://…git#<sha>`），确保后续推送不会悄悄改变实际运行的代码。
   >

   如果你的仓库是 monorepo 且插件在子目录中：

   ```bash
   dsh plugin --profile web add "git+https://github.com/<你的用户名>/<repo>.git#subdirectory=path/to/dsh-theme-synthwave"
   ```
2. **创建/编辑配置**

   首次打开页面时，插件会自动在当前 profile 目录生成 `config.dsh-theme-synthwave.jsonc`（使用内置默认值）。你也可以参考 [`config.dsh-theme-synthwave.example.jsonc`](./config.dsh-theme-synthwave.example.jsonc) 手动创建。配置文件位于当前 profile 目录，而不是会话工作区。
3. **准备背景素材**

   准备好图片/视频素材后，在配置界面上传（参见下方**配置**段落）。
4. **重启并刷新**

   首次安装后重启 DSH，浏览器打开页面后硬刷新即可看到效果。之后修改 `config.dsh-theme-synthwave.jsonc` 只需硬刷新页面。

## ⚙️ 配置

也可以在侧边栏「插件」管理页中点击「dsh-theme-synthwave」进入插件详情页，直接打开或复制当前 profile 的配置文件路径。（DSH 0.1.6 起插件配置经 `plugins.bundle.config` 槽位呈现在插件管理页的详情页里，取代旧版「插件配置」列表卡片与「设置 → 插件」标签页。）

![settings](settings.png)

> 截图为 v0.2.x 的「设置 → 插件」旧位置；v0.3.0 起配置表单位于侧边栏「插件」管理页的插件详情页（点击「dsh-theme-synthwave」进入）。

插件会在当前 profile 目录（通常为 `$DSH_HOME/profiles/<profile>/`）查找 `config.dsh-theme-synthwave.jsonc`；不存在时自动用内置默认值创建一份。[`config.dsh-theme-synthwave.example.jsonc`](./config.dsh-theme-synthwave.example.jsonc) 是带逐项注释的参考模板，可直接照注释修改。

在插件详情页的配置表单中可直接完成常用操作：选择/上传图片或动态背景、从「当前背景媒体」列表移除动态背景或单张图片、通过 URL / 裸文件名快速应用媒体源、设置动态背景的自动播放策略与缓存时长、一键清理所有已缓存的动态背景、设置开屏动画（播放模式与故障文字，并可「预览开屏」）。这些结构化设置均**修改后自动保存**（先写入客户端配置记录，再整体序列化经 `/save` 落盘）；配置文件原文编辑收在「配置文件（JSONC）」抽屉里，默认收起，展开后「保存」写入、「取消」撤销未保存修改。若配置文件解析失败，插件会临时套用默认配置且**不改动原文件**，并在界面提示你删除该文件让其自动重建默认配置，或参考示例文件修复。

> **移动端自动播放说明**：动态背景较大，为节省流量，移动端默认**不自动播放**（`background.video.autoplay` 默认为 `never`）。只要本机已缓存该动态背景（Cache Storage 命中；远程 HTTP 访问等非安全上下文没有 Cache Storage，此时按缓存天数内的浏览器 HTTP 缓存命中与本地加载记录判定），就会自动播放、不再消耗流量；否则页面会显示一个按钮等待用户授权——内容已在本机时为「播放背景视频（无需流量）」（例如自动播放被浏览器策略拦截的场合），未缓存时为「加载动态背景」（按需标注文件大小，远程 URL 大小未知），点击后才下载并播放。按钮拦截期间背景会先展示定格首帧（字节已就位时）或图片轮播（未配置图片时为默认气泡）兜底。

一个不带注释的精简示例：

```jsonc
{
  "textGlow": {
    "enabled": true,
    "alpha": 0.6,
    "hoverAlpha": 0.85,
    "blurEm": 0.30,
    "colors": ["#ff2a6d"],
    "hoverColors": ["#05d9e8"],
    "suppressHoverFill": true
  },
  "fontScale": 1.15,
  "splash": {
    "mode": "once",
    "text": "DEEPSEEK HARNESS"
  },
  "background": {
    "baseAlpha": 0.5,
    "blur": 2,
    "defaultEffect": 1,
    "video": {
      "path": "background.mp4",
      "loop": true,
      "muted": true,
      "objectFit": "cover",
      "autoplay": "never",
      "cacheDays": 30
    },
    "images": {
      "paths": ["background.jpg"],
      "alpha": 0.85,
      "intervalMs": 60000,
      "order": "sequential"
    }
  }
}
```

保存语义：浏览器端维护一份「配置记录对象」，插件加载时先创建（此时保存锁定），拿到 `GET /synthwave-theme-config` 的 `config` 记录后灌入并解锁；此后所有配置项修改都先改记录、再整体序列化经 `POST /synthwave-theme-config/save` 写回。配置页编辑器的「保存」同样是先把文本反序列化进记录，再走同一条路径。因此配置文件保存后是标准 JSON（**原有注释不再保留**）；阅读带注释的版本请参考 [`config.dsh-theme-synthwave.example.jsonc`](./config.dsh-theme-synthwave.example.jsonc)。媒体上传/移除/排序仍由宿主端点直接落盘，成功后浏览器端会重新灌入记录。

修改 `config.dsh-theme-synthwave.jsonc` 后，浏览器硬刷新页面即可重新拉取配置；安装/卸载插件本身才需要重启 DSH。

## 🔌 服务端点

| 路径                                    | 说明                                                         |
| --------------------------------------- | ------------------------------------------------------------ |
| `GET /synthwave-theme-config`         | 返回解析后的配置：`config` 为原始配置项形状的完整记录（浏览器端记录对象的数据源），另有派生媒体信息与 `configIssues`。 |
| `GET /synthwave-theme-config/raw`     | 返回配置文件路径与原文（配置页编辑器的初始展示）。 |
| `POST /synthwave-theme-config/save`   | **统一配置写入口**：body 为 `{ raw }`，`raw` 是客户端「配置记录对象」序列化后的文本；写入后按新配置清理不再引用的媒体文件。所有配置项保存（开屏、动态背景选项、媒体源、编辑器保存）都走这里。 |
| `POST /synthwave-theme-config/open`   | 使用系统默认方式打开当前 profile 的配置文件。                |
| `POST /synthwave-theme-config/remove` | 媒体操作：移除动态背景记录，或从图片列表中移除指定图片，并写回配置。 |
| `POST /synthwave-theme-config/reorder` | 媒体操作：重排图片轮播顺序并写回配置。 |
| `GET /synthwave-theme-media/<文件名>` | 读取并返回背景图片/动态背景字节（上限 512MB，按缓存天数带 `Cache-Control`）。 |

## ❓ 常见问题

- **背景媒体没有显示**：确认 `config.dsh-theme-synthwave.jsonc` 位于当前 profile 目录、媒体路径可解析，并已硬刷新页面。相关参数说明见 [`config.dsh-theme-synthwave.example.jsonc`](./config.dsh-theme-synthwave.example.jsonc)。若配置了视频：视频等待加载（按钮）或获取失败期间会自动展示图片轮播（未配置图片时为默认气泡）兜底，视频播放后被覆盖。
- **视频没有声音**：背景视频默认静音，这是浏览器自动播放策略的预期行为；详见 `config.dsh-theme-synthwave.example.jsonc` 中的 `video.muted` 注释。
- **移动端动态背景不自动播放**：这是为节省流量的刻意设计（见上文的“移动端自动播放说明”）。点按「加载动态背景」按钮即可播放；本机已有缓存时会自动播放。
- **如何清理缓存的动态背景**：在配置页的「动态背景选项」中点击「清理所有缓存动态背景」，会删除浏览器本地的动态背景缓存并提示已清理的数量与总大小。
- **开屏动画没有出现**：`splash.mode` 为 `off` 时不会显示；若配置了 `splash.bootInject: false` 则宿主不预注入，只在插件激活后才可能播放（旧行为）。`once`（默认）用浏览器 localStorage 记录“已经播过”，可在配置页把开屏效果重新选成「启用一次」并保存（会清掉本机记录），或选择「启用」每次打开都播；也可在配置页点「预览开屏」立即查看。移动端与桌面端判定一致。
- **开屏文字怎么改 / 怎么关**：在配置页「开屏动画 → 文字」里直接改（修改后自动保存），或改配置文件的 `splash.text`；最长 32 个字符。留空字符串则**不显示文字**，霓虹线回到屏幕正中（即原来的纯地平线构图）。
- **每次开屏的故障节奏/副横条都不一样**：这是刻意设计——强调阶段内按随机间隔（0.3–1.0s）触发文字故障脉冲，每次的位移/切片/色散/时长随机；屏幕底部 0–30vh 的副光条则是独立的慢速环境循环（周期 5–9s、上下浮动距离/位置/色号/强度随机，进入强调阶段时随机一次），与 glitch 互不干扰。效果只追求“每次不同”，不提供复现参数。
- **开屏动画为什么有时很长 / 总时长不固定**：强调阶段是「加载占位填充段」——它的长度由主界面何时可以键入决定，但有下限：即使启动很快也会播满最短强调时长，**最短总时长约 1.8s**（与改动前一致）；启动慢时强调阶段自动延长，为防止异常情况卡死，从起播起约 15s 会强制进入结束阶段。另外可以随时点击画面 / 按 `Esc` / `Space` / `Enter` 跳过（200ms 快速淡出）。
- **开屏动画能跳过吗**：可以，点击画面或按 `Esc` / `Space` / `Enter` 即跳过（200ms 快速淡出）。系统开启「减少动态效果」时不会播放坠落/爆闪/故障位移，只保留静态地平线 + 静态文字；进入结束阶段的时机同样是“主界面就绪（或上限到点）”。
- **保存后配置文件里的注释去哪了**：现在保存以「配置记录对象」序列化为准（标准 JSON），注释会在保存后消失；需要带注释的模板请查看示例配置文件。若希望保留注释，可改为宿主端按字段合并写入的方案。

## 📁 项目结构

```
.
├── src/
│   ├── host/
│   │   ├── index.ts          # host 端：读取配置、服务媒体与配置端点、开屏预注入监听
│   │   └── splashBoot.ts     # 开屏预注入：同步读配置 + 生成 global/style/gate/html/boot 注入行
│   ├── shared/
│   │   ├── splash.ts         # 开屏文字默认值/上限/归一化（host 与 client 共用）
│   │   ├── splashScene.ts    # 三阶段常量、场景模板、跨层协议键（host 与 client 共用）
│   │   ├── splashCss.ts      # 三阶段 CSS（开始一次性编排 / 强调持续态与脉冲 / 结束淡出）
│   │   ├── splashGate.ts     # 三档播放门控语义 + head 门控脚本生成（localStorage 唯一来源）
│   │   ├── splashBootScript.ts # body 阶段机脚本生成（开始→强调→结束、glitch 调度、就绪 API）
│   │   ├── glitchPulse.ts    # 单次故障脉冲随机参数 + CSS 变量应用
│   │   └── accentPlan.ts     # 副横条（软光带/环状波）随机计划采样
│   └── client/
│       ├── index.ts          # client 端：开屏优先挂载 + token / glow / 背景 / 字号缩放
│       ├── splash.ts         # 开屏控制器：接管宿主预注入实例 / 浏览器端兜底、三阶段机、跳过与降级
│       ├── handshake.ts      # 就绪判定：外壳挂载 + 可键入表面 + 本插件样式注入 + 上限
│       └── ConfigForm.ts     # 配置表单：打开/复制配置文件、媒体管理、开屏设置与编辑器
├── lib/                      # 构建产物（勿手改）
│   ├── index.js
│   └── client.js
├── build/                    # vendored DSH client-bundle 构建 preset
├── cordis.patch.yml          # bundle 补丁
├── tsdown.config.ts          # tsdown 构建入口
├── config.dsh-theme-synthwave.example.jsonc  # 配置模板
└── package.json
```

## 🛠️ 开发

```bash
pnpm install   # 同时会触发 prepare 脚本自动构建 lib/
pnpm build     # tsdown → lib/index.js + lib/client.js
```

构建产物输出到 `lib/`，发布前无需手动修改 `lib/` 内容。
开屏三阶段的离线演示：`node design/build-splash-demo.mjs` 生成 `design/splash-phase-demo.html`，浏览器直接打开即可（不安装、不重启 DSH；`?ready=800` 可改模拟主界面就绪时刻，`?ready=none` 观察 15s 上限）。
注意：host 端代码在 DSH 进程启动时加载，修改后需要重启 `dsh --profile web` 进程；仅刷新浏览器只会重载 client 端。

## 📄 License

[Apache-2.0](./LICENSE)

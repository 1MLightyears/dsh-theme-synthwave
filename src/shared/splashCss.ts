// 开屏动画「Horizon Glow · 极光扫描 + Glitch Pulse · 故障脉冲」的三阶段样式文本。
//
// 三阶段模型（design/splash-loading-placeholder.md）：
//   .dsh-hg--start    开始阶段（固定 START_MS）：落黑/点火（0–100ms）→ 主光条自上而下
//                      扫过可见区域（100–520ms）→ 落地爆闪（520ms）。所有开始阶段动画
//                      只在本类下运行一次；进入强调阶段后本类保留，动画以 fill-mode
//                      forward 定格，绝不重播。
//   .dsh-hg--emphasis 强调阶段（不定长）：文字保持稳定可读、地平线点亮并呼吸、
//                      扫描线脉动、落地余波（波纹/环）一次性；glitch 由 JS 按随机
//                      间隔给 .dsh-hg-glitch 加 .dsh-hg--pulse 类触发。
//   .dsh-hg--ending   结束阶段（固定 END_MS）：整个覆盖层 500ms 淡出，随后移除。
//
// 所有运动仍是纯 CSS 动画（合成器驱动）；JS 只负责阶段切换、glitch 事件调度与跳过。
// 本模块无 DOM 依赖，宿主预注入与浏览器端兜底/预览共用。
//
// 调试：开始阶段可加 .dsh-hg--still 并设 --dsh-hg-seek，把一次性动画暂停在对应帧；
// 强调阶段由事件驱动，不提供统一 seek。

import { END_MS, START_MS } from './splashScene.ts'

/** 毫秒 → 开始阶段百分比（保留 3 位小数）。 */
function startPct(ms: number): string {
  const clamped = Math.max(0, Math.min(START_MS, ms))
  const value = Math.round((clamped / START_MS) * 100000) / 1000
  return value + '%'
}

/** 生成开始阶段文字聚合 keyframes（复用旧版聚合节拍，时长改为 START_MS）。 */
function buildTextAssembleKeyframes(): string {
  const hidden = 'opacity:0; transform:translate3d(0,0,0); clip-path:inset(50% 0 50% 0)'
  const settled = 'opacity:1; transform:translate3d(0,0,0); clip-path:inset(0 0 0 0)'
  const frames: string[] = []
  frames.push('  ' + startPct(0) + ' { ' + hidden + ' }')
  // 聚合前的两次极短噪点闪现：像信号在调谐，先漏出两帧残影。
  frames.push('  ' + startPct(118) + ' { opacity:.32; transform:translate3d(4px,0,0); clip-path:inset(47% 0 49% 0) }')
  frames.push('  ' + startPct(156) + ' { ' + hidden + ' }')
  frames.push('  ' + startPct(238) + ' { opacity:.5; transform:translate3d(-5px,0,0); clip-path:inset(44% 0 46% 0) }')
  frames.push('  ' + startPct(276) + ' { ' + hidden + ' }')
  // 聚合：从中间一条缝向上下剥开，每步带一点横向错位（steps(1,end) 保持跳变而非补间）。
  frames.push('  ' + startPct(300) + ' { ' + hidden + ' }')
  frames.push('  ' + startPct(322) + ' { opacity:.42; transform:translate3d(-6px,0,0); clip-path:inset(45% 0 47% 0) }')
  frames.push('  ' + startPct(366) + ' { opacity:.6; transform:translate3d(5px,0,0); clip-path:inset(37% 0 39% 0) }')
  frames.push('  ' + startPct(410) + ' { opacity:.78; transform:translate3d(-3px,0,0); clip-path:inset(27% 0 30% 0) }')
  frames.push('  ' + startPct(454) + ' { opacity:.92; transform:translate3d(2px,0,0); clip-path:inset(15% 0 17% 0) }')
  frames.push('  ' + startPct(START_MS) + ' { ' + settled + ' }')
  return '@keyframes dshHgTextAssemble {\n' + frames.join('\n') + '\n}'
}

/**
 * 生成开屏动画的全部 CSS。
 * 副光条与 glitch 脉冲都是"固定骨架 + CSS 变量"，随机参数在强调阶段事件触发时由 JS 写入，
 * 因此本函数不需要任何随机计划入参，宿主每趟渲染的输出可稳定复用。
 */
export function buildSplashCss(): string {
  return (
    `
/* ==========================================================================
   Horizon Glow · 极光扫描 — DSH synthwave 主题开屏动画（三阶段）
   ========================================================================== */

.dsh-hg {
  /* —— 调色板（与主题 token 对齐） —— */
  --dsh-hg-cyan: 5, 217, 232;
  --dsh-hg-pink: 255, 42, 109;
  --dsh-hg-violet: 138, 75, 255;
  --dsh-hg-ink: #0d0221;
  --dsh-hg-text: #f4f0ff;

  /* —— 开始阶段时间轴（固定） —— */
  --dsh-hg-start-ms: ${START_MS}ms;
  --dsh-hg-end-ms: ${END_MS}ms;
  --dsh-hg-fall-at: 100ms;
  --dsh-hg-fall-dur: 420ms;
  --dsh-hg-impact: calc(var(--dsh-hg-fall-at) + var(--dsh-hg-fall-dur));
  --dsh-hg-landing: 50vh;
  --dsh-hg-text-gap: 5vh;
  --dsh-hg-seek: 0s;

  /* —— glitch 脉冲参数默认值（JS 每次演出前覆盖） —— */
  --dsh-hg-pulse-x: 0px;
  --dsh-hg-pulse-y: 0px;
  --dsh-hg-pulse-skew: 0deg;
  --dsh-hg-pulse-split: 0px;
  --dsh-hg-pulse-split-y: 0px;
  --dsh-hg-pulse-dur: 220ms;
  --dsh-hg-pulse-slice-a: 0%;
  --dsh-hg-pulse-slice-b: 0%;

  position: fixed;
  inset: 0;
  z-index: 2147483640;
  overflow: hidden;
  visibility: hidden;
  pointer-events: auto;
  contain: layout paint;
  isolation: isolate;
  -webkit-tap-highlight-color: transparent;
}

/* 有开屏文字时：地平线从 50vh 下移到 53vh、文字坐在线上方，两者都让开 50vh 正中；
   文字为空时 JS 不加本 class，--dsh-hg-landing 回到 50vh，即原有构图。 */
.dsh-hg--with-text {
  --dsh-hg-landing: 53vh;
}

/* 阶段门控：预注入实例先隐藏（避免 off 也闪一帧），进入开始阶段后可见。 */
.dsh-hg--boot-pending { visibility: hidden; }
.dsh-hg--wait,
.dsh-hg--start,
.dsh-hg--emphasis,
.dsh-hg--ending { visibility: visible; }

/* 旧版"等待配置返回"的遮罩态（仅客户端兜底路径使用）。 */
.dsh-hg--wait .dsh-hg-veil { opacity: 1; }
.dsh-hg--wait .dsh-hg-skip { display: none; }

/* 开始阶段的一次性动画层：所有 .dsh-hg-a 只在本类下播放一次。 */
.dsh-hg--start .dsh-hg-a {
  animation-name: var(--dsh-hg-anim);
  animation-duration: var(--dsh-hg-dur, var(--dsh-hg-start-ms));
  animation-timing-function: var(--dsh-hg-ease, cubic-bezier(0.22, 0.61, 0.36, 1));
  animation-delay: calc(var(--dsh-hg-at, 0s) - var(--dsh-hg-seek));
  animation-fill-mode: both;
  animation-iteration-count: 1;
  animation-play-state: running;
  backface-visibility: hidden;
}

/* 定格模式（只对开始阶段的一次性动画有意义）。 */
.dsh-hg--start.dsh-hg--still .dsh-hg-a { animation-play-state: paused; }

/* ==========================================================================
   全屏氛围层
   ========================================================================== */

.dsh-hg-layer { position: absolute; inset: 0; pointer-events: none; }

/* 夜幕：开始 + 强调阶段全程不透明；结束阶段随整个覆盖层一起淡出。 */
.dsh-hg-veil {
  opacity: 1;
  background-color: #06020f;
  background-image:
    radial-gradient(ellipse 110% 46% at 50% 56%, rgba(82, 28, 132, 0.28), rgba(6, 2, 15, 0) 72%),
    radial-gradient(ellipse 92% 58% at 50% 108%, rgba(var(--dsh-hg-pink), 0.12), rgba(6, 2, 15, 0) 70%),
    radial-gradient(ellipse 60% 44% at 16% -8%, rgba(var(--dsh-hg-cyan), 0.07), rgba(6, 2, 15, 0) 70%);
}

/* 极光雾：落地后渗出，强调阶段保持，结束阶段淡出。 */
.dsh-hg-haze {
  --dsh-hg-anim: dshHgHazeIn;
  --dsh-hg-dur: 600ms;
  --dsh-hg-at: var(--dsh-hg-impact);
  opacity: 0;
  background:
    radial-gradient(ellipse 55% 26% at 50% 50%, rgba(var(--dsh-hg-cyan), 0.16), transparent 70%),
    radial-gradient(ellipse 66% 22% at 50% 56%, rgba(var(--dsh-hg-pink), 0.2), transparent 72%),
    radial-gradient(ellipse 90% 46% at 50% 104%, rgba(var(--dsh-hg-violet), 0.16), transparent 70%);
}

/* CRT 扫描线：开始阶段静止，强调阶段脉动。 */
.dsh-hg-scanlines {
  opacity: 0.28;
  background: repeating-linear-gradient(
    to bottom,
    rgba(255, 255, 255, 0) 0px,
    rgba(255, 255, 255, 0) 2px,
    rgba(255, 255, 255, 0.05) 3px,
    rgba(255, 255, 255, 0) 4px
  );
}

/* 暗角：压住四角，让视线聚焦地平线。 */
.dsh-hg-vignette {
  background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0) 55%, rgba(6, 2, 20, 0.6) 100%);
}

/* 舞台：落地瞬间的整屏一帧闪动。 */
.dsh-hg-stage {
  --dsh-hg-anim: dshHgStage;
  --dsh-hg-dur: 620ms;
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/* ==========================================================================
   地平线：开始阶段坠落 → 落地；强调阶段保持点亮
   ========================================================================== */

/* 落地全屏闪：一帧压亮整个画面，给"硬着陆"一个明确的力反馈。 */
.dsh-hg-impact {
  --dsh-hg-anim: dshHgImpact;
  --dsh-hg-dur: 300ms;
  --dsh-hg-at: var(--dsh-hg-impact);
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse 72% 44% at 50% var(--dsh-hg-landing),
    rgba(255, 255, 255, 0.42) 0%,
    rgba(255, 216, 232, 0.24) 26%,
    rgba(var(--dsh-hg-pink), 0.14) 48%,
    transparent 72%
  );
  mix-blend-mode: screen;
  opacity: 0;
}

/* 落地一震：3px 的极短纵向抖动，只在撞击后 0.2s 内发生。 */
.dsh-hg--start .dsh-hg-horizon {
  animation: dshHgJolt 220ms cubic-bezier(0.3, 0.7, 0.3, 1) calc(var(--dsh-hg-impact) - var(--dsh-hg-seek)) both;
}
.dsh-hg--start.dsh-hg--still .dsh-hg-horizon { animation-play-state: paused; }

/* 地平线坐标系：top:50% 处就是霓虹线最终停住的中线。 */
.dsh-hg-horizon {
  position: absolute;
  left: 0;
  right: 0;
  top: var(--dsh-hg-landing);
  height: 0;
  pointer-events: none;
}

/* 坠落包裹层：从视口顶部（translateY(-50vh)）落到 0。 */
.dsh-hg-fall {
  --dsh-hg-anim: dshHgFall;
  --dsh-hg-dur: var(--dsh-hg-fall-dur);
  --dsh-hg-at: var(--dsh-hg-fall-at);
  --dsh-hg-ease: cubic-bezier(0.45, 0.02, 0.9, 0.4); /* 加速下坠，硬着陆 */
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 0;
  will-change: transform;
}

/* 子层各自声明 --dsh-hg-at（自定义属性会继承，这里显式复位，避免 line/bloom 误用坠落延迟）。 */
.dsh-hg-fall > * { --dsh-hg-at: 0s; }

/* 激光切割轨迹：线尾后方向上的余晖。 */
.dsh-hg-trail {
  --dsh-hg-anim: dshHgTrail;
  --dsh-hg-dur: calc(var(--dsh-hg-fall-dur) + 60ms);
  --dsh-hg-at: calc(var(--dsh-hg-fall-at) - 40ms);
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 22vh;
  transform-origin: 50% 100%;
  background: linear-gradient(
    to top,
    rgba(var(--dsh-hg-cyan), 0.5) 0%,
    rgba(190, 251, 255, 0.2) 22%,
    rgba(var(--dsh-hg-violet), 0.08) 55%,
    rgba(var(--dsh-hg-violet), 0) 100%
  );
  filter: blur(9px);
  opacity: 0;
}

/* 顶部点火：坠落前在视口上缘亮一下，像激光刀被点燃。 */
.dsh-hg-ignite {
  --dsh-hg-anim: dshHgIgnite;
  --dsh-hg-dur: 260ms;
  --dsh-hg-at: 10ms;
  position: absolute;
  left: 50%;
  top: 0;
  width: 70vw;
  height: 12vh;
  transform: translate(-50%, -50%);
  background: radial-gradient(
    ellipse 60% 50% at 50% 50%,
    rgba(255, 255, 255, 0.9) 0%,
    rgba(190, 251, 255, 0.55) 22%,
    rgba(var(--dsh-hg-cyan), 0.28) 46%,
    rgba(var(--dsh-hg-pink), 0.12) 66%,
    transparent 78%
  );
  filter: blur(4px);
  opacity: 0;
}

/* 主线：白热芯 + 青→品红极光渐变，横跨整屏。 */
.dsh-hg-line {
  --dsh-hg-anim: dshHgLineIn;
  --dsh-hg-dur: var(--dsh-hg-start-ms);
  position: absolute;
  left: 0;
  right: 0;
  top: -1px;
  height: 2px;
  background: linear-gradient(
    90deg,
    rgba(var(--dsh-hg-cyan), 0) 0%,
    rgba(var(--dsh-hg-cyan), 0.55) 5%,
    rgba(var(--dsh-hg-cyan), 0.95) 15%,
    #bffaff 34%,
    #ffffff 50%,
    #ffd8e8 66%,
    rgba(var(--dsh-hg-pink), 0.95) 85%,
    rgba(var(--dsh-hg-pink), 0.5) 95%,
    rgba(var(--dsh-hg-pink), 0) 100%
  );
  box-shadow:
    0 0 3px rgba(255, 255, 255, 0.9),
    0 0 12px rgba(var(--dsh-hg-cyan), 0.9),
    0 0 34px rgba(var(--dsh-hg-pink), 0.6),
    0 0 90px rgba(var(--dsh-hg-violet), 0.35);
  opacity: 0;
  will-change: opacity;
}

/* 落地白热闪：粗一点、纯白，只在撞击瞬间出现。 */
.dsh-hg-hot {
  --dsh-hg-anim: dshHgHot;
  --dsh-hg-dur: 280ms;
  --dsh-hg-at: var(--dsh-hg-impact);
  position: absolute;
  left: 0;
  right: 0;
  top: -3px;
  height: 6px;
  background: linear-gradient(
    90deg,
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, 0.55) 12%,
    rgba(255, 255, 255, 0.95) 34%,
    #ffffff 50%,
    rgba(255, 255, 255, 0.95) 66%,
    rgba(255, 255, 255, 0.55) 88%,
    rgba(255, 255, 255, 0) 100%
  );
  box-shadow:
    0 0 18px rgba(255, 255, 255, 0.95),
    0 0 48px rgba(var(--dsh-hg-pink), 0.8),
    0 0 120px rgba(var(--dsh-hg-cyan), 0.5);
  opacity: 0;
}

/* 落地后环绕主线的横向光团：炸开后保持低亮度余辉，强调阶段不再变化。 */
.dsh-hg-bloom {
  --dsh-hg-anim: dshHgBloomIn;
  --dsh-hg-dur: 600ms;
  --dsh-hg-at: var(--dsh-hg-impact);
  position: absolute;
  left: -10%;
  right: -10%;
  top: 50%;
  height: 22vh;
  transform: translateY(-50%);
  background: radial-gradient(
    ellipse 50% 50% at 50% 50%,
    rgba(255, 255, 255, 0.22) 0%,
    rgba(var(--dsh-hg-pink), 0.26) 28%,
    rgba(var(--dsh-hg-violet), 0.14) 56%,
    rgba(var(--dsh-hg-violet), 0) 78%
  );
  filter: blur(18px);
  opacity: 0;
}

/* 撞击闪光：中心白热、四周青品红扩散。 */
.dsh-hg-flash {
  --dsh-hg-anim: dshHgFlash;
  --dsh-hg-dur: 560ms;
  --dsh-hg-at: var(--dsh-hg-impact);
  position: absolute;
  left: 50%;
  top: 0;
  width: 100vw;
  height: 24vh;
  transform: translate(-50%, -50%);
  background: radial-gradient(
    ellipse 52% 100% at 50% 50%,
    rgba(255, 255, 255, 0.72) 0%,
    rgba(255, 214, 230, 0.42) 20%,
    rgba(var(--dsh-hg-pink), 0.22) 44%,
    transparent 72%
  );
  filter: blur(7px);
  opacity: 0;
}

/* ==========================================================================
   强调阶段：持续态（地平线呼吸 + 扫描线脉动）
   ========================================================================== */

.dsh-hg--emphasis .dsh-hg-line {
  animation: dshHgLineBreath 2.8s ease-in-out infinite;
  opacity: 1;
}

.dsh-hg--emphasis .dsh-hg-scanlines {
  animation: dshHgScanPulse 3.4s ease-in-out infinite;
}

/* ==========================================================================
   落地余波：强调阶段开始时一次性播放（副横条随机计划见 accentPlan.ts）
   ========================================================================== */

.dsh-hg-ripples {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 64vh;
  overflow: hidden;
  pointer-events: none;
}

.dsh-hg-ripple {
  --dsh-hg-anim: dshHgRipple;
  --dsh-hg-dur: 780ms;
  --dsh-hg-rc: var(--dsh-hg-cyan);
  --dsh-hg-rip-y0: -1vh;
  --dsh-hg-rip-ypeak: 0.5vh;
  --dsh-hg-rip-y1: 26vh;
  --dsh-hg-rip-peak: 0.78;
  --dsh-hg-rip-mid: 0.3;
  --dsh-hg-rip-h: 17vh;
  --dsh-hg-rip-blur: 3.5px;
  position: absolute;
  left: -8%;
  right: -8%;
  top: 0;
  height: var(--dsh-hg-rip-h);
  transform-origin: 50% 0;
  background: linear-gradient(
    to bottom,
    rgba(var(--dsh-hg-rc), 0) 0%,
    rgba(var(--dsh-hg-rc), 0.04) 18%,
    rgba(var(--dsh-hg-rc), 0.26) 38%,
    rgba(255, 255, 255, 0.3) 49%,
    rgba(var(--dsh-hg-rc), 0.24) 60%,
    rgba(var(--dsh-hg-rc), 0.04) 82%,
    rgba(var(--dsh-hg-rc), 0) 100%
  );
  filter: blur(var(--dsh-hg-rip-blur));
  mix-blend-mode: screen;
  opacity: 0;
}

/* 第二条是真正的环状涟漪：半个椭圆环从地平线向下扩开。 */
.dsh-hg-ripple--2 {
  --dsh-hg-anim: dshHgRing;
  --dsh-hg-rc: var(--dsh-hg-pink);
  --dsh-hg-ring-top: -17vh;
  --dsh-hg-ring-drift: 7vh;
  --dsh-hg-ring-peak: 0.72;
  left: 50%;
  right: auto;
  top: var(--dsh-hg-ring-top);
  width: 180vw;
  height: 34vh;
  margin-left: -90vw;
  transform-origin: 50% 50%;
  background: none;
  border: 1.5px solid rgba(var(--dsh-hg-rc), 0.62);
  border-radius: 50%;
  filter: blur(2.5px);
  box-shadow:
    0 0 26px rgba(var(--dsh-hg-rc), 0.25),
    inset 0 0 26px rgba(var(--dsh-hg-rc), 0.18);
}

.dsh-hg-ripple--3 {
  --dsh-hg-rc: 190, 251, 255;
}

/* ==========================================================================
   环境浮动副光条（强调阶段持续）
   --------------------------------------------------------------------------
   屏幕底部 0–30vh 的容器内，几条软光带以 CSS 无限循环缓慢上下浮动 + 淡入淡出。
   JS 只在进入强调阶段时写一次随机参数（尺寸/位置/颜色/周期/相位），之后不再参与调度。
   ========================================================================== */

.dsh-hg-ambient {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: var(--dsh-hg-ambient-h, 30vh);
  overflow: hidden;
  pointer-events: none;
  opacity: 0;
  transition: opacity 700ms ease;
}

.dsh-hg--ambient .dsh-hg-ambient { opacity: 1; }

.dsh-hg-ambient__band {
  --dsh-hg-amb-y: 4vh;
  --dsh-hg-amb-h: 12vh;
  --dsh-hg-amb-blur: 6px;
  --dsh-hg-amb-peak: 0.24;
  --dsh-hg-amb-drift: 5vh;
  --dsh-hg-amb-dur: 7s;
  --dsh-hg-amb-delay: 0s;
  --dsh-hg-amb-rc: var(--dsh-hg-cyan);
  position: absolute;
  left: -8%;
  right: -8%;
  bottom: var(--dsh-hg-amb-y);
  height: var(--dsh-hg-amb-h);
  background: linear-gradient(
    to bottom,
    rgba(var(--dsh-hg-amb-rc), 0) 0%,
    rgba(var(--dsh-hg-amb-rc), 0.05) 18%,
    rgba(255, 255, 255, 0.10) 48%,
    rgba(var(--dsh-hg-amb-rc), 0.05) 80%,
    rgba(var(--dsh-hg-amb-rc), 0) 100%
  );
  filter: blur(var(--dsh-hg-amb-blur));
  mix-blend-mode: screen;
  opacity: 0;
  will-change: transform, opacity;
}

.dsh-hg--ambient .dsh-hg-ambient__band {
  animation: dshHgAmbientFloat var(--dsh-hg-amb-dur) ease-in-out var(--dsh-hg-amb-delay) infinite;
}

/* 开场落地余波（一次性）：软光带 + 环状波，进入强调阶段时播放一次。 */
.dsh-hg--accent .dsh-hg-ripple {
  animation-name: var(--dsh-hg-anim);
  animation-duration: var(--dsh-hg-dur, 560ms);
  animation-delay: var(--dsh-hg-at, 0ms);
  animation-timing-function: var(--dsh-hg-ease, cubic-bezier(0.22, 0.61, 0.36, 1));
  animation-fill-mode: both;
  animation-iteration-count: 1;
}

/* ==========================================================================
   跳过按钮
   ========================================================================== */

.dsh-hg-skip {
  --dsh-hg-anim: dshHgSkipIn;
  --dsh-hg-dur: 400ms;
  --dsh-hg-at: 380ms;
  position: absolute;
  right: calc(clamp(16px, 3vw, 40px) + env(safe-area-inset-right, 0px));
  bottom: calc(clamp(16px, 3.5vh, 34px) + env(safe-area-inset-bottom, 0px));
  touch-action: manipulation;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 16px;
  border: 1px solid rgba(var(--dsh-hg-pink), 0.42);
  border-radius: 999px;
  background: rgba(13, 2, 33, 0.42);
  color: rgba(244, 240, 255, 0.66);
  font: 500 12px/1 ui-monospace, "SFMono-Regular", "Cascadia Mono", Consolas, monospace;
  letter-spacing: 0.22em;
  cursor: pointer;
  pointer-events: auto;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  opacity: 0;
}

.dsh-hg-skip span {
  color: rgba(244, 240, 255, 0.34);
  font-size: 10px;
  letter-spacing: 0.16em;
}

.dsh-hg-skip:hover,
.dsh-hg-skip:focus-visible {
  border-color: rgba(var(--dsh-hg-pink), 0.95);
  color: #fff;
  box-shadow: 0 0 16px rgba(var(--dsh-hg-pink), 0.45);
  outline: none;
}

/* ==========================================================================
   故障脉冲文字「Glitch Pulse」
   ========================================================================== */

/* 文字为空时整层不渲染（JS 不加 .dsh-hg--with-text），亮线也回到正中。 */
.dsh-hg:not(.dsh-hg--with-text) .dsh-hg-glitch { display: none; }

.dsh-hg-glitch {
  position: absolute;
  left: 0;
  right: 0;
  /* 文字底边 = 地平线落点 - 间距：有文字时 53vh - 5vh = 48vh，正好让开 50vh 正中。 */
  bottom: calc(100% - var(--dsh-hg-landing) + var(--dsh-hg-text-gap));
  text-align: center;
  font: 600 clamp(13px, 1.5vw, 18px)/1.1 ui-monospace, "SFMono-Regular", "Cascadia Mono", Consolas, monospace;
  color: var(--dsh-hg-text);
  letter-spacing: 0.32em;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  will-change: transform, opacity;
}

/* 文字行本身：负 margin 抵消末字符字距，保证视觉居中。 */
.dsh-hg-glitch__line {
  position: relative;
  display: inline-block;
  margin-right: -0.32em;
}

.dsh-hg-glitch__base {
  position: relative;
  text-shadow:
    0 1px 2px rgba(6, 2, 15, 0.9),
    0 0 0.5em rgba(var(--dsh-hg-cyan), 0.5),
    0 0 1.2em rgba(var(--dsh-hg-pink), 0.32);
}

/* 青 / 品红通道副本：mix-blend-mode: screen 只让错位的边缘透出颜色，白色本体清晰可读。
   稳定态保留不足 1px 的色散：有屏幕色差的合成波味，又不至于让文字发虚。 */
.dsh-hg-glitch__rgb {
  position: absolute;
  inset: 0;
  mix-blend-mode: screen;
  will-change: transform, opacity;
  opacity: 0.82;
}

.dsh-hg-glitch__rgb--pink { color: rgb(var(--dsh-hg-pink)); transform: translate3d(0.7px, 0, 0); }
.dsh-hg-glitch__rgb--cyan { color: rgb(var(--dsh-hg-cyan)); transform: translate3d(-0.7px, 0, 0); }

/* 开始阶段：文字聚合（只播放一次，步骤函数保持"跳变"而非补间）。 */
.dsh-hg--start .dsh-hg-glitch {
  animation: dshHgTextAssemble var(--dsh-hg-start-ms) steps(1, end) var(--dsh-hg-seek) both;
}

/* glitch 脉冲：每次演出前 JS 重写变量并重启 .dsh-hg--pulse 类。 */
.dsh-hg--pulse .dsh-hg-glitch__base {
  animation: dshHgPulseBase var(--dsh-hg-pulse-dur) steps(1, end) 0s both;
}

.dsh-hg--pulse .dsh-hg-glitch__rgb--pink {
  animation: dshHgPulsePink var(--dsh-hg-pulse-dur) steps(1, end) 0s both;
}

.dsh-hg--pulse .dsh-hg-glitch__rgb--cyan {
  animation: dshHgPulseCyan var(--dsh-hg-pulse-dur) steps(1, end) 0s both;
}

/* ==========================================================================
   结束阶段：所有可见元素整体淡出（固定 END_MS），随后移除
   ========================================================================== */

.dsh-hg--ending {
  opacity: 0;
  transition: opacity var(--dsh-hg-end-ms, 500ms) ease;
  pointer-events: none;
}

/* 跳过是快速淡出变体。 */
.dsh-hg--ending.dsh-hg--skip { --dsh-hg-end-ms: 200ms; }

/* 淡出期间暂停所有动画，省电且避免"边淡边跳"。 */
.dsh-hg--ending * { animation-play-state: paused; }

/* ==========================================================================
   降级：prefers-reduced-motion 时只做静态地平线的淡入淡出（JS 加 .dsh-hg--reduce）
   ========================================================================== */

.dsh-hg.dsh-hg--reduce .dsh-hg-a,
.dsh-hg.dsh-hg--reduce .dsh-hg-glitch,
.dsh-hg.dsh-hg--reduce .dsh-hg-horizon,
.dsh-hg.dsh-hg--reduce .dsh-hg-ripple {
  animation: none;
}

.dsh-hg.dsh-hg--reduce .dsh-hg-veil { opacity: 0.94; }
.dsh-hg.dsh-hg--reduce .dsh-hg-line { opacity: 1; }
.dsh-hg.dsh-hg--reduce .dsh-hg-bloom { opacity: 0.8; }
.dsh-hg.dsh-hg--reduce .dsh-hg-haze { opacity: 0.7; }
.dsh-hg.dsh-hg--reduce .dsh-hg-glitch { opacity: 0.92; }
.dsh-hg.dsh-hg--reduce .dsh-hg-glitch__rgb { display: none; }
.dsh-hg.dsh-hg--reduce .dsh-hg-skip { display: none; }
.dsh-hg.dsh-hg--reduce .dsh-hg-ambient { display: none; }
.dsh-hg.dsh-hg--reduce .dsh-hg-ripple { opacity: 0; }

/* ==========================================================================
   开始阶段 Keyframes
   ========================================================================== */

/* 坠落：从视口上缘到落点（有文字时 53vh，无文字时 50vh 正中）。 */
@keyframes dshHgFall {
  0% { transform: translateY(calc(-1 * var(--dsh-hg-landing))); }
  100% { transform: translateY(0); }
}

/* 切割轨迹：随下落加速变亮、拉长，落地瞬间烧掉。 */
@keyframes dshHgTrail {
  0% { opacity: 0; transform: scaleY(0.15); }
  58% { opacity: 0.8; transform: scaleY(1); }
  86% { opacity: 0.95; }
  100% { opacity: 0; transform: scaleY(1.04); }
}

/* 顶部点火。 */
@keyframes dshHgIgnite {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.4, 0.3); }
  28% { opacity: 0.95; }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.1, 0.9); }
}

/* 主线：开始阶段淡入并保持点亮（之后由强调阶段的呼吸动画接管）。 */
@keyframes dshHgLineIn {
  0% { opacity: 0; }
  3% { opacity: 0.9; }
  27% { opacity: 1; }
  100% { opacity: 1; }
}

/* 落地白热：一帧炸亮再收细。 */
@keyframes dshHgHot {
  0% { opacity: 0; transform: scaleY(0.5); }
  9% { opacity: 1; transform: scaleY(1.6); }
  30% { opacity: 0.5; transform: scaleY(1); }
  100% { opacity: 0; transform: scaleY(0.6); }
}

/* 落地光团：炸开 → 沉降 → 保持低亮度余辉。 */
@keyframes dshHgBloomIn {
  0% { opacity: 0; transform: translateY(-50%) scale(0.72, 0.3); }
  8% { opacity: 1; transform: translateY(-50%) scale(1.05, 1.35); }
  28% { opacity: 0.62; transform: translateY(-50%) scale(1, 1); }
  100% { opacity: 0.45; transform: translateY(-50%) scale(1); }
}

/* 撞击闪光。 */
@keyframes dshHgFlash {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.2, 0.24); }
  7% { opacity: 1; transform: translate(-50%, -50%) scale(1, 1); }
  32% { opacity: 0.32; }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.16, 0.92); }
}

/* 整屏落地闪帧（相对 620ms 时长重新标定到 520ms 附近）。 */
@keyframes dshHgStage {
  0%, 80% { opacity: 1; }
  84% { opacity: 0.72; }
  86% { opacity: 1; }
  88% { opacity: 0.86; }
  90%, 100% { opacity: 1; }
}

/* 极光雾：落地后渗出并保持。 */
@keyframes dshHgHazeIn {
  0% { opacity: 0; }
  40% { opacity: 0.85; }
  100% { opacity: 0.7; }
}

/* 跳过按钮淡入。 */
@keyframes dshHgSkipIn {
  0% { opacity: 0; transform: translateY(6px); }
  100% { opacity: 1; transform: translateY(0); }
}

/* 落地全屏闪。 */
@keyframes dshHgImpact {
  0% { opacity: 0; }
  7% { opacity: 1; }
  100% { opacity: 0; }
}

/* 落地微震。 */
@keyframes dshHgJolt {
  0%, 100% { transform: translateY(0); }
  16% { transform: translateY(3px); }
  42% { transform: translateY(-2px); }
  68% { transform: translateY(1px); }
}

` +
    buildTextAssembleKeyframes() +
    `

/* ==========================================================================
   强调阶段 Keyframes
   ========================================================================== */

/* 地平线呼吸：保持点亮，缓慢起伏。 */
@keyframes dshHgLineBreath {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.82; }
}

/* 扫描线脉动。 */
@keyframes dshHgScanPulse {
  0%, 100% { opacity: 0.28; }
  50% { opacity: 0.4; }
}

/* 向下的波纹：压扁的椭圆弧展开、下移、消散；起点/终点/强度取自每趟随机的 CSS 变量。 */
@keyframes dshHgRipple {
  0% { opacity: 0; transform: translateY(var(--dsh-hg-rip-y0, -1vh)) scaleY(0.3); }
  10% { opacity: var(--dsh-hg-rip-peak, 0.78); transform: translateY(var(--dsh-hg-rip-ypeak, 0.5vh)) scaleY(0.42); }
  55% { opacity: var(--dsh-hg-rip-mid, 0.3); }
  100% { opacity: 0; transform: translateY(var(--dsh-hg-rip-y1, 26vh)) scaleY(1); }
}

/* 环状涟漪：以地平线为圆心的半椭圆环向下扩开、变淡；漂移距离/强度取自每次爆发的 CSS 变量。 */
@keyframes dshHgRing {
  0% { opacity: 0; transform: translateY(0) scale(0.82, 0.14); }
  14% { opacity: var(--dsh-hg-ring-peak, 0.72); }
  100% { opacity: 0; transform: translateY(var(--dsh-hg-ring-drift, 7vh)) scale(1.04, 0.92); }
}

/* 环境浮动：缓慢上浮/下沉 + 淡入淡出（周期 5.2–9s，比 glitch 慢得多）。 */
@keyframes dshHgAmbientFloat {
  0%, 100% { opacity: 0; transform: translateY(0) scaleY(1); }
  18% { opacity: var(--dsh-hg-amb-peak, 0.24); }
  50% { opacity: calc(var(--dsh-hg-amb-peak, 0.24) * 0.8); transform: translateY(var(--dsh-hg-amb-drift, 5vh)) scaleY(1.12); }
  82% { opacity: var(--dsh-hg-amb-peak, 0.24); }
}

/* ==========================================================================
   Glitch 脉冲 Keyframes（固定骨架 + CSS 变量，steps(1,end) 保持硬跳变）
   ========================================================================== */

@keyframes dshHgPulseBase {
  0% { transform: translate3d(0, 0, 0); clip-path: inset(0 0 0 0); opacity: 1; }
  18% {
    transform: translate3d(var(--dsh-hg-pulse-x), var(--dsh-hg-pulse-y), 0) skewX(var(--dsh-hg-pulse-skew));
    clip-path: inset(var(--dsh-hg-pulse-slice-a) 0 var(--dsh-hg-pulse-slice-b) 0);
    opacity: 1;
  }
  44% {
    transform: translate3d(calc(-1 * var(--dsh-hg-pulse-x)), var(--dsh-hg-pulse-y), 0) skewX(calc(-1 * var(--dsh-hg-pulse-skew)));
    clip-path: inset(var(--dsh-hg-pulse-slice-b) 0 var(--dsh-hg-pulse-slice-a) 0);
    opacity: 0.96;
  }
  72% {
    transform: translate3d(calc(0.5 * var(--dsh-hg-pulse-x)), 0, 0);
    clip-path: inset(0 0 0 0);
    opacity: 1;
  }
  100% { transform: translate3d(0, 0, 0); clip-path: inset(0 0 0 0); opacity: 1; }
}

@keyframes dshHgPulsePink {
  0% { transform: translate3d(0.7px, 0, 0); opacity: 0.82; }
  18% { transform: translate3d(var(--dsh-hg-pulse-split), var(--dsh-hg-pulse-split-y), 0); opacity: 0.95; }
  44% { transform: translate3d(calc(-0.6 * var(--dsh-hg-pulse-split)), 0, 0); opacity: 0.9; }
  72% { transform: translate3d(calc(0.4 * var(--dsh-hg-pulse-split)), 0, 0); opacity: 0.9; }
  100% { transform: translate3d(0.7px, 0, 0); opacity: 0.82; }
}

@keyframes dshHgPulseCyan {
  0% { transform: translate3d(-0.7px, 0, 0); opacity: 0.82; }
  18% { transform: translate3d(calc(-1 * var(--dsh-hg-pulse-split)), calc(-1 * var(--dsh-hg-pulse-split-y)), 0); opacity: 0.95; }
  44% { transform: translate3d(calc(0.6 * var(--dsh-hg-pulse-split)), 0, 0); opacity: 0.9; }
  72% { transform: translate3d(calc(-0.4 * var(--dsh-hg-pulse-split)), 0, 0); opacity: 0.9; }
  100% { transform: translate3d(-0.7px, 0, 0); opacity: 0.82; }
}

/* ==========================================================================
   移动端与安全区降级
   ========================================================================== */

/* 装饰层统一包一层，跳过按钮单独留出可访问性（不放进 aria-hidden 容器）。 */
.dsh-hg-scene { position: absolute; inset: 0; pointer-events: none; }

/* 手机/窄屏：时间轴与逻辑完全一致，仅收一点模糊半径换性能，跳过按钮只保留中文。 */
@media (max-width: 767px) {
  .dsh-hg-trail { filter: blur(6px); }
  .dsh-hg-bloom { filter: blur(12px); }
  .dsh-hg-flash { filter: blur(5px); }
  .dsh-hg-skip { padding: 10px 16px; letter-spacing: 0.14em; }
  .dsh-hg-skip span { display: none; }
  /* 故障文字：字号按窄屏收缩、字距同步收一点；文字较长（或中文）时允许折行，避免被视口裁掉。 */
  .dsh-hg-glitch { font-size: clamp(12px, 3.4vw, 15px); letter-spacing: 0.22em; padding: 0 6vw; white-space: normal; }
  .dsh-hg-glitch__line { margin-right: -0.22em; }
}

@media (hover: none) {
  .dsh-hg-skip { min-height: 44px; }
}

/* 不支持 backdrop-filter 的浏览器：跳过按钮退化为更实的底，保证可读。 */
@supports not ((backdrop-filter: blur(8px)) or (-webkit-backdrop-filter: blur(8px))) {
  .dsh-hg-skip { background: rgba(13, 2, 33, 0.86); }
}

` +
    '\n'
  )
}

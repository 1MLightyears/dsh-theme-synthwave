// 开屏「宿主预注入 + 三阶段」的构建产物测试：
//  - buildSplashInjections 的行结构 / off 最短形态 / bootInject 关闭
//  - 门控脚本的三种模式语义（含 once 记录、模式变更重置、后台标签页、localStorage 异常）
//  - 注入脚本可解析、不会提前闭合 <script>/<style>
//  - 同步读取 splash 配置（JSONC / 缺失 / 非法）
// 运行：node --test test/splash-boot.test.mjs（需先 pnpm build）
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'

import {
  buildSplashInjections,
  normalizeSplashBootInject,
  readSplashBootConfigSync,
} from '../lib/index.js'

const SEEN_KEY = 'dsh-theme-synthwave:splash-seen'
const MODE_KEY = 'dsh-theme-synthwave:splash-mode'
const GLOBAL_KEY = '__DSH_SYNTHWAVE_SPLASH__'

/** 收集某一 kind 的行。 */
function rowsOf(rows, kind) {
  return rows.filter((row) => row.kind === kind)
}

/** 用假的 localStorage/document/matchMedia 执行门控脚本，返回脚本写入的全局状态。 */
function runGateScript(script, options = {}) {
  const store = new Map(Object.entries(options.storage ?? {}))
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)) },
    removeItem: (key) => { store.delete(key) },
  }
  const context = {
    localStorage: options.throwStorage === true
      ? { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') }, removeItem() { throw new Error('denied') } }
      : localStorage,
    document: { visibilityState: options.visibilityState ?? 'visible' },
    matchMedia: () => ({ matches: options.reduce === true }),
  }
  vm.runInNewContext(script, context, { timeout: 1000 })
  return { state: context[GLOBAL_KEY], store }
}

const ALWAYS_INJECTIONS = buildSplashInjections({ mode: 'always', text: 'DEEPSEEK HARNESS', bootInject: true })

test('注入行：always/once 为固定顺序的 5 行（global/style/head script/body html/body script）', () => {
  for (const mode of ['always', 'once']) {
    const rows = buildSplashInjections({ mode, text: 'DEEPSEEK HARNESS', bootInject: true })
    assert.deepEqual(rows.map((row) => row.kind), ['global', 'style', 'script', 'html', 'script'])
    assert.equal(rows[0].name, GLOBAL_KEY)
    assert.equal(rows[0].value.state, 'armed')
    assert.equal(rows[0].value.mode, mode)
    assert.equal(rows[2].placement, 'head')
    assert.equal(rows[3].placement, 'body')
    assert.equal(rows[4].placement, 'body')
  }
})

test('注入行：off 只注入一枚最短 global 标记（不注入 CSS/DOM）', () => {
  const rows = buildSplashInjections({ mode: 'off', text: 'X', bootInject: true })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].kind, 'global')
  assert.equal(rows[0].value.state, 'off')
  assert.equal(rows[0].value.text, undefined)
})

test('注入行：bootInject=false 不注入任何行（浏览器端走兜底）', () => {
  assert.deepEqual(buildSplashInjections({ mode: 'always', text: 'X', bootInject: false }), [])
  assert.equal(normalizeSplashBootInject(undefined), true)
  assert.equal(normalizeSplashBootInject('no'), true)
  assert.equal(normalizeSplashBootInject(false), false)
})

test('注入行：用户文字被 HTML 转义，脚本/样式不会提前闭合', () => {
  const text = '</script><img src=x onerror="alert(1)">&"\''
  const rows = buildSplashInjections({ mode: 'always', text, bootInject: true })
  const html = rowsOf(rows, 'html')[0].html
  assert.ok(html.includes('&lt;/script&gt;'))
  assert.ok(html.includes('&amp;'))
  assert.ok(!html.includes('<img'))
  for (const row of rows) {
    const script = row.kind === 'script' ? row.text : ''
    const style = row.kind === 'style' ? row.text : ''
    assert.ok(!script.includes('</script'), 'script 不得包含 </script')
    assert.ok(!style.includes('</style'), 'style 不得包含 </style')
  }
})

test('门控脚本：always 播放并写 mode；once 首次播放并消耗一次机会', () => {
  const script = rowsOf(ALWAYS_INJECTIONS, 'script')[0].text
  const always = runGateScript(script)
  assert.equal(always.state.state, 'armed')
  assert.equal(always.store.get(MODE_KEY), 'always')

  const onceScript = rowsOf(buildSplashInjections({ mode: 'once', text: 'X', bootInject: true }), 'script')[0].text
  const first = runGateScript(onceScript)
  assert.equal(first.state.state, 'armed')
  assert.equal(first.store.get(SEEN_KEY), '1')
  assert.equal(first.store.get(MODE_KEY), 'once')
})

test('门控脚本：once 已看过不播且不再改 seen；模式变更后重新给一次机会', () => {
  const onceScript = rowsOf(buildSplashInjections({ mode: 'once', text: 'X', bootInject: true }), 'script')[0].text

  const seen = runGateScript(onceScript, { storage: { [MODE_KEY]: 'once', [SEEN_KEY]: '1' } })
  assert.equal(seen.state.state, 'off')
  assert.equal(seen.store.get(SEEN_KEY), '1')

  // 上次模式是 off、seen 仍是 1：用户重新选「启用一次」后应重新给一次机会。
  const resumed = runGateScript(onceScript, { storage: { [MODE_KEY]: 'off', [SEEN_KEY]: '1' } })
  assert.equal(resumed.state.state, 'armed')
  assert.equal(resumed.store.get(SEEN_KEY), '1')

  // 上次模式是 always、seen 是 1：刚切到 once → 重新给一次机会。
  const switched = runGateScript(onceScript, { storage: { [MODE_KEY]: 'always', [SEEN_KEY]: '1' } })
  assert.equal(switched.state.state, 'armed')
})

test('门控脚本：后台标签页不播且不消耗 once；localStorage 异常时乐观播放', () => {
  const onceScript = rowsOf(buildSplashInjections({ mode: 'once', text: 'X', bootInject: true }), 'script')[0].text
  const hidden = runGateScript(onceScript, { visibilityState: 'hidden' })
  assert.equal(hidden.state.state, 'off')
  assert.equal(hidden.store.get(SEEN_KEY), undefined)

  const denied = runGateScript(onceScript, { throwStorage: true })
  assert.equal(denied.state.state, 'armed')
})

test('门控脚本：减少动态效果标记与阶段时长随配置写入', () => {
  const script = rowsOf(ALWAYS_INJECTIONS, 'script')[0].text
  const reduce = runGateScript(script, { reduce: true })
  assert.equal(reduce.state.reduce, true)
  assert.equal(typeof reduce.state.startMs, 'number')
  assert.equal(reduce.state.endMs, 500)
  assert.equal(reduce.state.maxWaitMs, 15000)
})

test('body 阶段机脚本：可解析且包含三阶段关键逻辑', () => {
  const script = rowsOf(ALWAYS_INJECTIONS, 'script')[1].text
  assert.doesNotThrow(() => { new Function(script) }) // eslint-disable-line no-new-func
  for (const token of [
    "dsh-hg--start",
    "dsh-hg--emphasis",
    "dsh-hg--ending",
    "dsh-hg--pulse",
    "GAP_MIN",
    "GAP_MAX",
    "Math.floor(GAP_MIN + (GAP_MAX - GAP_MIN) * Math.random())",
    "splash:start",
    "splash:emphasis",
    "splash:ending",
    "G.ready",
    "G.setText",
    "playLandingWave",
    "setupAmbientAccent",
    "ACCENT_CLASS",
    "AMBIENT_CLASS",
  ]) {
    assert.ok(script.includes(token), '缺少关键逻辑：' + token)
  }
  assert.ok(!script.includes('</script'))
})

test('场景 CSS：包含三阶段类、脉冲骨架、强调持续态与随机副横条规则', () => {
  const css = rowsOf(ALWAYS_INJECTIONS, 'style')[0].text
  for (const token of [
    '.dsh-hg--boot-pending',
    '.dsh-hg--start .dsh-hg-a',
    '.dsh-hg--emphasis .dsh-hg-line',
    '.dsh-hg--ending',
    '@keyframes dshHgTextAssemble',
    '@keyframes dshHgLineBreath',
    '@keyframes dshHgPulseBase',
    '--dsh-hg-pulse-dur',
    '.dsh-hg--accent',
    '.dsh-hg-ambient',
    '@keyframes dshHgAmbientFloat',
    '500ms',
  ]) {
    assert.ok(css.includes(token), '缺少关键样式：' + token)
  }
  assert.ok(!css.includes('</style'))
  assert.ok(!css.includes('--dsh-hg-scene'))
})

test('readSplashBootConfigSync：读取 JSONC、缺失文件与非法内容', () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'splash-boot-'))
  try {
    const file = path.join(tmp, 'config.dsh-theme-synthwave.jsonc')
    writeFileSync(file, `{
  // 注释
  "splash": { "mode": "always", "text": "  HELLO   WORLD  ", "bootInject": false },
}`)
    assert.deepEqual(readSplashBootConfigSync(file), { mode: 'always', text: 'HELLO WORLD', bootInject: false })

    // 缺省字段回默认值。
    writeFileSync(file, '{ "splash": {} }')
    assert.deepEqual(readSplashBootConfigSync(file), { mode: 'once', text: 'DEEPSEEK HARNESS', bootInject: true })

    // 文件不存在 / 非法 JSON：返回 null（本趟不注入，交给浏览器端兜底）。
    assert.equal(readSplashBootConfigSync(path.join(tmp, 'missing.jsonc')), null)
    writeFileSync(file, '{ "splash": ')
    assert.equal(readSplashBootConfigSync(file), null)
    assert.equal(readSplashBootConfigSync(null), null)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

// =============================================================================
// body 阶段机的 DOM 行为测试（用轻量假 DOM + 假计时器，不依赖 jsdom）
// =============================================================================

/** 假 classList。 */
class FakeClassList {
  constructor() { this.tokens = new Set(); this.counts = new Map() }
  add(...names) {
    for (const name of names) {
      this.tokens.add(name)
      this.counts.set(name, (this.counts.get(name) ?? 0) + 1)
    }
  }
  remove(...names) { for (const name of names) this.tokens.delete(name) }
  contains(name) { return this.tokens.has(name) }
  toggle(name, force) {
    const next = force === undefined ? !this.tokens.has(name) : force
    if (next) this.tokens.add(name)
    else this.tokens.delete(name)
    return next
  }
}

/** 假 style（只实现 setProperty）。 */
class FakeStyle {
  constructor() { this.props = new Map() }
  setProperty(name, value) { this.props.set(name, value) }
}

/** 假元素。 */
class FakeEl {
  constructor() {
    this.classList = new FakeClassList()
    this.style = new FakeStyle()
    this.textContent = ''
    this.removed = false
    this.children = new Map()
    this.lists = new Map()
    this.offsetWidth = 0
  }
  addEventListener() { /* 记录不必要 */ }
  removeEventListener() { /* 记录不必要 */ }
  querySelector(selector) { return this.children.get(selector) ?? null }
  querySelectorAll(selector) { return this.lists.get(selector) ?? [] }
  remove() { this.removed = true }
}

/** 创建一个足以运行 body 阶段机的最小假 DOM + 假计时器。 */
function createPhaseHarness(reduce = false) {
  let now = 0
  let nextTimerId = 1
  const timers = new Map()

  function setTimeoutFake(fn, ms) {
    const id = nextTimerId++
    timers.set(id, { at: now + Math.max(0, ms || 0), fn })
    return id
  }
  function clearTimeoutFake(id) { timers.delete(id) }
  function advance(ms) {
    const target = now + ms
    for (;;) {
      let bestId = null
      let best = null
      for (const [id, timer] of timers) {
        if (timer.at <= target && (best === null || timer.at < best.at)) { bestId = id; best = timer }
      }
      if (best === null) break
      timers.delete(bestId)
      now = best.at
      best.fn()
    }
    now = target
  }

  const root = new FakeEl()
  const glitch = new FakeEl()
  const base = new FakeEl()
  const pink = new FakeEl()
  const cyan = new FakeEl()
  glitch.children.set('.dsh-hg-glitch__base', base)
  glitch.children.set('.dsh-hg-glitch__rgb--pink', pink)
  glitch.children.set('.dsh-hg-glitch__rgb--cyan', cyan)
  root.children.set('.dsh-hg-glitch', glitch)
  root.children.set('.dsh-hg-glitch__base', base)
  root.children.set('.dsh-hg-glitch__rgb--pink', pink)
  root.children.set('.dsh-hg-glitch__rgb--cyan', cyan)
  const accentBandA = new FakeEl()
  const accentBandB = new FakeEl()
  const accentRing = new FakeEl()
  root.children.set('.dsh-hg-ripple--1', accentBandA)
  root.children.set('.dsh-hg-ripple--3', accentBandB)
  root.children.set('.dsh-hg-ripple--2', accentRing)
  const ambientBands = [new FakeEl(), new FakeEl(), new FakeEl()]
  root.lists.set('.dsh-hg-ambient__band', ambientBands)
  const styleEl = new FakeEl()
  const documentFake = {
    querySelector(selector) {
      if (selector === '[data-dsh-hg="boot"]') return root
      if (selector === '[data-dsh-hg-style="boot"]') return styleEl
      return null
    },
  }
  const G = { v: 1, state: 'armed', reduce }
  const context = {
    __DSH_SYNTHWAVE_SPLASH__: G,
    document: documentFake,
    window: {
      setTimeout: setTimeoutFake,
      clearTimeout: clearTimeoutFake,
      addEventListener() { /* noop */ },
      removeEventListener() { /* noop */ },
    },
    performance: { now: () => now, mark() { /* noop */ } },
  }
  return { context, advance, root, glitch, base, styleEl, G, accentBandA, accentBandB, accentRing, ambientBands }
}

/** 运行 body 阶段机脚本。 */
function runBootScript(context) {
  const script = rowsOf(ALWAYS_INJECTIONS, 'script')[1].text
  vm.runInNewContext(script, context, { timeout: 1000 })
}

test('阶段机：开始 520ms → 强调 → ready → 结束 500ms 后移除', () => {
  const h = createPhaseHarness()
  runBootScript(h.context)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.state, 'start')
  assert.equal(typeof h.context.__DSH_SYNTHWAVE_SPLASH__.phase, 'function')
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'start')
  assert.ok(h.root.classList.contains('dsh-hg--start'))
  assert.ok(!h.root.classList.contains('dsh-hg--boot-pending'))

  h.advance(519)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'start')
  h.advance(1)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'emphasis')
  assert.ok(h.root.classList.contains('dsh-hg--emphasis'))
  // 进入强调阶段先播一次开场落地余波；同时启动底部环境浮动副光条（之后交给 CSS 循环）。
  assert.ok(h.root.classList.contains('dsh-hg--accent'))
  assert.ok(h.accentBandA.style.props.has('--dsh-hg-at'))
  assert.ok(h.root.classList.contains('dsh-hg--ambient'))
  assert.ok(h.ambientBands[0].style.props.has('--dsh-hg-amb-dur'))
  assert.ok(h.ambientBands[1].style.props.has('--dsh-hg-amb-drift'))
  assert.ok(h.ambientBands[2].style.props.has('--dsh-hg-amb-rc'))

  // 强调阶段内按随机间隔触发 glitch：推进足够久后应至少演出过一次（写入了脉冲变量）。
  h.advance(1200)
  assert.ok(h.root.style.props.has('--dsh-hg-pulse-dur'))

  h.context.__DSH_SYNTHWAVE_SPLASH__.ready()
  assert.ok(h.root.classList.contains('dsh-hg--ending'))
  h.advance(499)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'ending')
  h.advance(1)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'done')
  assert.ok(h.root.removed)
  assert.ok(h.styleEl.removed)
})

test('阶段机：最短总时长 1.8s——开始阶段内 ready 也会完整播放强调阶段', () => {
  const h = createPhaseHarness()
  runBootScript(h.context)
  h.advance(100)
  h.context.__DSH_SYNTHWAVE_SPLASH__.ready()

  // 开始阶段固定 520ms 不被提前打断。
  h.advance(419)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'start')
  // 520ms 进入强调阶段（强调阶段必定出现，不能压成 0）。
  h.advance(1)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'emphasis')
  assert.ok(h.root.classList.contains('dsh-hg--emphasis'))
  assert.ok(!h.root.classList.contains('dsh-hg--ending'))

  // 强调阶段至少 780ms（= 1800 − 520 − 500）：t=1299 仍在强调，t=1300 进入结束。
  h.advance(779)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'emphasis')
  h.advance(1)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'ending')
  // 结束阶段固定 500ms：t=1800 完成（最短总时长约 1.8s）。
  h.advance(500)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'done')
  assert.ok(h.root.removed)
})

test('阶段机：强调阶段内提前 ready 也会补足最短强调时长', () => {
  const h = createPhaseHarness()
  runBootScript(h.context)
  h.advance(520)                       // 进入强调
  h.advance(100)                       // 强调已播放 100ms
  h.context.__DSH_SYNTHWAVE_SPLASH__.ready()
  h.advance(679)                       // t=1299：仍不足 780ms 的最短强调
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'emphasis')
  h.advance(1)                         // t=1300 = 520 + 780
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'ending')
  h.advance(500)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'done')
})

test('阶段机：强调阶段已播满后 ready 立即进入结束阶段', () => {
  const h = createPhaseHarness()
  runBootScript(h.context)
  h.advance(1300)                      // 强调已播放 780ms
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'emphasis')
  h.context.__DSH_SYNTHWAVE_SPLASH__.ready()
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'ending')
  h.advance(500)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'done')
})

test('阶段机：开场落地余波只播一次；环境浮动副光条常驻且不被 glitch 重启', () => {
  const h = createPhaseHarness()
  runBootScript(h.context)
  h.advance(520)                                  // 进入强调：开场落地余波 1 次 + 启动环境浮动
  assert.equal(h.root.classList.counts.get('dsh-hg--accent'), 1)
  assert.ok(h.root.classList.contains('dsh-hg--ambient'))
  const ambientAtStart = h.ambientBands.map((band) => band.style.props.get('--dsh-hg-amb-dur'))
  h.advance(4000)                                 // 强调阶段内经历多个 glitch 事件
  assert.equal(h.root.classList.counts.get('dsh-hg--accent'), 1, '落地余波不应随 glitch 重播')
  assert.ok(h.root.classList.contains('dsh-hg--ambient'), '环境浮动类应常驻')
  for (let i = 0; i < h.ambientBands.length; i++) {
    assert.equal(h.ambientBands[i].style.props.get('--dsh-hg-amb-dur'), ambientAtStart[i], '环境浮动参数不应被 glitch 改写')
  }
  assert.ok(h.accentBandA.style.props.has('--dsh-hg-at'))
})

test('阶段机：跳过是 200ms 快速淡出，且不再响应 ready', () => {
  const h = createPhaseHarness()
  runBootScript(h.context)
  h.advance(520)
  h.context.__DSH_SYNTHWAVE_SPLASH__.skip()
  assert.ok(h.root.classList.contains('dsh-hg--ending'))
  assert.ok(h.root.classList.contains('dsh-hg--skip'))
  h.advance(199)
  assert.ok(!h.root.removed)
  h.advance(1)
  assert.ok(h.root.removed)
  h.context.__DSH_SYNTHWAVE_SPLASH__.ready()
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'done')
})

test('阶段机：始终未就绪时约 15s 强制进入结束阶段', () => {
  const h = createPhaseHarness()
  runBootScript(h.context)
  h.advance(15000)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'ending')
  h.advance(500)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.phase(), 'done')
  assert.ok(h.root.removed)
})

test('阶段机：setText 更新三个文字层；reduce 模式不发脉冲', () => {
  const h = createPhaseHarness()
  runBootScript(h.context)
  h.context.__DSH_SYNTHWAVE_SPLASH__.setText('HELLO')
  assert.equal(h.base.textContent, 'HELLO')
  assert.ok(h.root.classList.contains('dsh-hg--with-text'))
  h.context.__DSH_SYNTHWAVE_SPLASH__.setText('')
  assert.equal(h.base.textContent, '')
  assert.ok(!h.root.classList.contains('dsh-hg--with-text'))

  const reduced = createPhaseHarness(true)
  runBootScript(reduced.context)
  assert.ok(reduced.root.classList.contains('dsh-hg--reduce'))
  reduced.advance(3000)
  assert.ok(!reduced.root.style.props.has('--dsh-hg-pulse-dur'))
})

test('阶段机：门控 off 时静默清理，不产生可见帧', () => {
  const h = createPhaseHarness()
  h.context.__DSH_SYNTHWAVE_SPLASH__.state = 'off'
  runBootScript(h.context)
  assert.ok(h.root.removed)
  assert.ok(h.styleEl.removed)
  assert.equal(h.context.__DSH_SYNTHWAVE_SPLASH__.state, 'off')
})

test('场景 CSS 可被 lightningcss 解析（构建期语法守卫）', async () => {
  const { transform } = await import('lightningcss')
  const css = rowsOf(ALWAYS_INJECTIONS, 'style')[0].text
  assert.doesNotThrow(() => {
    transform({ filename: 'splash.css', code: Buffer.from(css) })
  })
})

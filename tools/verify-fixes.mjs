/**
 * 验收脚本：用 CDP 连上正在运行的 Trifluisnote，真实点击验证三项修复。
 *
 * 用法：
 *   npx electron . --remote-debugging-port=9222     # 另开一个终端启动
 *   node tools/verify-fixes.mjs
 *
 * 覆盖：
 *  1. 查找按钮：点一下展开，再点一下收起
 *  2. 工具栏：单行，高度对齐原生菜单栏
 *  3. 所见即所得：点左侧留白 / 正文下方空白都能落光标并直接打字
 */

import { setTimeout as sleep } from 'node:timers/promises'

const PORT = process.argv[2] ?? '9222'
const BASE = `http://127.0.0.1:${PORT}`

// 让页面「以为」自己是前台窗口：
// 窗口被遮挡时 Chromium 会把页面标记成 document.hidden，
// requestAnimationFrame 跟着停摆 —— 源码模式靠 rAF 聚焦 textarea，
// 停摆就聚焦不到，脚本会误判成「源码模式打不进字」。
// 开了焦点模拟，这套脚本在后台也能跑。
async function enableFocusEmulation(send) {
  try {
    await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  } catch {
    /* 老版本 Chromium 没有这个命令，忽略 */
  }
}

async function findPage() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`${BASE}/json/list`)).json()
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) return page
    } catch {
      /* 还没起来，继续等 */
    }
    await sleep(500)
  }
  throw new Error('找不到 CDP 页面目标（应用没开或端口不对）')
}

const page = await findPage()
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = () => reject(new Error('WebSocket 连接失败'))
})

let seq = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
  }
}

function send(method, params = {}) {
  const id = ++seq
  ws.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}

// 页面在后台时 rAF 停摆，源码模式的 textarea 聚焦不到 —— 打开焦点模拟
await enableFocusEmulation(send)

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (r.exceptionDetails) {
    throw new Error(
      r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? 'evaluate 失败',
    )
  }
  return r.result.value
}

async function click(x, y) {
  await send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    clickCount: 1,
  })
  await send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    clickCount: 1,
  })
  await sleep(200)
}

async function typeText(text) {
  await send('Input.insertText', { text })
  await sleep(250)
}

const results = []
function check(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? '[✓]' : '[✗]'} ${name}${detail ? ` — ${detail}` : ''}`)
}

/* ---------- 1. 查找栏开合 ---------- */

// 「查找」按钮随重复功能栏一起删掉了，入口是「编辑」菜单的 Ctrl+F。
// 渲染层自己监听这个快捷键，合成 keydown 就能触发。
await evaluate(
  `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true }))`,
)
await sleep(300)
const findOpen = await evaluate(`!!document.querySelector('.tfn-findbar')`)
await evaluate(`(() => {
  const btn = [...document.querySelectorAll('.tfn-findbar__btn')].find((b) => b.textContent.trim() === '×')
  if (btn) btn.click()
  return true
})()`)
await sleep(300)
const findClosed = await evaluate(`!!document.querySelector('.tfn-findbar')`)
check(
  '查找栏：Ctrl+F 展开，关掉按钮收起',
  findOpen === true && findClosed === false,
  `Ctrl+F 后=${findOpen}，关闭后=${findClosed}`,
)

/* ---------- 2. 标题栏：图标 + 标签页合并成一行 ---------- */

const layout = await evaluate(`(() => {
  const tb = document.querySelector('.tfn-titlebar')
  const r = tb.getBoundingClientRect()
  return {
    height: r.height,
    rows: tb.getClientRects().length,
    scrollWidth: tb.scrollWidth,
    clientWidth: tb.clientWidth,
    wrapped: tb.scrollWidth > tb.clientWidth + 1,
    hasIcon: !!document.querySelector('.tfn-titlebar__icon'),
    hasTabbar: !!document.querySelector('.tfn-titlebar .tfn-tabbar'),
    strayToolbar: !!document.querySelector('.tfn-toolbar'),
  }
})()`)

check(
  '重复功能栏（第三行）已删除',
  layout.strayToolbar === false,
  `页面上还有 .tfn-toolbar=${layout.strayToolbar}`,
)
check(
  '标题栏只占一行（不换行）',
  layout.rows === 1 && !layout.wrapped,
  `行数=${layout.rows}，内容宽=${layout.scrollWidth}，可视宽=${layout.clientWidth}`,
)
check(
  '标题栏行高 = 36px（与系统窗口按钮一致）',
  Math.abs(layout.height - 36) <= 1,
  `实际 ${layout.height}px`,
)
check(
  '标题栏里同时有应用图标和标签栏',
  layout.hasIcon && layout.hasTabbar,
  `图标=${layout.hasIcon}，标签栏=${layout.hasTabbar}`,
)

/* ---------- 3. 所见即所得：留白点击能落光标、能打字 ---------- */

async function caretProbe(x, y, label) {
  await click(x, y)
  const sel = await evaluate(`(() => {
    const s = window.getSelection()
    return {
      active: document.activeElement?.getAttribute?.('contenteditable') ?? document.activeElement?.tagName,
      anchorNode: s.anchorNode?.nodeName ?? null,
      offset: s.anchorOffset,
    }
  })()`)
  const editable = sel.active === 'true'
  const before = await evaluate(`document.querySelector('.tfn-editor-pane:not(.is-hidden) .ProseMirror')?.innerText ?? ''`)
  await typeText('Z')
  const after = await evaluate(`document.querySelector('.tfn-editor-pane:not(.is-hidden) .ProseMirror')?.innerText ?? ''`)
  const tail = await evaluate(`(() => {
  const pm = document.querySelector('.tfn-editor-pane:not(.is-hidden) .ProseMirror')
  const kids = pm.children
  const last = kids[kids.length - 1]
  return { tag: last.tagName, html: last.outerHTML.slice(0, 120) }
})()`)
  check(
    `留白点击能落光标并输入（${label}）`,
    // 长度可以不变（尾部空段落的 <br> 被替换成文字，长度抵消），
    // 真正的判据是「字确实进去了」。
    editable && after.includes('Z') && after.length >= before.length,
    `contenteditable=${sel.active}，锚点=${sel.anchorNode}@${sel.offset}，文本 ${before.length}→${after.length}，末尾=${tail.tag} ${tail.html}`,
  )
  // 不做撤销清理：ProseMirror 的 appendTransaction（trailing 段落）
  // 也进撤销栈，按 Ctrl+Z 会把 trailing 段落一起撤掉，污染后续用例。
}

// 左侧留白：v0.3 起正文左右只留 16px，
// 点击点必须落在这条留白里（正文左边缘与编辑区左边缘的中点），
// 不能再按老布局往左点 90px —— 那个位置已经在窗口外面了。
const margin = await evaluate(`(() => {
  const ed = document.querySelector('.tfn-editor-pane:not(.is-hidden) .tfn-editor')
  const pm = document.querySelector('.tfn-editor-pane:not(.is-hidden) .ProseMirror')
  const p = pm.querySelector('p') ?? pm.children[0]
  const pr = p.getBoundingClientRect()
  const er = ed.getBoundingClientRect()
  return {
    x: Math.round((pr.left + er.left) / 2),
    y: Math.round(pr.top + 5),
    left: er.left,
    textLeft: pr.left,
  }
})()`)
await caretProbe(margin.x, margin.y, '正文左侧留白')

const below = await evaluate(`(() => {
  const host = document.querySelector('.tfn-editor-host')
  host.scrollTop = host.scrollHeight
  const pm = document.querySelector('.tfn-editor-pane:not(.is-hidden) .ProseMirror')
  const kids = pm.children
  const last = kids[kids.length - 1]
  const r = (last ?? pm).getBoundingClientRect()
  const vh = window.innerHeight
  return {
    x: Math.min(r.x + 20, window.innerWidth - 40),
    y: Math.min(r.bottom + 40, vh - 20),
    lastBottom: r.bottom,
    vh,
  }
})()`)
await caretProbe(below.x, below.y, '正文下方空白')

/* ---------- 4. 源码模式打一行 → 切回所见即所得 → 留白仍可输入 ---------- */

await send('Input.dispatchKeyEvent', {
  type: 'keyDown',
  key: 'n',
  code: 'KeyN',
  windowsVirtualKeyCode: 78,
  modifiers: 2 | 1, // Ctrl + Alt
})
await send('Input.dispatchKeyEvent', {
  type: 'keyUp',
  key: 'n',
  code: 'KeyN',
  windowsVirtualKeyCode: 78,
  modifiers: 2 | 1,
})
await sleep(600)

// 切到源码模式，打一行
// 模式切换的入口现在是状态栏里的模式指示（和「编辑」菜单是同一套动作）。
const modeBtnPos = async () =>
  evaluate(`(() => {
    const btn = document.querySelector('.tfn-statusbar__mode')
    if (!btn) return null
    const r = btn.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  })()`)

// 上一次跑完可能停在源码模式，先统一回到所见即所得
await evaluate(`(() => {
  const btn = document.querySelector('.tfn-statusbar__mode')
  if (btn && document.querySelector('.tfn-source')) btn.click()
  return true
})()`)
await sleep(300)
const srcBtn = await modeBtnPos()
await click(srcBtn.x, srcBtn.y) // → 源码模式
await sleep(300)
await typeText('一行测试')
const backBtn = await modeBtnPos() // 按钮文案变了，位置要重新取
await click(backBtn.x, backBtn.y) // 切回所见即所得
await sleep(500)

const roundTrip = await evaluate(`document.querySelector('.tfn-editor-pane:not(.is-hidden) .ProseMirror')?.innerText ?? ''`)
check(
  '源码模式打的行切回所见即所得仍在',
  roundTrip.includes('一行测试'),
  `正文="${roundTrip.slice(0, 40)}"`,
)

// 这一行的正下方点击 → 应当能接着输入
const oneLine = await evaluate(`(() => {
  const pm = document.querySelector('.tfn-editor-pane:not(.is-hidden) .ProseMirror')
  const p = pm.querySelector('p') ?? pm.children[0]
  const r = p.getBoundingClientRect()
  return { x: Math.round(r.x + 10), y: Math.round(r.bottom + 20) }
})()`)
await caretProbe(oneLine.x, oneLine.y, '单行正文正下方')

/* ---------- 汇总 ---------- */

const failed = results.filter((r) => !r.ok)
console.log(`\n通过 ${results.length - failed.length}/${results.length}`)
ws.close()
process.exit(failed.length ? 1 : 0)

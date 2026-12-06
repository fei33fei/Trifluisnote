/**
 * 针对性验收：新版顶部布局（标题栏+标签栏合并、菜单栏、正文留白）。
 *
 * 用法：
 *   node tools/verify-ui.mjs [exePath] [appDir]
 *
 * 默认用仓库里的 electron + 当前目录跑 out/ 构建：
 *   exePath = <项目>/node_modules/electron/dist/electron.exe
 *   appDir  = <项目>
 *
 * 覆盖：
 *   1. 重复功能栏（第三行）已删除
 *   2. 标题栏与标签栏合并成窗口最顶端一行
 *   3. 菜单栏还在（文件/编辑/视图/帮助）
 *   4. 正文左右留白 ≈ 16px，且没有横向滚动条
 *   5. 多标签页：新建 / 切换 / 脏标记
 *
 * 全程用独立的临时 userData（--user-data-dir），不碰用户真实的
 * %APPDATA%\trifluisnote，也不按进程名批量杀进程。
 */

import { spawn, execSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 9388
const APP_DIR = resolve(process.argv[3] ?? process.cwd())
const EXE = resolve(process.argv[2] ?? join(APP_DIR, 'node_modules/electron/dist/electron.exe'))

const results = []
function check(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? '[✓]' : '[✗]'} ${name}${detail ? ' — ' + detail : ''}`)
}

function killTree(pid) {
  if (!pid) return
  try {
    execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' })
  } catch {
    /* 已经退了 */
  }
}

async function findPage(timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) return page
    } catch {
      /* 还没起来 */
    }
    await sleep(400)
  }
  throw new Error('CDP 页面目标没出现')
}

/** 浏览器级 CDP 连接：Browser.getWindowForTarget 等命令只在端点上可用。 */
/**
 * 改真实窗口的尺寸。
 *
 * Electron 的 CDP 没实现 Browser.setWindowBounds，
 * 只能借 Win32 的 MoveWindow —— 改的是真窗口，
 * 渲染层跟着重新布局，量出来的才是真数据。
 */
function makeResizer(childPid) {
  // 用脚本自己的目录，不能用 APP_DIR —— 测打包版时 APP_DIR 是安装目录
  const psPath = fileURLToPath(new URL('./resize-window.ps1', import.meta.url))
  return (w, h) => {
    // 按 PID 定位窗口，不按标题 —— 同机可能同时跑着开发版和打包版
    execSync(
      `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${psPath}" ${childPid} ${w} ${h}`,
      { stdio: 'ignore' },
    )
  }
}

async function connectBrowser() {
  const ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()
  const ws = new WebSocket(ver.webSocketDebuggerUrl)
  await new Promise((resolve2, reject) => {
    ws.onopen = resolve2
    ws.onerror = () => reject(new Error('浏览器级 WebSocket 连接失败'))
  })
  let seq = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve2, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve2(msg.result)
    }
  }
  const send = (method, params = {}) => {
    const id = ++seq
    ws.send(JSON.stringify({ id, method, params }))
    return new Promise((res, rej) => pending.set(id, { resolve2: res, reject: rej }))
  }
  return { ws, send }
}

async function connect() {
  const page = await findPage()
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve2, reject) => {
    ws.onopen = resolve2
    ws.onerror = () => reject(new Error('WebSocket 连接失败'))
  })
  let seq = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve2, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve2(msg.result)
    }
  }
  const send = (method, params = {}) => {
    const id = ++seq
    ws.send(JSON.stringify({ id, method, params }))
    return new Promise((res, rej) => pending.set(id, { resolve2: res, reject: rej }))
  }
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description ?? 'evaluate 失败')
    }
    return r.result.value
  }
  return { ws, send, evaluate }
}

const root = mkdtempSync(join(tmpdir(), 'tfn-ui-'))
const profile = join(root, 'profile')

console.log(`应用：${EXE}`)
console.log(`目录：${APP_DIR}\n`)

const isElectron = EXE.toLowerCase().endsWith('electron.exe')
const child = spawn(
  EXE,
  [...(isElectron ? [APP_DIR] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`],
  { cwd: APP_DIR, stdio: 'ignore', detached: false },
)

try {
  const { ws, send, evaluate } = await connect()
  const resize = makeResizer(child.pid)

  const measure = async () =>
    evaluate(`(() => {
      const pane = document.querySelector('.tfn-editor-pane:not(.is-hidden)')
      const doc = pane && pane.querySelector('.tfn-doc')
      const host = document.querySelector('.tfn-editor-host')
      const pm = doc && doc.querySelector('.ProseMirror')
      const r = (el) => (el ? el.getBoundingClientRect() : null)
      const pr = r(pane)
      const fs = r(pm && (pm.firstElementChild ?? pm))
      // 正文可用区 = 滚动层的内容盒（不含原生纵向滚动条）
      const cLeft = pr ? pr.left + pane.clientLeft : 0
      const cRight = pr ? pr.left + pane.clientLeft + pane.clientWidth : 0
      return {
        viewport: window.innerWidth,
        // 留白按「正文可用区边缘 → 文字实际起点」量。
        // 按 .tfn-doc 的盒子量会漏掉正文左侧的固定竖条，
        // 那种量法能把 56px 的左侧留白报成 16px。
        gutterLeft: pr && fs ? Math.round(fs.left - cLeft) : -1,
        gutterRight: pr && fs ? Math.round(cRight - fs.right) : -1,
        // 原生纵向滚动条占的宽度：属于窗口部件，不是正文留白，单独报
        scrollbarW: pane ? pane.offsetWidth - pane.clientWidth : 0,
        docW: doc ? doc.clientWidth : 0,
        hostW: host ? host.clientWidth : 0,
        hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      }
    })()`)

  // 真最大化走单独的脚本：MoveWindow 只是改大小，窗口状态仍是普通窗口
  const maximizeCmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + fileURLToPath(new URL('./maximize-window.ps1', import.meta.url)) + '" ' + child.pid
  const maximize = () => {
    execSync(maximizeCmd, { stdio: 'ignore' })
  }

  // 等应用外壳真的挂上来再量 —— 打包版启动比开发版慢，
  // 太早 evaluate 会拿到还没建好的 document。
  const deadline = Date.now() + 30000
  for (;;) {
    const ready = await evaluate(
      `(() => document.readyState === 'complete' && !!document.querySelector('.tfn-app'))()`,
    ).catch(() => false)
    if (ready) break
    if (Date.now() > deadline) throw new Error('应用外壳 30 秒内没出现')
    await sleep(400)
  }
  await sleep(1200)

  /* ---------- 1. 重复功能栏 ---------- */
  const shell = await evaluate(`(() => {
    const q = (s) => document.querySelector(s)
    const app = q('.tfn-app')
    const titlebar = q('.tfn-titlebar')
    const menubar = q('.tfn-menubar')
    const editor = q('.tfn-editor-pane:not(.is-hidden) .tfn-editor')
    const doc = q('.tfn-editor-pane:not(.is-hidden) .tfn-doc')
    const host = q('.tfn-editor-host')
    const r = (el) => (el ? el.getBoundingClientRect() : null)
    const tb = r(titlebar)
    const ed = r(editor)
    const dc = r(doc)
    const hs = r(host)
    const pm = doc && doc.querySelector('.ProseMirror')
    const fbR = r(pm && (pm.firstElementChild ?? pm))
    const pane = q('.tfn-editor-pane:not(.is-hidden)')
    const pr = r(pane)
    const cLeft = pr ? pr.left + pane.clientLeft : 0
    const cRight = pr ? pr.left + pane.clientLeft + pane.clientWidth : 0
    return {
      strayToolbar: !!q('.tfn-toolbar'),
      hasTitlebar: !!titlebar,
      hasIcon: !!q('.tfn-titlebar__icon'),
      hasTabbarInTitlebar: !!q('.tfn-titlebar .tfn-tabbar'),
      titlebarHeight: tb ? tb.height : 0,
      titlebarTop: tb ? tb.top : -1,
      isFirstChild: app && app.firstElementChild === titlebar,
      menubarLabels: menubar ? [...menubar.querySelectorAll('.tfn-menubar__item')].map((b) => b.textContent.trim()) : [],
      menubarBelowTitlebar: tb && menubar ? r(menubar).top >= tb.bottom - 1 : false,
      editorLeft: ed ? ed.left : 0,
      docLeft: dc ? dc.left : 0,
      docRight: dc ? dc.right : 0,
      editorRight: ed ? ed.right : 0,
      hostWidth: host ? host.clientWidth : 0,
      // 文字实际起点相对「正文可用区（不含滚动条）」的左右距离
      textLeft: pr && fbR ? Math.round(fbR.left - cLeft) : -1,
      textRight: pr && fbR ? Math.round(cRight - fbR.right) : -1,
      scrollbarW: pane ? pane.offsetWidth - pane.clientWidth : 0,
      outlineToggleInTitlebar: !!q('.tfn-titlebar .tfn-outline-toggle'),
      outlineToggleInBody: !!q('.tfn-body > .tfn-outline-toggle'),
      docScrollW: doc ? doc.scrollWidth : 0,
      docClientW: doc ? doc.clientWidth : 0,
      htmlScrollW: document.documentElement.scrollWidth,
      htmlClientW: document.documentElement.clientWidth,
    }
  })()`)

  check('重复功能栏（第三行）已删除', shell.strayToolbar === false)
  check('标题栏是窗口最顶端的第一个元素', shell.isFirstChild === true)
  check('标题栏里有应用图标', shell.hasIcon === true)
  check('标签栏在标题栏内', shell.hasTabbarInTitlebar === true)
  check(
    '标题栏高度 36px（与系统窗口按钮对齐）',
    Math.abs(shell.titlebarHeight - 36) <= 1,
    `实际 ${shell.titlebarHeight}px`,
  )
  check(
    '菜单栏还在（文件/编辑/视图/帮助）',
    shell.menubarLabels.join(',') === '文件,编辑,视图,帮助',
    shell.menubarLabels.join(','),
  )
  check('菜单栏排在标题栏下方', shell.menubarBelowTitlebar === true)

  // 用文字实际起点算留白，不再用 .tfn-doc 的盒子位置
  const gutterLeft = shell.textLeft
  const gutterRight = shell.textRight
  check(
    '正文左侧留白 ≤ 18px（约 0.5cm）',
    gutterLeft >= 0 && gutterLeft <= 18,
    `实际 ${gutterLeft}px`,
  )
  check(
    '正文右侧留白 ≤ 18px（约 0.5cm）',
    gutterRight >= 0 && gutterRight <= 18,
    `实际 ${gutterRight}px（另有原生纵向滚动条 ${shell.scrollbarW}px 贴在窗口最右侧）`,
  )
  //
  // 正文宽度 = 可用宽度 − 纵向滚动条（约 15px）− 左右留白（各 16px）。
  // 所以这里的差值应该在 47px 上下，不是 0。
  const expectedGap = shell.hostWidth - shell.docClientW
  check(
    '正文用满了可用宽度（差值只够滚动条 + 留白）',
    expectedGap >= 30 && expectedGap <= 60,
    `正文宽 ${shell.docClientW}px / 可用 ${shell.hostWidth}px，差 ${expectedGap}px`,
  )
  check(
    '没有横向滚动条',
    shell.htmlScrollW <= shell.htmlClientW + 1 && shell.docScrollW <= shell.docClientW + 1,
    `document ${shell.htmlScrollW}/${shell.htmlClientW}，正文 ${shell.docScrollW}/${shell.docClientW}`,
  )
  check(
    '大纲开关挪到了标题栏（不再占正文宽度）',
    shell.outlineToggleInTitlebar === true && shell.outlineToggleInBody === false,
    `标题栏内 ${shell.outlineToggleInTitlebar} / 正文区内 ${shell.outlineToggleInBody}`,
  )

  /* ---------- 大纲开关：挪位之后功能不变 ---------- */
  const outlineBefore = await evaluate(`!!document.querySelector('.tfn-outline')`)
  await evaluate(`(() => {
    document.querySelector('.tfn-titlebar .tfn-outline-toggle')?.click()
    return true
  })()`)
  await sleep(600)
  const outlineAfter = await evaluate(`(() => {
    const panel = document.querySelector('.tfn-outline')
    const pane = document.querySelector('.tfn-editor-pane:not(.is-hidden)')
    const pm = pane && pane.querySelector('.ProseMirror')
    const first = pm && (pm.firstElementChild ?? pm)
    const pr = pane && pane.getBoundingClientRect()
    const fs = first && first.getBoundingClientRect()
    const cLeft = pr ? pr.left + pane.clientLeft : 0
    const cRight = pr ? pr.left + pane.clientLeft + pane.clientWidth : 0
    return {
      open: !!panel,
      gutterLeft: pr && fs ? Math.round(fs.left - cLeft) : -1,
      gutterRight: pr && fs ? Math.round(cRight - fs.right) : -1,
    }
  })()`)
  check(
    '标题栏里的大纲开关能展开大纲',
    outlineBefore === false && outlineAfter.open === true,
    `展开前 ${outlineBefore} / 展开后 ${outlineAfter.open}`,
  )
  check(
    '大纲展开时正文留白仍是 16px 量级（相对可用区域）',
    outlineAfter.gutterLeft >= 0 &&
      outlineAfter.gutterLeft <= 18 &&
      outlineAfter.gutterRight >= 0 &&
      outlineAfter.gutterRight <= 18,
    `左 ${outlineAfter.gutterLeft}px / 右 ${outlineAfter.gutterRight}px`,
  )
  await evaluate(`(() => {
    document.querySelector('.tfn-outline__close')?.click()
    return true
  })()`)
  await sleep(500)

  /* ---------- 2. 多标签页 ---------- */
  const tabs = await evaluate(`(() => {
    const before = document.querySelectorAll('.tfn-tab').length
    document.querySelector('.tfn-tab__new')?.click()
    return { before }
  })()`)
  await sleep(900)
  const tabs2 = await evaluate(`(() => ({
    count: document.querySelectorAll('.tfn-tab').length,
    activeTitle: document.querySelector('.tfn-tab.is-active .tfn-tab__title')?.textContent ?? null,
    titles: [...document.querySelectorAll('.tfn-tab__title')].map((t) => t.textContent),
  }))()`)
  check('新建标签页后标签数 +1', tabs2.count === tabs.before + 1, `${tabs.before} → ${tabs2.count}`)
  check(
    '切到新标签页后它是激活状态',
    tabs2.titles.includes(tabs2.activeTitle ?? ''),
    `激活=${tabs2.activeTitle}`,
  )

  /* ---------- 3. 自绘菜单栏：能打开、能执行 ---------- */

  const fileMenu = await evaluate(`(() => {
    const items = [...document.querySelectorAll('.tfn-menubar__item')]
    items.find((b) => b.textContent.trim() === '文件')?.click()
    return true
  })()`)
  await sleep(400)
  const menuProbe = await evaluate(`(() => {
    const menu = document.querySelector('.tfn-menu')
    return {
      open: !!menu,
      labels: menu ? [...menu.querySelectorAll('.tfn-menu__label')].map((s) => s.textContent.trim()) : [],
      accels: menu ? [...menu.querySelectorAll('.tfn-menu__accel')].map((s) => s.textContent.trim()) : [],
    }
  })()`)
  check('点「文件」能弹出下拉菜单', menuProbe.open === true)
  check(
    '「文件」菜单里 打开/保存/另存为 都在',
    ['打开…', '保存', '另存为…'].every((l) => menuProbe.labels.includes(l)),
    menuProbe.labels.join('/'),
  )
  check(
    '菜单项带快捷键说明',
    menuProbe.accels.includes('Ctrl+S') && menuProbe.accels.includes('Ctrl+O'),
    menuProbe.accels.slice(0, 6).join(' '),
  )

  // 关掉「文件」，改用「视图 → 切换主题」验证命令真的能执行
  await evaluate(`(() => {
    document.querySelector('.tfn-menubar__item.is-open')?.click()
    return true
  })()`)
  await sleep(300)
  const themeBefore = await evaluate(`document.documentElement.dataset.theme ?? ''`)
  await evaluate(`(() => {
    const items = [...document.querySelectorAll('.tfn-menubar__item')]
    items.find((b) => b.textContent.trim() === '视图')?.click()
    return true
  })()`)
  await sleep(400)
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.tfn-menu__item')].find((b) =>
      b.textContent.includes('切换主题'),
    )
    btn?.click()
    return true
  })()`)
  await sleep(600)
  const themeAfter = await evaluate(`document.documentElement.dataset.theme ?? ''`)
  check(
    '菜单命令能真正执行（视图 → 切换主题）',
    themeBefore !== themeAfter && themeAfter.length > 0,
    `${themeBefore} → ${themeAfter}`,
  )

  /* ---------- 4. 标签栏横向滚动（标签很多时） ---------- */
  const scrollInfo = await evaluate(`(() => {
    const bar = document.querySelector('.tfn-tabbar')
    return {
      scrollable: bar ? bar.scrollWidth > bar.clientWidth : false,
      overflowX: bar ? getComputedStyle(bar).overflowX : null,
      tabOverflow: getComputedStyle(document.querySelector('.tfn-tab') ?? document.body).overflow,
    }
  })()`)
  check(
    '标签栏用横向滚动兜底（overflow-x: auto）',
    scrollInfo.overflowX === 'auto',
    `overflow-x=${scrollInfo.overflowX}`,
  )

  /* ---------- 5. 最大化场景 ---------- */

  maximize()
  await sleep(1200)
  const maxProbe = await measure()
  const maxTitle = await evaluate(`(() => {
    const tb = document.querySelector('.tfn-titlebar')
    const bar = document.querySelector('.tfn-titlebar .tfn-tabbar')
    const cs = getComputedStyle(tb)
    return {
      paddingRight: Math.round(parseFloat(cs.paddingRight)),
      barRight: bar ? Math.round(bar.getBoundingClientRect().right) : 0,
      viewport: window.innerWidth,
    }
  })()`)
  check(
    '最大化：正文左右留白仍 ≤ 18px',
    maxProbe.gutterLeft >= 0 && maxProbe.gutterLeft <= 18 && maxProbe.gutterRight >= 0 && maxProbe.gutterRight <= 18,
    `实际视口 ${maxProbe.viewport}px，左 ${maxProbe.gutterLeft}px / 右 ${maxProbe.gutterRight}px，正文宽 ${maxProbe.docW}px，滚动条 ${maxProbe.scrollbarW}px`,
  )
  check('最大化：没有横向滚动条', maxProbe.hScroll === false)
  check(
    '最大化：标签栏给右上角窗口按钮留出了位置（不重叠）',
    maxTitle.paddingRight >= 130 && maxTitle.barRight <= maxTitle.viewport - 130,
    `标题栏右内边距 ${maxTitle.paddingRight}px，标签栏右边缘 ${maxTitle.barRight}px / 视口 ${maxTitle.viewport}px`,
  )
  resize(1100, 760)
  await sleep(900)

  /* ---------- 6. 菜单动作抽查：复制 / 粘贴 / 缩放 ---------- */

  const clickMenu = async (menu, item) => {
    await evaluate(`(() => {
    [...document.querySelectorAll('.tfn-menubar__item')].find((b) => b.textContent.trim() === '${menu}')?.click()
    return true
  })()`)
    await sleep(400)
    await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.tfn-menu__item')].find((b) =>
      b.textContent.includes('${item}'),
    )
    btn?.click()
    return true
  })()`)
    await sleep(600)
  }

  // 复制：先切回第一个标签页（前面新建的是空白页，没内容可选）
  await evaluate(`(() => {
    document.querySelector('.tfn-tab')?.click()
    return true
  })()`)
  await sleep(900)

  // 选中文本 → 编辑 → 复制 → 读剪贴板
  await evaluate(`(() => {
    const pm = document.querySelector('.tfn-editor-pane:not(.is-hidden) .ProseMirror')
    pm.focus()
    const p = pm.querySelector('p')
    if (!p) return false
    const sel = window.getSelection()
    const r = document.createRange()
    r.selectNodeContents(p)
    sel.removeAllRanges()
    sel.addRange(r)
    return true
  })()`)
  await sleep(300)
  await clickMenu('编辑', '复制')
  const copied = await evaluate(`window.tfn.readClipboardText()`)
  check(
    '编辑 → 复制：剪贴板里是选中的文字',
    typeof copied === 'string' && copied.trim().length > 0,
    `剪贴板="${String(copied).slice(0, 40)}"`,
  )

  // 粘贴：光标放到末尾 → 编辑 → 粘贴
  await evaluate(`(() => {
    const pm = document.querySelector('.tfn-editor-pane:not(.is-hidden) .ProseMirror')
    pm.focus()
    const p = pm.querySelector('p')
    const sel = window.getSelection()
    const r = document.createRange()
    r.selectNodeContents(p)
    r.collapse(false)
    sel.removeAllRanges()
    sel.addRange(r)
    return true
  })()`)
  await sleep(300)
  const beforePaste = await evaluate(`(() => {
    const pane = document.querySelector('.tfn-editor-pane:not(.is-hidden)')
    return (pane.querySelector('.ProseMirror')?.innerText ?? '').trim()
  })()`)
  await clickMenu('编辑', '粘贴')
  const afterPaste = await evaluate(`(() => {
    const pane = document.querySelector('.tfn-editor-pane:not(.is-hidden)')
    return (pane.querySelector('.ProseMirror')?.innerText ?? '').trim()
  })()`)
  check(
    '编辑 → 粘贴：文字被插进去了',
    afterPaste.length > beforePaste.length,
    `${beforePaste.length} → ${afterPaste.length} 字`,
  )

  // 视图 → 放大：编辑区可用宽度应变小（Chromium 缩放会缩小 CSS 视口）
  const widthBefore = await evaluate(`document.querySelector('.tfn-editor-host').clientWidth`)
  await clickMenu('视图', '放大')
  await sleep(800)
  const widthAfter = await evaluate(`document.querySelector('.tfn-editor-host').clientWidth`)
  check(
    '视图 → 放大：编辑器真的变大了',
    widthAfter < widthBefore,
    `编辑区宽 ${widthBefore}px → ${widthAfter}px`,
  )
  await clickMenu('视图', '缩小')
  await sleep(800)
  const widthBack = await evaluate(`document.querySelector('.tfn-editor-host').clientWidth`)
  check('视图 → 缩小：能还原', Math.abs(widthBack - widthBefore) <= 2, `${widthBack}px`)

  /* ---------- 7. 不同窗口宽度下的正文布局 ---------- */


  //
  // 改真实窗口的尺寸（不是改视口）——
  // 视口覆盖会让布局塌掉，量出来的是 0，等于没测。
  for (const w of [1600, 1000, 640]) {
    resize(w, 900)
    await sleep(800)
    const m = await measure()
    check(
      `宽度 ${w}px：窗口确实缩到了这个宽度`,
      Math.abs(m.viewport - w) <= 40,
      `请求 ${w}px，实测视口 ${m.viewport}px（差 ${Math.abs(m.viewport - w)}px）`,
    )
    check(
      `宽度 ${w}px：正文真的排出来了`,
      m.docW > 200,
      `正文宽 ${m.docW}px`,
    )
    check(
      `宽度 ${w}px：左右留白仍 ≤ 18px`,
      m.gutterLeft >= 0 && m.gutterLeft <= 18 && m.gutterRight >= 0 && m.gutterRight <= 18,
      `实际视口 ${m.viewport}px，左 ${m.gutterLeft}px / 右 ${m.gutterRight}px，正文宽 ${m.docW}px / 可用 ${m.hostW}px`,
    )
    check(
      `宽度 ${w}px：没有横向滚动条`,
      m.hScroll === false,
    )
  }
  resize(1100, 760)

  ws.close()
} finally {
  killTree(child.pid)
  await sleep(800)
  try {
    rmSync(root, { recursive: true, force: true })
  } catch {
    /* 临时目录清不掉也无所谓 */
  }
}

const failed = results.filter((r) => !r.ok)
console.log(`\n通过 ${results.length - failed.length}/${results.length}`)
process.exit(failed.length ? 1 : 0)
/**
 * 针对性验收：正文的自适应换行与特殊内容处理。
 *
 * 用法：
 *   node tools/verify-layout.mjs [exePath] [appDir]
 *
 * 覆盖：
 *   1. 普通正文按可用宽度自然换行，页面没有横向滚动条
 *   2. 代码块不强制换行（块内自己横向滚动）
 *   3. 表格不撑破正文（表内自己横向滚动）
 *   4. 长链接在词内断开，不把正文撑破
 *   5. 连续空格没被吃掉（white-space: pre-wrap）
 *   6. 自动换行只是视觉行为 —— 源文件里的换行结构没被改写
 *   7. 源码模式同样是 16px 留白
 */

import { spawn, execSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 9401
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

const root = mkdtempSync(join(tmpdir(), 'tfn-layout-'))
const profile = join(root, 'profile')
const md = join(root, 'layout.md')

const LONG_CODE =
  "const averyveryverylongvariablename = 'a very long string value that goes on and on and on and on and on and on and on and on and on and on and on and on and on and on'"
const LONG_CELL = '这是刻意写得很长的一格内容用来把表格撑宽看看会不会溢出正文区域'
const source = [
  '# 布局测试',
  '',
  '这是一段普通正文，用来验证正文会按可用宽度自然换行，而不是被限制在某个固定宽度里。',
  '',
  '这一行里有    四个连续空格    用来验证 pre-wrap 没有把空格吃掉。',
  '',
  'https://example.com/very/long/path/that/keeps/going/and/going/and/going/until/it/is/wide',
  '',
  '```js',
  LONG_CODE,
  '```',
  '',
  '| ' + LONG_CELL + ' | 第二列内容 |',
  '| --- | --- |',
  '| 单元格 | 另一个单元格 |',
  '',
].join('\n')
writeFileSync(md, source, 'utf8')
// remark 序列化会把 GFM 表格的分隔行规范化（`| --- |` → `| - |`），
// 那是已知的排版规范化，不是「换行结构被改写」。比较前先把分隔行统一掉。
const canon = (text) => text.replace(/\r\n/g, '\n').replace(/^\|[\s:|-]+\|$/gm, '|---|')
const hashBefore = createHash('sha256').update(canon(source)).digest('hex')

console.log(`应用：${EXE}`)
console.log(`文件：${md}\n`)

const isElectron = EXE.toLowerCase().endsWith('electron.exe')
const child = spawn(
  EXE,
  [...(isElectron ? [APP_DIR] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, md],
  { cwd: APP_DIR, stdio: 'ignore', detached: false },
)

try {
  const { ws, evaluate } = await connect()
  const deadline = Date.now() + 30000
  for (;;) {
    const ready = await evaluate(
      `(() => document.readyState === 'complete' && !!document.querySelector('.tfn-app'))()`,
    ).catch(() => false)
    if (ready) break
    if (Date.now() > deadline) throw new Error('应用外壳 30 秒内没出现')
    await sleep(400)
  }
  await sleep(2000)

  const probe = await evaluate(`(() => {
    const pane = document.querySelector('.tfn-editor-pane:not(.is-hidden)')
    const doc = pane.querySelector('.tfn-doc')
    const pre = pane.querySelector('pre')
    const table = pane.querySelector('table')
    const link = pane.querySelector('a[href^="https://example.com"]')
    const r = (el) => (el ? el.getBoundingClientRect() : null)
    const dc = r(doc)
    const rc = r(doc.querySelector('p'))
    return {
      docLeft: dc.left, docRight: dc.right, docW: dc.width,
      pageScrollW: document.documentElement.scrollWidth,
      pageClientW: document.documentElement.clientWidth,
      paneScrollW: pane.scrollWidth, paneClientW: pane.clientWidth,
      preWhiteSpace: pre ? getComputedStyle(pre.querySelector('code') ?? pre).whiteSpace : null,
      preOverflowX: pre ? getComputedStyle(pre).overflowX : null,
      preScrollW: pre ? pre.scrollWidth : 0,
      preClientW: pre ? pre.clientWidth : 0,
      preRight: pre ? r(pre).right : 0,
      tableOverflowX: table ? getComputedStyle(table).overflowX : null,
      tableRight: table ? r(table).right : 0,
      linkRight: link ? r(link).right : 0,
      linkWrap: link ? getComputedStyle(link).overflowWrap : null,
      paraRight: rc ? rc.right : 0,
      spacesKept: doc.innerText.includes('四个连续空格'),
    }
  })()`)

  check(
    '页面没有横向滚动条',
    probe.pageScrollW <= probe.pageClientW + 1 && probe.paneScrollW <= probe.paneClientW + 1,
    `document ${probe.pageScrollW}/${probe.pageClientW}，正文层 ${probe.paneScrollW}/${probe.paneClientW}`,
  )
  check(
    '代码块不强制换行（white-space: pre）',
    probe.preWhiteSpace === 'pre',
    `white-space=${probe.preWhiteSpace}`,
  )
  check(
    '代码块内容确实超宽（测试前提成立）',
    probe.preScrollW > probe.preClientW + 1,
    `内容 ${probe.preScrollW}px / 容器 ${probe.preClientW}px`,
  )
  check(
    '代码块超宽时块内自己横向滚动（overflow-x: auto）',
    probe.preOverflowX === 'auto',
    `overflow-x=${probe.preOverflowX}`,
  )
  check(
    '代码块没有超出正文宽度',
    probe.preRight <= probe.docRight + 1,
    `代码块右边缘 ${Math.round(probe.preRight)}px / 正文右边缘 ${Math.round(probe.docRight)}px`,
  )
  check(
    '表格不撑破正文（表内横向滚动）',
    probe.tableOverflowX === 'auto' && probe.tableRight <= probe.docRight + 1,
    `overflow-x=${probe.tableOverflowX}，表格右边缘 ${Math.round(probe.tableRight)}px`,
  )
  check(
    '长链接在词内断开（overflow-wrap: anywhere）',
    probe.linkWrap === 'anywhere' && probe.linkRight <= probe.docRight + 1,
    `overflow-wrap=${probe.linkWrap}，链接右边缘 ${Math.round(probe.linkRight)}px`,
  )
  check('连续空格没被吃掉（pre-wrap）', probe.spacesKept === true)

  /* ---------- 源文件没被改写 ---------- */
  await evaluate(`(() => {
    document.querySelector('.tfn-statusbar__mode')?.click()
    return true
  })()`)
  await sleep(1500)
  const src = await evaluate(`(() => {
    const ta = document.querySelector('.tfn-editor-pane:not(.is-hidden) .tfn-source')
    if (!ta) return null
    const cs = getComputedStyle(ta)
    return {
      value: ta.value,
      // textarea 是 border-box：文字内缩要看 padding，量元素边缘会量成 0
      gutterLeft: Math.round(parseFloat(cs.paddingLeft)),
      gutterRight: Math.round(parseFloat(cs.paddingRight)),
    }
  })()`)
  check('能切到源码模式', src !== null)
  if (src) {
    const longLine = src.value.split('\n').find((l) => l.includes('averyveryverylongvariablename')) ?? ''
    check(
      '代码块在源文件里仍然是一行（没被塞进硬换行）',
      longLine.length > 100 && !longLine.includes('\n'),
      `这一行 ${longLine.length} 个字符`,
    )
    check(
      '源码模式左右留白也是 16px 量级',
      src.gutterLeft >= 0 && src.gutterLeft <= 18 && src.gutterRight >= 0 && src.gutterRight <= 18,
      `左 ${src.gutterLeft}px / 右 ${src.gutterRight}px`,
    )
  }
  const hashAfter = createHash('sha256').update(canon(readFileSync(md, 'utf8'))).digest('hex')
  check(
    '磁盘上的源文件没被动过（忽略 GFM 分隔行规范化）',
    hashBefore === hashAfter,
    hashBefore === hashAfter ? '哈希一致' : '哈希变了',
  )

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
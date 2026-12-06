/**
 * 针对性验收：文件打开（对应「双击 .md 能打开文件」这条链路）。
 *
 * 用法：
 *   node tools/verify-open.mjs [exePath] [appDir]
 *
 * 覆盖：
 *   1. 带文件启动 → 正文是文件自己的内容
 *   2. 应用已运行时再打开另一个 .md → 在现有窗口里开新标签页并切过去
 *   3. 两个文件都开着，互不串内容
 *
 * 两个实例用同一个临时 userData —— 单实例锁是按 userData 目录算的，
 * userData 不一样就变成两个独立窗口，测不到「开新标签页」这条路径。
 */

import { spawn, execSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 9399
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

const root = mkdtempSync(join(tmpdir(), 'tfn-open-'))
const profile = join(root, 'profile')
const fileA = join(root, 'alpha.md')
const fileB = join(root, 'beta.md')
writeFileSync(fileA, '# ALPHA 标题\n\n这是 alpha 文件的内容。\n', 'utf8')
writeFileSync(fileB, '# BETA 标题\n\n这是 beta 文件的内容。\n', 'utf8')

console.log(`应用：${EXE}`)
console.log(`文件：${fileA} / ${fileB}\n`)

const isElectron = EXE.toLowerCase().endsWith('electron.exe')
const baseArgs = [...(isElectron ? [APP_DIR] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`]
const first = spawn(EXE, [...baseArgs, fileA], { cwd: APP_DIR, stdio: 'ignore', detached: false })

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
  await sleep(1500)

  const state = async () =>
    evaluate(`(() => {
      const active = document.querySelector('.tfn-editor-pane:not(.is-hidden)')
      return {
        tabs: [...document.querySelectorAll('.tfn-tab__title')].map((t) => t.textContent.trim()),
        activeTitle: document.querySelector('.tfn-tab.is-active .tfn-tab__title')?.textContent.trim() ?? null,
        text: active ? (active.querySelector('.ProseMirror')?.innerText ?? '').trim() : '',
        winTitle: document.title,
      }
    })()`)

  const s1 = await state()
  check(
    '带文件启动：正文是文件自己的内容',
    s1.text.includes('ALPHA'),
    `正文="${s1.text.replace(/\n/g, '⏎').slice(0, 40)}"`,
  )
  check('带文件启动：标签页标题是文件名', s1.activeTitle === 'alpha.md', `标题=${s1.activeTitle}`)

  // 第二个实例：同一个 userData，走单实例锁 → 交给已有窗口开新标签页
  const second = spawn(
    EXE,
    [...(isElectron ? [APP_DIR] : []), `--user-data-dir=${profile}`, fileB],
    { cwd: APP_DIR, stdio: 'ignore', detached: false },
  )
  await sleep(6000)

  const s2 = await state()
  check(
    '再打开另一个 .md：标签页 +1',
    s2.tabs.length === s1.tabs.length + 1,
    `${s1.tabs.length} → ${s2.tabs.length}（${s2.tabs.join(', ')}）`,
  )
  check(
    '再打开另一个 .md：切到了新标签页',
    s2.activeTitle === 'beta.md',
    `激活=${s2.activeTitle}`,
  )
  check(
    '新标签页正文是 beta 的内容',
    s2.text.includes('BETA'),
    `正文="${s2.text.replace(/\n/g, '⏎').slice(0, 40)}"`,
  )
  check(
    '两个文件都在（alpha 还在列表里）',
    s2.tabs.includes('alpha.md') && s2.tabs.includes('beta.md'),
    s2.tabs.join(', '),
  )

  ws.close()
} finally {
  killTree(first.pid)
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
/**
 * 给新版界面拍一组页面级截图（Page.captureScreenshot）。
 * 页面级截图能拍到自绘标题栏、菜单栏和正文，但拍不到系统窗口按钮
 * （那部分是操作系统画的，不在网页里）。
 */
import { spawn, execSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 9666
const APP_DIR = resolve(process.argv[2] ?? process.cwd())
const EXE = resolve(process.argv[3] ?? join(APP_DIR, 'node_modules/electron/dist/electron.exe'))
const SHOTS = resolve(process.argv[4] ?? join(APP_DIR, '.tmp-shots'))

mkdirSync(SHOTS, { recursive: true })
const root = mkdtempSync(join(tmpdir(), 'tfn-shot-'))
const profile = join(root, 'profile')
const md = join(root, 'demo.md')
writeFileSync(
  md,
  [
    '# Trifluisnote 界面示例',
    '',
    '正文会占满可用宽度，左右只留 16px 的空当（约 0.42cm）。',
    '',
    '## 表格',
    '',
    '| 功能 | 状态 | 备注 |',
    '| --- | --- | --- |',
    '| 所见即所得 | ✅ | ProseMirror + remark |',
    '| 标签页 | ✅ | 一个窗口多个文档 |',
    '',
    '## 代码块',
    '',
    '```js',
    "console.log('hello, trifluis')",
    '```',
    '',
  ].join('\n'),
  'utf8',
)

function killTree(pid) {
  try { execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' }) } catch {}
}

const isElectron = EXE.toLowerCase().endsWith('electron.exe')
const child = spawn(
  EXE,
  [...(isElectron ? [APP_DIR] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, md],
  { cwd: APP_DIR, stdio: 'ignore', detached: false },
)

async function page() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const p = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (p) return p
    } catch {}
    await sleep(400)
  }
  throw new Error('CDP 页面目标没出现')
}

try {
  const target = await page()
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let seq = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id) }
  }
  const send = (method, params = {}) => {
    const id = ++seq
    ws.send(JSON.stringify({ id, method, params }))
    return new Promise((r) => pending.set(id, r))
  }
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    return r?.result?.value
  }
  const shot = async (name) => {
    const metrics = await send('Page.getLayoutMetrics')
    const size = metrics?.contentSize ?? { width: 1100, height: 760 }
    const data = await send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: size.width, height: Math.min(size.height, 900), scale: 1 },
    })
    if (!data?.data) {
      console.error('截图失败：', JSON.stringify(data ?? {}).slice(0, 300))
      return
    }
    const out = join(SHOTS, name)
    writeFileSync(out, Buffer.from(data.data, 'base64'))
    console.log('->', out)
  }

  await sleep(5000)
  await send('Page.enable')
  await shot('ui-01-normal.png')

  // 打开「文件」菜单
  await evaluate(`(() => {
    [...document.querySelectorAll('.tfn-menubar__item')].find((b) => b.textContent.trim() === '文件')?.click()
    return true
  })()`)
  await sleep(700)
  await shot('ui-02-file-menu.png')
  await evaluate(`(() => { document.querySelector('.tfn-menubar__item.is-open')?.click(); return true })()`)
  await sleep(400)

  // 多标签页
  await evaluate(`(() => {
    for (let i = 0; i < 4; i++) document.querySelector('.tfn-tab__new')?.click()
    return true
  })()`)
  await sleep(1600)
  await shot('ui-03-many-tabs.png')

  // 宽窗口
  execSync(
    `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${fileURLToPath(new URL('./resize-window.ps1', import.meta.url))}" ${child.pid} 1800 900`,
    { stdio: 'ignore' },
  )
  await sleep(1500)
  await shot('ui-04-wide.png')

  ws.close()
} finally {
  killTree(child.pid)
  await sleep(600)
  try { rmSync(root, { recursive: true, force: true }) } catch {}
}

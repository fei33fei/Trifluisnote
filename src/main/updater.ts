import { dirname } from 'node:path'
import { app, BrowserWindow, dialog } from 'electron'
import type { MessageBoxOptions } from 'electron'
import electronUpdater from 'electron-updater'
import type { NsisUpdater, ProgressInfo, UpdateDownloadedEvent, UpdateInfo } from 'electron-updater'

/**
 * GitHub 更新（electron-updater）。
 *
 * 查的是仓库的 Release：装好的程序启动后自动查一次，
 * 「帮助 → 检查更新…」可以手动再查。发现新版本就在软件里下载，
 * 下完直接静默安装并重启，不用自己去网页上找安装包。
 *
 * 三个前提必须成立，否则这里直接给出人话提示，不去撞错误：
 *   - 必须是打包后的程序（开发模式下没有 app-update.yml）；
 *   - 便携版不能自动更新（它不写注册表，安装器无处可装）；
 *   - 目标目录跟着当前 exe 走，否则更新会装到默认目录里变成两份。
 */

// electron-updater 是 CommonJS 包，主进程产物是 ESM：
// 具名导入在 Node 的 CJS 互操作下不一定解析得到，走默认导入再取字段最稳。
const { autoUpdater } = electronUpdater

/** 状态小窗：原生对话框没有进度条，下载过程只能自己画一个。 */
let statusWindow: BrowserWindow | null = null
let lastText = ''
let lastPercent = 0

/** 同一时刻只允许一次检查 / 下载。 */
let busy = false
/** 这次检查是不是用户手动点的（手动才回报「已是最新」和失败原因）。 */
let manual = true
/** 这次检查有没有收到过 electron-updater 的事件。 */
let sawEvent = false
let bound = false

const STATUS_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>Trifluisnote</title>
<style>
  html, body { margin: 0; height: 100%; background: #fff; color: #1f2328;
    font-family: "Segoe UI", "Microsoft YaHei", sans-serif; }
  .wrap { box-sizing: border-box; height: 100%; padding: 22px 24px;
    display: flex; flex-direction: column; justify-content: center; gap: 14px; }
  .msg { font-size: 14px; line-height: 1.6; }
  .bar { height: 6px; border-radius: 3px; background: #e5e7eb; overflow: hidden; }
  .fill { height: 100%; width: 0; background: #3b82f6; transition: width .15s linear; }
</style></head>
<body><div class="wrap">
  <div class="msg" id="msg">正在检查更新…</div>
  <div class="bar"><div class="fill" id="fill"></div></div>
</div>
<script>
  window.__set = function (text, pct) {
    document.getElementById('msg').textContent = text;
    document.getElementById('fill').style.width = pct + '%';
  };
</script></body></html>`

function currentParent(): BrowserWindow | null {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  return win && !win.isDestroyed() ? win : null
}

function closeStatus(): void {
  const win = statusWindow
  statusWindow = null
  if (win && !win.isDestroyed()) win.destroy()
}

function renderStatus(): void {
  const win = statusWindow
  if (!win || win.isDestroyed()) return
  void win.webContents
    .executeJavaScript(`window.__set(${JSON.stringify(lastText)}, ${lastPercent})`)
    .catch(() => undefined)
}

function openStatus(title: string): void {
  closeStatus()
  const parent = currentParent()
  const win = new BrowserWindow({
    width: 420,
    height: 150,
    title,
    parent: parent ?? undefined,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  win.setMenuBarVisibility(false)
  win.on('closed', () => {
    if (statusWindow === win) statusWindow = null
  })
  statusWindow = win
  void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(STATUS_HTML)}`)
  win.webContents.once('did-finish-load', () => renderStatus())
}

function setStatus(text: string, percent = 0): void {
  lastText = text
  lastPercent = Math.max(0, Math.min(100, percent))
  renderStatus()
}

async function ask(options: MessageBoxOptions): Promise<number> {
  const parent = currentParent()
  const result = parent
    ? await dialog.showMessageBox(parent, options)
    : await dialog.showMessageBox(options)
  return result.response
}

function releaseNotesText(info: UpdateInfo): string {
  const notes = info.releaseNotes
  if (typeof notes === 'string') return notes.trim()
  if (Array.isArray(notes)) {
    return notes
      .map((n) => [n.version, n.note].filter(Boolean).join('\n'))
      .join('\n\n')
      .trim()
  }
  return ''
}

function bind(): void {
  if (bound) return
  bound = true

  // 查到了先问，用户同意才下载；下完再问一次才装。
  autoUpdater.autoDownload = false
  // 选了「稍后」的话，退出程序时顺手装掉。
  autoUpdater.autoInstallOnAppQuit = true

  if (process.platform === 'win32') {
    // 装到当前程序所在目录。安装器默认会装回默认目录，
    // 装过自定义目录的用户更新完会多出一份。
    ;(autoUpdater as NsisUpdater).installDirectory = dirname(process.execPath)
  }

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    sawEvent = true
    void onUpdateAvailable(info)
  })
  autoUpdater.on('update-not-available', () => {
    sawEvent = true
    void onUpToDate()
  })
  autoUpdater.on('download-progress', (progress: ProgressInfo) => {
    setStatus(`正在下载更新… ${Math.round(progress.percent)}%`, progress.percent)
  })
  autoUpdater.on('update-downloaded', (event: UpdateDownloadedEvent) => {
    sawEvent = true
    void onDownloaded(event)
  })
  autoUpdater.on('error', (err: Error) => {
    void onError(err)
  })
}

async function onUpdateAvailable(info: UpdateInfo): Promise<void> {
  closeStatus()
  const notes = releaseNotesText(info)
  const choice = await ask({
    type: 'info',
    title: '发现新版本',
    message: `发现新版本 ${info.version}`,
    detail: [
      `当前版本 ${app.getVersion()}`,
      notes,
      '现在就在软件里下载并安装吗？',
    ]
      .filter(Boolean)
      .join('\n\n'),
    buttons: ['立即更新', '以后再说'],
    defaultId: 0,
    cancelId: 1,
  })

  if (choice !== 0) {
    busy = false
    return
  }

  openStatus('正在更新 Trifluisnote')
  setStatus('正在下载更新… 0%', 0)
  try {
    await autoUpdater.downloadUpdate()
  } catch (err) {
    await onError(err as Error)
  }
}

async function onUpToDate(): Promise<void> {
  closeStatus()
  busy = false
  if (!manual) return
  await ask({
    type: 'info',
    title: '检查更新',
    message: '当前已是最新版本',
    detail: `当前版本 ${app.getVersion()}`,
    buttons: ['确定'],
  })
}

async function onDownloaded(event: UpdateDownloadedEvent): Promise<void> {
  closeStatus()
  busy = false
  const choice = await ask({
    type: 'info',
    title: '更新已下载',
    message: `新版本 ${event.version} 已下载完成`,
    detail: '现在重启并安装吗？选「稍后」的话，退出程序时会自动安装。',
    buttons: ['立即重启安装', '稍后'],
    defaultId: 0,
    cancelId: 1,
  })
  if (choice === 0) {
    // 静默安装 + 装完自动把程序拉起来。
    setImmediate(() => autoUpdater.quitAndInstall(true, true))
  }
}

async function onError(err: Error): Promise<void> {
  closeStatus()
  busy = false
  if (!manual) {
    // 启动时自动查的：没网、GitHub 连不上都不该弹窗打扰。
    console.error('[updater]', err)
    return
  }
  await ask({
    type: 'error',
    title: '检查更新失败',
    message: '检查更新失败',
    detail: err.message,
    buttons: ['确定'],
  })
}

/**
 * 查一次更新。
 *
 * @param options.manual 用户手动点「检查更新…」时为 true：
 *                       手动才回报「已是最新」和失败原因，自动检查只在真有新版本时出声。
 */
export async function checkForUpdates(options: { manual: boolean }): Promise<void> {
  if (busy) {
    if (options.manual) {
      await ask({
        type: 'info',
        title: '检查更新',
        message: '正在检查更新，请稍候。',
        buttons: ['确定'],
      })
    }
    return
  }

  if (!app.isPackaged) {
    if (options.manual) {
      await ask({
        type: 'info',
        title: '检查更新',
        message: '当前是开发模式，不检查更新。',
        detail: '装成安装版之后才会去 GitHub 查新版本。',
        buttons: ['确定'],
      })
    }
    return
  }

  if (process.env['PORTABLE_EXECUTABLE_DIR']) {
    if (options.manual) {
      await ask({
        type: 'info',
        title: '检查更新',
        message: '便携版不支持自动更新。',
        detail: '请到 GitHub 的 Releases 页面下载新的安装包。',
        buttons: ['确定'],
      })
    }
    return
  }

  busy = true
  manual = options.manual
  sawEvent = false
  bind()

  if (manual) {
    openStatus('检查更新')
    setStatus('正在从 GitHub 检查更新…')
  }

  try {
    const result = await autoUpdater.checkForUpdates()
    if (!result && busy && !sawEvent) {
      await onError(new Error('更新功能不可用：程序里没有更新配置。'))
    }
  } catch (err) {
    await onError(err as Error)
  }
}

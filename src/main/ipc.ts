import { existsSync, statSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron'
import type {
  ExportPayload,
  ExportResult,
  FileEncoding,
  OpenResult,
  SaveResult,
  TabState,
} from '../shared/types'
import { THEMES } from '../shared/theme-css'
import { buildExportHtml, renderPdf } from './export'
import { decodeText, encodeText } from './encoding'
import {
  listRecovery,
  pushAutosave,
  resolveRecovery,
  setAutoSave,
} from './autosave'
import { MENU_SPEC, setAutoSaveChecked } from './menu'
import { checkForUpdates } from './updater'
import { baseUrlFor, embedLocalImages, migrateImages, saveImage } from './images'
import {
  createWindow,
  findEncodingForPath,
  getStartupState,
  syncTabs,
  TITLEBAR_HEIGHT,
} from './windows'

/** Markdown 文件扩展名白名单。 */
const MD_EXT = ['.md', '.markdown', '.mdown', '.mkd', '.mdx', '.txt']

function isMarkdownFile(filePath: string): boolean {
  return MD_EXT.includes(extname(filePath).toLowerCase())
}

/**
 * 读一个 Markdown 文件，返回内容与探测到的编码。
 *
 * 编码探测很关键：老的 md 文件是 GBK，硬按 UTF-8 读就是一篇乱码，
 * 用户会以为「文件打不开」。
 */
async function readMarkdown(filePath: string): Promise<OpenResult> {
  try {
    const buf = await readFile(filePath)
    const { content, encoding } = decodeText(buf)
    return { ok: true, filePath, content, encoding }
  } catch (err) {
    return { ok: false, error: (err as Error).message }
  }
}

export function registerIpc(): void {
  ipcMain.handle('dialog:open', async (event): Promise<OpenResult> => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return { ok: false, error: 'no-window' }

    const result = await dialog.showOpenDialog(win, {
      title: '打开 Markdown 文件',
      properties: ['openFile'],
      filters: [
        { name: 'Markdown', extensions: MD_EXT.map((e) => e.slice(1)) },
        { name: '所有文件', extensions: ['*'] },
      ],
    })

    if (result.canceled || !result.filePaths[0]) return { ok: false }

    return readMarkdown(result.filePaths[0])
  })

  /**
   * 拖放打开：走主进程读取，和「打开…」按钮完全一致。
   *
   * 之前渲染层用 FileReader 自己读，只拿得到 UTF-8，
   * GBK 的老文件拖进来就是乱码，而且拿不到可靠的绝对路径。
   */
  ipcMain.handle('file:read', async (event, filePath: string): Promise<OpenResult> => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return { ok: false, error: 'no-window' }
    if (!filePath || !existsSync(filePath)) return { ok: false, error: '文件不存在' }

    return readMarkdown(filePath)
  })

  ipcMain.handle(
    'file:save',
    async (event, filePath: string, content: string, encoding?: FileEncoding): Promise<SaveResult> => {
      const win = BrowserWindow.fromWebContents(event.sender)
      if (!win) return { ok: false, error: 'no-window' }
      try {
        // 按原文件的编码写回，避免把用户的 GBK 文件悄悄改成 UTF-8。
        // 调用方没带编码时，按窗口里这个文件的标签页查。
        const target = encoding ?? findEncodingForPath(win, filePath) ?? 'utf8'
        await writeFile(filePath, encodeText(content, target))
        return { ok: true, filePath }
      } catch (err) {
        return { ok: false, error: (err as Error).message }
      }
    },
  )

  ipcMain.handle(
    'file:saveAs',
    async (
      event,
      content: string,
      suggestedName?: string,
      encoding?: FileEncoding,
    ): Promise<SaveResult> => {
      const win = BrowserWindow.fromWebContents(event.sender)
      if (!win) return { ok: false, error: 'no-window' }

      const result = await dialog.showSaveDialog(win, {
        title: '另存为',
        defaultPath: suggestedName ?? '未命名.md',
        filters: [{ name: 'Markdown', extensions: ['md'] }],
      })
      if (result.canceled || !result.filePath) return { ok: false }

      try {
        // 另存为通常意味着换了个目录：把文中指向旧位置的图片搬过去，
        // 并改写成相对路径，文档才能自洽。
        const migrated = await migrateImages(content, result.filePath)
        // 另存为是新文件：统一用无 BOM 的 UTF-8（现代默认，也对所有工具友好）
        await writeFile(result.filePath, encodeText(migrated, encoding ?? 'utf8'))
        return { ok: true, filePath: result.filePath }
      } catch (err) {
        return { ok: false, error: (err as Error).message }
      }
    },
  )

  ipcMain.handle('window:new', (): void => {
    createWindow()
  })

  ipcMain.handle('startup:get', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return win ? getStartupState(win) : null
  })

  ipcMain.handle('tabs:sync', (event, tabs: TabState[], activeTabId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return null
    syncTabs(win, tabs, activeTabId)
    return true
  })

  ipcMain.handle('autosave:push', (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return false
    pushAutosave(payload, win.id)
    return true
  })

  ipcMain.handle('settings:autoSave', (_event, enabled: boolean) => {
    setAutoSave(enabled)
    setAutoSaveChecked(enabled)
    return true
  })

  ipcMain.handle('recovery:list', () => listRecovery())

  ipcMain.handle('recovery:resolve', async (_event, id: string, action: 'restore' | 'discard') => {
    await resolveRecovery(id, action)
    return true
  })

  ipcMain.handle('dialog:confirm', async (event, message: string, detail?: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options = {
      type: 'warning' as const,
      buttons: ['确定', '取消'],
      defaultId: 0,
      cancelId: 1,
      title: 'Trifluisnote',
      message,
      detail,
    }
    const result = win
      ? await dialog.showMessageBox(win, options)
      : await dialog.showMessageBox(options)
    return result.response === 0
  })

  ipcMain.handle('image:save', async (_event, request) => saveImage(request))

  ipcMain.handle('image:baseUrl', (_event, filePath: string | null) => baseUrlFor(filePath))

  ipcMain.handle('app:info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  }))

  ipcMain.handle('shell:reveal', (_event, filePath: string) => {
    shell.showItemInFolder(filePath)
  })

  /**
   * 标题栏按钮配色。
   *
   * 自绘标题栏之后，最小化/最大化/关闭这三个按钮是系统画在内容区
   * 右上角的，配色跟着主题走 —— 深色主题下必须换成浅色，
   * 否则按钮几乎看不见。
   */
  ipcMain.handle('window:titleBarOverlay', (event, symbolColor: string) => {
    if (process.platform !== 'win32') return true
    const win = BrowserWindow.fromWebContents(event.sender)
    // color / height 必须一起给：只传 symbolColor 会把底色重置成默认不透明色，
    // 把标题栏自己的底色盖掉。
    win?.setTitleBarOverlay({
      color: '#00000000',
      symbolColor,
      height: TITLEBAR_HEIGHT,
    })
    return true
  })

  /**
   * 菜单结构。
   *
   * Windows / Linux 走自绘标题栏，系统菜单栏是没有的，
   * 菜单得由渲染层画 —— 这里把结构送过去。
   * macOS 保留原生菜单栏，inApp 为 false。
   */
  ipcMain.handle('menu:spec', () => ({
    menus: MENU_SPEC,
    inApp: process.platform !== 'darwin',
  }))

  /**
   * 渲染层点菜单 → 主进程。
   *
   * 自绘菜单栏在渲染层里，它不直接执行动作，
   * 所以命令原样送回主进程再转给渲染层 ——
   * 和原生菜单走的是同一条通道，逻辑只有一份。
   */
  ipcMain.handle('menu:command', (event, command: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    switch (command) {
      case 'view.resetZoom':
        win?.webContents.setZoomLevel(0)
        return true
      case 'view.zoomIn':
        if (win) win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5)
        return true
      case 'view.zoomOut':
        if (win) win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5)
        return true
      case 'view.toggleFullScreen':
        if (win) win.setFullScreen(!win.isFullScreen())
        return true
      case 'view.reload':
        win?.webContents.reload()
        return true
      case 'view.toggleDevTools':
        win?.webContents.toggleDevTools()
        return true
      case 'app.quit':
        app.quit()
        return true
      case 'file.closeWindow':
        win?.close()
        return true
      case 'help.about':
        // 原生菜单里这一项是直接开浏览器的；自绘菜单走命令通道，得在这里补上
        void shell.openExternal('https://github.com/')
        return true
      case 'help.checkUpdate':
        // 自绘菜单走命令通道：更新逻辑在主进程，直接在这里执行
        void checkForUpdates({ manual: true })
        return true
      default:
        break
    }
    win?.webContents.send('menu:command', command)
    return true
  })

  /** 粘贴用：读剪贴板文本（浏览器不允许脚本直接读剪贴板）。 */
  ipcMain.handle('clipboard:readText', () => clipboard.readText())

  /** 写剪贴板：复制 / 剪切用（网页里的 execCommand('copy') 不可靠） */
  ipcMain.handle('clipboard:writeText', (_event, text: string) => {
    clipboard.writeText(text)
    return true
  })

  ipcMain.handle('theme:list', () => THEMES)

  ipcMain.handle(
    'export:html',
    async (event, payload: ExportPayload, suggestedName: string): Promise<ExportResult> => {
      const win = BrowserWindow.fromWebContents(event.sender)
      if (!win) return { ok: false, error: 'no-window' }

      const result = await dialog.showSaveDialog(win, {
        title: '导出为 HTML',
        defaultPath: suggestedName,
        filters: [{ name: 'HTML 网页', extensions: ['html'] }],
      })
      if (result.canceled || !result.filePath) return { ok: false, canceled: true }

      try {
        const html = await embedLocalImages(payload.html, payload.baseDir ?? null)
        await writeFile(result.filePath, buildExportHtml({ ...payload, html }), 'utf8')
        return { ok: true, filePath: result.filePath }
      } catch (err) {
        return { ok: false, error: (err as Error).message }
      }
    },
  )

  ipcMain.handle(
    'export:pdf',
    async (event, payload: ExportPayload, suggestedName: string): Promise<ExportResult> => {
      const win = BrowserWindow.fromWebContents(event.sender)
      if (!win) return { ok: false, error: 'no-window' }

      const result = await dialog.showSaveDialog(win, {
        title: '导出为 PDF',
        defaultPath: suggestedName,
        filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
      })
      if (result.canceled || !result.filePath) return { ok: false, canceled: true }

      try {
        const html = await embedLocalImages(payload.html, payload.baseDir ?? null)
        const buffer = await renderPdf({ ...payload, html })
        await writeFile(result.filePath, buffer)
        return { ok: true, filePath: result.filePath }
      } catch (err) {
        return { ok: false, error: (err as Error).message }
      }
    },
  )
}

/**
 * 命令行传入的文件路径（双击 .md 文件时由系统传入）。
 *
 * 要处理的几种形态：
 *   - `app.exe "C:\notes\a.md"`        资源管理器双击，最常见
 *   - `app.exe -- "C:\notes\a.md"`     带 `--` 分隔符，路径以 `-` 开头时必须这么写
 *   - `app.exe file:///C:/notes/a.md`  某些来源用 URL 传
 *   - 便携版启动器会把自己的 exe 路径也塞进 argv（见 release 的 NSIS 脚本），
 *     它不是 md，会被扩展名白名单挡掉。
 */
export function filesFromArgv(argv: string[]): string[] {
  const rest = argv.slice(1)
  const separator = rest.indexOf('--')
  const candidates = separator >= 0 ? rest.slice(separator + 1) : rest

  return candidates
    .filter((arg) => !arg.startsWith('-'))
    .map((arg) => {
      if (arg.startsWith('file://')) {
        try {
          return fileURLToPath(arg)
        } catch {
          return ''
        }
      }
      return arg
    })
    .filter((arg) => arg.length > 0)
    .filter((arg) => {
      try {
        return existsSync(arg) && statSync(arg).isFile()
      } catch {
        return false
      }
    })
    .filter(isMarkdownFile)
}

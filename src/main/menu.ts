import { BrowserWindow, Menu, shell } from 'electron'
import type { MenuItemConstructorOptions } from 'electron'
import type { MenuSpec } from '../shared/types'
import { checkForUpdates } from './updater'

/** 主进程自己执行时用的快捷键（渲染层也要处理，两边保持一致）。 */
export const MENU_SPEC: MenuSpec[] = [
  {
    label: '文件',
    items: [
      { id: 'file.newTab', label: '新建标签页', accelerator: 'CmdOrCtrl+T' },
      { id: 'file.newWindow', label: '新建窗口', accelerator: 'CmdOrCtrl+N' },
      { id: 'file.newFile', label: '新建文件', accelerator: 'CmdOrCtrl+Alt+N' },
      { id: '-1', label: '', type: 'separator' },
      { id: 'file.open', label: '打开…', accelerator: 'CmdOrCtrl+O' },
      { id: '-2', label: '', type: 'separator' },
      { id: 'file.save', label: '保存', accelerator: 'CmdOrCtrl+S' },
      { id: 'file.saveAs', label: '另存为…', accelerator: 'CmdOrCtrl+Shift+S' },
      { id: 'file.closeTab', label: '关闭标签页', accelerator: 'CmdOrCtrl+W' },
      { id: 'file.closeWindow', label: '关闭窗口', accelerator: 'CmdOrCtrl+Shift+W' },
      { id: '-3', label: '', type: 'separator' },
      { id: 'file.exportHtml', label: '导出为 HTML…' },
      { id: 'file.exportPdf', label: '导出为 PDF…' },
      { id: '-4', label: '', type: 'separator' },
      { id: 'file.reveal', label: '在文件管理器中显示' },
      { id: '-5', label: '', type: 'separator' },
      { id: 'settings.toggleAutoSave', label: '自动保存', type: 'checkbox', checked: true },
      { id: '-6', label: '', type: 'separator' },
      { id: 'app.quit', label: '退出', accelerator: 'CmdOrCtrl+Q' },
    ],
  },
  {
    label: '编辑',
    items: [
      { id: 'edit.undo', label: '撤销', accelerator: 'CmdOrCtrl+Z' },
      { id: 'edit.redo', label: '重做', accelerator: 'CmdOrCtrl+Shift+Z' },
      { id: '-11', label: '', type: 'separator' },
      { id: 'edit.cut', label: '剪切', accelerator: 'CmdOrCtrl+X' },
      { id: 'edit.copy', label: '复制', accelerator: 'CmdOrCtrl+C' },
      { id: 'edit.paste', label: '粘贴', accelerator: 'CmdOrCtrl+V' },
      { id: 'edit.selectAll', label: '全选', accelerator: 'CmdOrCtrl+A' },
      { id: '-12', label: '', type: 'separator' },
      { id: 'edit.find', label: '查找…', accelerator: 'CmdOrCtrl+F' },
      { id: '-13', label: '', type: 'separator' },
      { id: 'view.toggleSourceMode', label: '源码模式', accelerator: 'CmdOrCtrl+/' },
    ],
  },
  {
    label: '视图',
    items: [
      { id: 'view.nextTab', label: '下一个标签页', accelerator: 'CmdOrCtrl+Tab' },
      { id: 'view.prevTab', label: '上一个标签页', accelerator: 'CmdOrCtrl+Shift+Tab' },
      { id: '-21', label: '', type: 'separator' },
      { id: 'view.toggleOutline', label: '大纲', accelerator: 'CmdOrCtrl+Shift+O' },
      { id: 'view.cycleTheme', label: '切换主题', accelerator: 'CmdOrCtrl+Shift+T' },
      { id: '-22', label: '', type: 'separator' },
      { id: 'view.resetZoom', label: '实际大小' },
      { id: 'view.zoomIn', label: '放大' },
      { id: 'view.zoomOut', label: '缩小' },
      { id: '-23', label: '', type: 'separator' },
      { id: 'view.toggleFullScreen', label: '全屏' },
      { id: 'view.reload', label: '重新加载' },
      { id: 'view.toggleDevTools', label: '开发者工具' },
    ],
  },
  {
    label: '帮助',
    items: [
      { id: 'help.about', label: '关于 Trifluisnote' },
      { id: 'help.checkUpdate', label: '检查更新…' },
    ],
  },
]

/** 把菜单动作转发给渲染层，由渲染层决定如何执行。 */
function send(command: string): void {
  const win = BrowserWindow.getFocusedWindow()
  win?.webContents.send('menu:command', command)
}

export function buildMenu(): Menu {
  const template: MenuItemConstructorOptions[] = MENU_SPEC.map((menu) => ({
    label: menu.label,
    submenu: menu.items.map((item): MenuItemConstructorOptions => {
      if (item.type === 'separator') return { type: 'separator' }
      if (item.id === 'help.about') {
        return {
          label: item.label,
          click: () => void shell.openExternal('https://github.com/'),
        }
      }
      if (item.id === 'help.checkUpdate') {
        return {
          label: item.label,
          click: () => void checkForUpdates({ manual: true }),
        }
      }
      return {
        id: item.id,
        label: item.label,
        accelerator: item.accelerator,
        type: item.type === 'checkbox' ? 'checkbox' : 'normal',
        checked: item.checked,
        click: () => send(item.id),
      }
    }),
  }))

  return Menu.buildFromTemplate(template)
}

/** 同步「自动保存」勾选状态到原生菜单栏。 */
export function setAutoSaveChecked(checked: boolean): void {
  const item = Menu.getApplicationMenu()?.getMenuItemById('settings.toggleAutoSave')
  if (item) item.checked = checked
}

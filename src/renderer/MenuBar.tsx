import { useEffect, useRef, useState } from 'react'
import type { MenuEntry, MenuSpec } from '../shared/types'

export interface MenuBarProps {
  /** 菜单结构（来自主进程，和原生菜单同一份） */
  menus: MenuSpec[]
  /** 勾选项的当前状态：命令名 → 是否勾上 */
  checks: Record<string, boolean>
  /** 点菜单项：命令交给主进程，再转回渲染层执行 */
  onCommand: (command: string) => void
}

/** 把 Electron 的 accelerator 写法翻成给人看的键名。 */
function prettyAccel(accel: string): string {
  return accel
    .split('+')
    .map((k) => {
      if (k === 'CmdOrCtrl') return 'Ctrl'
      if (k === 'Cmd') return 'Cmd'
      if (k === 'Alt') return 'Alt'
      if (k === 'Shift') return 'Shift'
      return k.length === 1 ? k.toUpperCase() : k
    })
    .join('+')
}

/**
 * 自绘菜单栏。
 *
 * 自绘标题栏之后，Windows 上没有系统菜单栏了 ——
 * Electron 的 titleBarStyle: 'hidden' 会把菜单栏一起去掉。
 * 菜单只能自己画，结构和命令都和原生菜单共用同一份，
 * 所以「文件」菜单里的功能和快捷键一个都没少。
 */
export function MenuBar({ menus, checks, onCommand }: MenuBarProps) {
  const [openIndex, setOpenIndex] = useState(-1)
  const barRef = useRef<HTMLDivElement | null>(null)
  /**
   * 打开菜单之前的焦点。
   *
   * 自绘菜单是网页里的按钮，点它会把焦点从编辑器抢走 ——
   * 复制/粘贴/撤销这类动作都要编辑器里有焦点才有效。
   * 所以记住原来的焦点，动作执行前还回去。
   */
  const lastFocusRef = useRef<HTMLElement | null>(null)

  /** 打开 / 切换某个顶级菜单。 */
  const toggleMenu = (index: number) => {
    if (openIndex < 0) {
      lastFocusRef.current = document.activeElement as HTMLElement | null
    }
    setOpenIndex(openIndex === index ? -1 : index)
  }

  /** 点外面或按 Esc 收起。 */
  useEffect(() => {
    if (openIndex < 0) return
    const onDown = (e: MouseEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpenIndex(-1)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenIndex(-1)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [openIndex])

  const renderItem = (item: MenuEntry, key: string) => {
    if (item.type === 'separator') {
      return <div key={key} className="tfn-menu__sep" role="separator" />
    }
    return (
      <button
        key={key}
        className="tfn-menu__item"
        role="menuitem"
        onClick={() => {
          setOpenIndex(-1)
          // 先把焦点还给编辑器，再执行动作：
          // 粘贴 / 复制 / 撤销都要编辑器里有焦点、选区还在。
          lastFocusRef.current?.focus()
          onCommand(item.id)
        }}
        // 按下时不抢焦点，编辑器就一直保持焦点
        onMouseDown={(e) => e.preventDefault()}
      >
        <span className="tfn-menu__check" aria-hidden="true">
          {item.type === 'checkbox' && checks[item.id] ? '✓' : ''}
        </span>
        <span className="tfn-menu__label">{item.label}</span>
        {item.accelerator && (
          <span className="tfn-menu__accel">{prettyAccel(item.accelerator)}</span>
        )}
      </button>
    )
  }

  return (
    <div className="tfn-menubar" ref={barRef} role="menubar">
      {menus.map((menu, i) => (
        <div key={menu.label} className="tfn-menubar__group">
          <button
            className={`tfn-menubar__item${i === openIndex ? ' is-open' : ''}`}
            role="menuitem"
            aria-haspopup="true"
            aria-expanded={i === openIndex}
            onClick={() => toggleMenu(i)}
            // 按下时不抢焦点：编辑器保持焦点，菜单里的复制/粘贴才有目标
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => {
              // 已经打开着的时候，鼠标划过就切到别的菜单
              if (openIndex >= 0) setOpenIndex(i)
            }}
          >
            {menu.label}
          </button>
          {i === openIndex && (
            <div className="tfn-menu" role="menu">
              {menu.items.map((item, idx) => renderItem(item, `${menu.label}-${item.id}-${idx}`))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

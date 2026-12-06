# Trifluisnote

![Trifluisnote 主界面](docs/screenshot.png)

> **所见即所得的 Markdown 桌面编辑器** —— 本地、开箱即用。

[![version](https://img.shields.io/badge/version-v0.3.0-2ea44f?style=flat-square)](https://github.com/fei33fei/Trifluisnote/releases)
[![license](https://img.shields.io/badge/license-MIT-2ea44f?style=flat-square)](./LICENSE)
![platform](https://img.shields.io/badge/platform-Windows%20x64-0078d4?style=flat-square)
![electron](https://img.shields.io/badge/Electron-45-47848F?style=flat-square)
![react](https://img.shields.io/badge/React-19-61dafb?style=flat-square)

输入 Markdown 的同时看到渲染结果，源码模式与所见即所得共用同一份文档模型。
**纯本地运行：文件不出本机，不联网，不订阅。**

> ### 🆕 v0.3.0 已发布
>
> 这一版把「界面」和「到底能不能正常打开 .md」两件事一次修到位：
> **标签页并进标题栏**（应用图标、文件标签页、窗口按钮同一行，省掉一整行）、
> **正文占满可用宽度**（左右各留 16px，不再是大片留白）、**菜单栏自绘**
> （打开 / 保存 / 导出都收进「文件」菜单，不再重复摆一条功能栏），
> 以及**`.md` 文件关联重做**：安装包按实际安装目录重写注册表、打开命令带引号，
> 装到带空格的目录也能双击打开。
>
> 👉 **[⬇ 点此下载 v0.3.0 便携版](https://github.com/fei33fei/Trifluisnote/releases/download/v0.3.0/Trifluisnote-0.3.0-x64-portable.exe)**
> ｜ [⬇ 安装版](https://github.com/fei33fei/Trifluisnote/releases/download/v0.3.0/Trifluisnote-0.3.0-x64-setup.exe)
> ｜ [全部版本](https://github.com/fei33fei/Trifluisnote/releases)

## 目录

- [为什么做这个](#为什么做这个)
- [特性](#特性)
- [快速开始](#快速开始)
- [打开本地已有的 md 文件](#打开本地已有的-md-文件)
- [已知问题：安装目录被移动后 .md 关联失效](#已知问题安装目录被移动后-md-关联失效)
- [安装包与文件关联（v0.3）](#安装包与文件关联v03)
- [v0.3 界面调整](#v03-界面调整)
- [v0.3 踩的坑](#v03-踩的坑)
- [v0.2 功能](#v02-功能)
- [v0.1 功能](#v01-功能)
- [快捷键](#快捷键)
- [开发](#开发)
- [架构](#架构)
- [实现要点](#实现要点五个踩过的坑)
- [v0.2 踩的坑](#v02-踩的坑做标签页--自动保存--图片--公式时)
- [验证](#验证)
- [技术选型](#技术选型)
- [已知限制](#已知限制v03)
- [许可证](#许可证)

## 为什么做这个

市面上的 Markdown 编辑器大多要么收费订阅、要么要联网登录，要么在中文排版和老文件编码上反复翻车。
想写点东西而已，却要先解决一堆前置条件。

Trifluisnote 是为自己写的一个编辑器，目标很直接：

- **打开就能写** —— 下载即用，不联网、不登录。
- **所见即所得，但要可信** —— 渲染结果和源码必须是同一份文档的两种视图，不会出现「预览和源码对不上」。
- **不弄丢用户的文件** —— 老文件是什么编码，保存时就还是什么编码；格式该是什么样，保存后就还是什么样。
- **可自己改** —— 代码结构清晰，四层分层，核心层不依赖 Electron / React，可以单独拿去用。

## 特性

| | |
|---|---|
| 🖊️ **所见即所得** | 输入即渲染，`Ctrl+/` 随时切回源码模式 |
| 🗂️ **窗口内标签页** | `Ctrl+T` 新建、`Ctrl+W` 关闭、`Ctrl+Tab` 切换，每页独立撤销栈 |
| 💾 **自动保存 + 崩溃恢复** | 停笔 2 秒自动写盘（保持原编码），异常退出后提示恢复 |
| 🧮 **数学公式** | `$…$` / `$$…$$` 用 KaTeX 渲染，双击弹框改 LaTeX |
| 🖼️ **图片落盘** | 粘贴 / 拖入的图片存到 `assets/`，导出 HTML 时内嵌成单文件 |
| 📋 **GFM 完整支持** | 表格、任务列表、删除线、自动链接 |
| 🎨 **代码高亮** | 190+ 语言（highlight.js），主题随配色切换 |
| 🗒️ **大纲侧栏** | `Ctrl+Shift+O` 开关，点击标题跳转 |
| 🔍 **查找替换** | `Ctrl+F`，支持全量替换与区分大小写 |
| 🪟 **多窗口** | 记事本式，每窗口一个独立文档 |
| 📤 **导出** | HTML（独立文件，带主题样式）/ PDF（A4，Chromium 排版） |
| 🎨 **主题** | 6 套，浅色 / 深色各三套 |
| 🧩 **编码兼容** | UTF-8 / UTF-8 BOM / UTF-16 / GBK，读时探测、写时按原编码回写 |
| 🔗 **文件关联** | 安装版注册 `.md` 关联，右键「打开方式」直接进 |

## 快速开始

**点下面两个链接，浏览器会直接开始下载**（Windows x64，免安装版和安装包二选一）：

| 版本 | 点击下载 | 说明 |
|---|---|---|
| 🟢 **便携版** | [⬇ Trifluisnote-0.3.0-x64-portable.exe](https://github.com/fei33fei/Trifluisnote/releases/download/v0.3.0/Trifluisnote-0.3.0-x64-portable.exe) | 免安装，双击即用，适合先试用 |
| 🔵 **安装版** | [⬇ Trifluisnote-0.3.0-x64-setup.exe](https://github.com/fei33fei/Trifluisnote/releases/download/v0.3.0/Trifluisnote-0.3.0-x64-setup.exe) | NSIS 安装包，已注册 `.md` 文件关联 |

也可以打开 [Releases 页面](https://github.com/fei33fei/Trifluisnote/releases) 自己挑版本 ——
历史版本都留在那里，每个版本都有便携版和安装包。

> 下载完成后 Windows SmartScreen 可能提示「已保护你的电脑」，点「更多信息」→「仍要运行」即可
> （未做代码签名，这是开源小工具的常态）。

> `release/` 目录不入库（单个产物 100MB+，超过 GitHub 单文件上限），需要在本地复现时按
> [开发](#开发) 一节执行 `npm run dist:portable` / `npm run dist:nsis`。

下载完双击 exe 即可启动，也可以带上文件路径启动：

```
Trifluisnote.exe D:\notes\my-note.md
```

## 打开本地已有的 md 文件

装完之后有四条路都能打开本地文件，任意一条都走同一套主进程读取逻辑
（所以编码探测、绝对路径、错误提示的行为完全一致）：

| 方式 | 说明 |
|---|---|
| 双击 `.md` 文件 | 安装版注册了文件关联（`.md` → `"…\Trifluisnote.exe" "%1"`）；前提是**装完不要再移动安装目录**，详见下面两节 |
| 右键 → 打开方式 → Trifluisnote | 安装器会写 `Applications\Trifluisnote.exe`，所以这个应用**出现在「打开方式」列表里** |
| 拖进窗口 | 走主进程读取，不是渲染层自己读 |
| `Ctrl+O` / 工具栏「打开」 | 文件选择框 |

> electron-builder 自带的 `APP_ASSOCIATE` 宏只写「扩展名 → ProgID → 打开命令」，
> **不写** `Applications\<exe>`。少了这一项应用就不在「打开方式」列表里，
> 用户右键 md 文件根本找不到它。补写这段注册的是 `build/installer.nsh`。
>
> 同一个宏还有第二个坑：它生成的打开命令里 **exe 路径不带引号**
> （`D:\path\Trifluisnote.exe "%1"`）。装到带空格的目录时双击必然失败。
> v0.3.0 在 `build/installer.nsh` 里用 `customInstall`（它在关联宏之后执行）
> 覆盖成带引号的写法。

### 编码：老文件不是 UTF-8 也能正常打开

国内用户手上「原本就有」的 md 文件绝大多数是 **GBK/GB18030**（记事本、Word 另存、
老工具导出都是这个编码）。按 UTF-8 硬解会整篇乱码，用户看到的就是「文件打不开」。

所以 Trifluisnote 读文件时会先探 BOM、再试严格 UTF-8、失败才退 GBK；
**保存时按读出来时的原编码写回去**，不会把用户的 GBK 文件悄悄改成 UTF-8。
当前文件的编码显示在状态栏里（`UTF-8` / `UTF-8 (BOM)` / `GBK` / `UTF-16 LE`）。

> 唯一例外是「另存为」——那是一个新文件，统一写成无 BOM 的 UTF-8。

## 已知问题：安装目录被移动后 `.md` 关联失效

> 记录时间：2026-12-03。现象由使用者报告，并在本机逐条核对过。
> 下面把**实测到的事实**和**据此推测的原因**分开写 —— 没验证的部分只写成推测，不当结论。

### 已核实的事实

| 项 | 实测结果 |
|---|---|
| 双击 `.md` | 不启动 Trifluisnote；用「打开方式」手动指定同样没有反应 |
| 直接运行安装目录里的 `Trifluisnote.exe` | 正常启动，窗口正常显示，打开 / 编辑 / 保存都正常 |
| `HKCU\Software\Classes\Applications\Trifluisnote.exe\shell\open\command` | `"D:\app\Trifluisnote\Trifluisnote.exe" "%1"` |
| `HKCU\Software\Classes\Markdown Document\shell\open\command` | `D:\app\Trifluisnote\Trifluisnote.exe "%1"`（exe 路径**没有引号**） |
| `HKCU\Software\Classes\Markdown Document\DefaultIcon` | `D:\app\Trifluisnote\resources\md.ico` |
| 上面这些路径指向的目录 | 在本机**不存在**（软件实际在 `D:\Fey\appcode\Trifluisnote`） |
| `HKCU\...\Explorer\FileExts\.md\UserChoice` | `ProgId = Applications\Trifluisnote.exe`，Hash 有效 → 双击走的就是上面那条命令 |
| 卸载注册项 `HKCU\...\Uninstall\{io.trifluisnote.app}_is1` | 不存在 → 装过，但没有留下卸载记录 |
| 开始菜单 / 桌面快捷方式 | 不存在 |
| `HKCU\Software\Classes\.md` 默认值 | `Markdown`（另一个软件的 ProgID）；`OpenWithProgids` 里有 `Markdown Document` |

### 推测（未验证）的原因

「软件目录在安装**之后**被移动过」能解释上面全部现象：安装器把当时的
`$INSTDIR`（`D:\app\Trifluisnote`）写死进了注册表，目录一移动，双击就变成
「去执行一个已经不存在的位置」→ 系统报「找不到文件」。
但「是否真的发生过移动」「移动发生在哪一步」没有独立证据，所以只写成推测。

可以确认的是：**应用本体没坏**，坏掉的是「注册表里写死的绝对路径」这条链路。

### v0.3.0 的处理方式

不再修补旧注册表，改成**用新版安装包重新建立一份完整、有效的安装状态**：

- 安装器在安装时按**实际的** `$INSTDIR` 重新写一遍全部关联 —— 装到哪个目录，注册的路径就是哪个目录；
- 打开命令改成**带引号**的写法，装到带空格的目录（`Program Files`、自选目录）也能双击打开；
- `Applications\Trifluisnote.exe\SupportedTypes` 的值名改成 `.md`（带点），Windows 的「默认应用」界面才认得出它；
- 安装器**不读也不写** `FileExts\.md\UserChoice` —— 系统里已经选好的默认应用保持原样，Trifluisnote 只是作为「可选的打开方式」登记进去；
- 卸载时如果 `.md` 的默认值指着我们，会把它摘掉，不留「指向已删除 ProgID」的悬空默认值。

> ⚠️ 前提仍然是**装完不要再移动安装目录**。注册表里记的是绝对路径，
> 目录一动就失效 —— 这时重跑一次安装包即可修好。

## 安装包与文件关联（v0.3）

安装版在安装时写这几处注册表（全部在 `HKCU`，不需要管理员权限）：

| 键 | 值 | 作用 |
|---|---|---|
| `Classes\.md` | 默认值 = `Markdown Document` | 扩展名 → ProgID |
| `Classes\.md\OpenWithProgids` | `Markdown Document` | 让 Trifluisnote 出现在「打开方式」列表 |
| `Classes\Markdown Document` | `Markdown 文档` | ProgID 本身 |
| `Classes\Markdown Document\shell\open\command` | `"<安装目录>\Trifluisnote.exe" "%1"` | 双击 .md 的实际命令（**带引号**） |
| `Classes\Markdown Document\DefaultIcon` | `"<安装目录>\resources\md.ico"` | .md 的图标 |
| `Classes\Applications\Trifluisnote.exe\shell\open\command` | `"<安装目录>\Trifluisnote.exe" "%1"` | 「打开方式」里那一项的命令 |
| `Classes\Applications\Trifluisnote.exe\SupportedTypes` | `.md` | 声明这个应用能打开 .md |
| `Uninstall\{io.trifluisnote.app}_is1` | 安装信息 | 卸载入口 / 重装时的升级依据 |

写这些键的是 `build/installer.nsh`（`nsis.include`），配置入口在 `electron-builder.yml`
的 `fileAssociations` + `nsis` 段。

**重装换目录**：同一个 `appId`（`io.trifluisnote.app`）的安装包会先跑旧版本的
卸载器清掉自己，再按新目录重新写一遍关联 —— 换目录安装不会留下指向旧路径的残留。

**便携版不写注册表**：便携版走的是另一份 NSIS 脚本，不会调用 `customInstall`，
所以不会出现「打开方式指着一个临时目录」的情况。

## v0.3 界面调整

- **删掉第三行重复功能栏**：打开 / 保存 / 另存为在「文件」菜单里已经有了，
  第三行再摆一遍是重复入口，纯占纵向空间。功能和快捷键一个没少，
  主题选择器挪到了状态栏。
- **标签页并进标题栏**：应用图标、文件标签页、`+`、最小化 / 最大化 / 关闭
  现在在同一行（Windows 隐藏原生标题栏 + `titleBarOverlay`），
  下面一行是自绘菜单（文件 / 编辑 / 视图 / 帮助）。
  标签多时按宽度收缩、文字省略，标签栏横向滚动兜底。
- **正文自适应宽度**：正文占满可用宽度，左右各留 16px（≈0.42cm），不设最大宽度。
  代码块 / 表格自己横向滚动，长链接在词内断开，图片不超过正文宽度。
  换行只是视觉上的 —— 源文件里的换行结构一个字节都不动。

## v0.2 功能

v0.2 解决的心问题只有一个：**让它能当日常主力编辑器用**。
v0.1 能写，但一开多份文档就乱、忘了保存就没了、插图插不进、公式显示不出来。

| 能力 | 说明 |
|---|---|
| 窗口内标签页 | 一个窗口开多个文档，`Ctrl+T` 新建、`Ctrl+W` 关闭、`Ctrl+Tab` 切换；每个标签页有独立编辑器（自己的撤销栈、光标、滚动位置） |
| 自动保存 | 停止输入 2 秒后自动写盘（保持原文件编码），状态栏显示「已自动保存」；菜单「文件 → 自动保存」可开关 |
| 崩溃恢复 | 每次改动都写一份快照到 `userData/recovery/`；异常退出后重启会提示恢复未落盘的内容 |
| 图片落盘 | 粘贴 / 拖入的图片写到文档旁的 `assets/`，markdown 里写相对路径；导出 HTML 时图片内嵌成 data URI，单文件可直接发给别人 |
| 数学公式 | `$…$` / `$$…$$` 由 KaTeX 渲染；双击公式弹出编辑框改 LaTeX 源码，带实时预览 |
| 首启内容 | 安装后第一次启动给一次示例文档，之后一律空白页（重装会再给一次） |

### 标签页：一个窗口开多份文档

`Ctrl+T` 新建标签页，`Ctrl+W` 关闭，`Ctrl+Tab` / `Ctrl+Shift+Tab` 在标签之间循环。
每个标签页挂的是**一个独立的编辑器实例** —— 文档内容、撤销栈、光标位置、滚动位置全都各管各的。

> 为什么要这么重？多个标签页共用一个 ProseMirror 实例的话，切换标签页只是「整篇替换内容」，
> 撤销栈里还留着上一个标签页的步骤 —— 在新标签页按 `Ctrl+Z` 会把上一个标签页的内容撤销回来。
> 代价是内存换正确性，详见 [v0.2 踩的坑](#v02-踩的坑做标签页--自动保存--图片--公式时)。

多窗口仍然保留（`Ctrl+N`），窗口和标签页两个层级并存。

### 自动保存与崩溃恢复

- **自动保存**：停止输入 **2 秒**后自动写盘，写回时**保持原文件编码**（GBK 文件不会被改成 UTF-8）。
  状态栏显示「已自动保存」，菜单「文件 → 自动保存」可以随时关掉。
- **崩溃恢复**：每次改动都会往 `userData/recovery/<sha1>.json` 写一份快照。
  进程被强杀 / 断电之后重启，应用会提示恢复未落盘的内容；
  快照内容与磁盘已经一致时自动静默丢弃，不打扰你。

### 图片：粘贴即用，导出即带走

粘贴或拖入图片 → 自动写到**当前文档旁的 `assets/` 目录**，markdown 里写相对路径：

```markdown
![截图](assets/20261117-143052.png)
```

- 相对路径 = 换台电脑、把这个文件夹拷走，链接照样有效。
- 导出 HTML 时图片会**内嵌成 data URI**，得到一个可以直接发给别人、双击就能看的单文件。
- 「另存为」到新目录时，图片会**搬进新目录**并自动改写相对路径。
- 未命名文档的图片先落在应用数据目录，markdown 记绝对路径；另存为之后会迁到新目录。

### 数学公式：KaTeX 渲染

行内 `$E = mc^2$`、块级 `$$…$$` 都由 KaTeX 渲染。

- 在所见即所得模式下，公式是一个**原子节点**，双击弹出编辑框改 LaTeX 源码，带**实时预览**。
- 在源码模式下直接改 `$…$` 之间的文本即可。
- 输入规则：输入 `$` 后跟内容可以直接敲出公式节点。

## v0.1 功能

| 能力 | 说明 |
|---|---|
| 所见即所得 | 输入 Markdown 的同时看到渲染结果；源码 / 所见即所得随时切换（`Ctrl+/`） |
| GFM | 表格、任务列表、删除线、自动链接 |
| 代码高亮 | 190+ 语言，highlight.js 分词 |
| 大纲侧栏 | `Ctrl+Shift+O` 开关，点击标题跳转 |
| 查找 / 替换 | `Ctrl+F`，支持全量替换、区分大小写 |
| 多窗口 | `Ctrl+N` 新建独立窗口（v0.2 起窗口内是标签页模型） |
| 导出 | HTML（带主题样式的独立文件）与 PDF（A4，Chromium 排版） |
| 主题 | 6 套，工具栏下拉切换；浅色 / 深色各三套 |
| 其它 | 拖放打开、中文菜单、状态栏字数统计 |

### 快捷键

| 快捷键 | 动作 |
|---|---|
| `Ctrl+T` | 新建标签页 |
| `Ctrl+W` | 关闭标签页（只剩一个时关窗口） |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | 下一个 / 上一个标签页 |
| `Ctrl+N` | 新建窗口 |
| `Ctrl+O` | 打开 |
| `Ctrl+S` / `Ctrl+Shift+S` | 保存 / 另存为 |
| `Ctrl+F` | 查找替换 |
| `Ctrl+/` | 源码 / 所见即所得切换 |
| `Ctrl+Shift+O` | 大纲侧栏 |
| `Ctrl+Shift+T` | 切换主题 |

## 开发

```powershell
npm install

npm run dev          # 开发模式（electron-vite）
npm run typecheck    # 类型检查（两个 tsconfig 全绿）
npm run build        # 构建到 out/
npm run start        # 预览构建产物

npm run dist:nsis      # NSIS 安装包
npm run dist:portable  # 单文件便携版
```

要求 Node ≥ 18、npm ≥ 9；Windows 上打包需要 WebView2 与 .NET Framework 4.8（electron-builder 的 NSIS 依赖）。

## 架构

四层，依赖方向自上而下，核心层不碰任何平台 API：

```
src/
├─ core/            编辑器核心层（不依赖 Electron / React）
│  ├─ editor.ts     Milkdown 组装、markdown 读写、统计、查找替换、HTML 序列化
│  ├─ highlight.ts  代码高亮（highlight.js → ProseMirror inline decoration）
│  ├─ outline.ts    大纲提取与跳转
│  ├─ math.ts       数学公式节点（remark-math + KaTeX + 输入规则 + 编辑接口）
│  ├─ image.ts      图片节点（落盘 + 相对路径 ↔ file:// 解析）
│  └─ task-list.ts  GFM 任务列表的可交互复选框（widget decoration）
├─ main/            Electron 主进程
│  ├─ index.ts      单实例锁、启动、菜单装配、退出前落盘
│  ├─ windows.ts    窗口与标签页状态（标签页清单镜像 + 窗口标题）
│  ├─ ipc.ts        文件 / 导出 / 状态 / 自动保存 / 图片 IPC
│  ├─ menu.ts       中文菜单
│  ├─ autosave.ts   自动保存队列 + 崩溃恢复快照
│  ├─ images.ts     图片落盘（assets/）与基准目录
│  ├─ embed.ts      图片路径识别 / 相对路径改写 / data URI 内嵌（纯逻辑）
│  ├─ startup.ts    首启内容（安装后第一次启动给一次示例文档）
│  ├─ encoding.ts   文件编码探测与回写（UTF-8 / BOM / UTF-16 / GBK）
│  └─ export.ts     HTML 模板 + Chromium printToPDF
├─ preload/         contextBridge 暴露的 API
├─ renderer/        React 界面（App / MenuBar / EditorPane / TabBar / MathDialog / OutlinePanel / FindBar）
└─ shared/          主进程与渲染进程共用
   ├─ types.ts      IPC 类型契约
   ├─ hash.ts       内容哈希（判断「这份内容是不是已经落盘」）
   ├─ path.ts       少量路径处理（渲染层拿不到 node:path）
   ├─ encoding.ts   编码名显示（状态栏）
   └─ theme-css.ts  主题变量 + 文档排版 + 代码配色（渲染层与导出共用）
```

打包相关的两个文件：

```
build/
├─ icon.ico / md.ico   应用图标 / 文件关联图标
└─ installer.nsh        补写 Applications\<exe> 注册项（让应用出现在「打开方式」里）
```

**分层约束**：`src/core/` 不 import 任何 Electron / React API；
`src/shared/theme-css.ts` 里的 CSS 字符串同时被渲染层注入和主进程导出使用，
保证「编辑器里看到的」和「导出的」完全一致。

## 实现要点：五个踩过的坑

这五个都不是功能取舍问题，而是 Markdown 编辑器内核的共性陷阱，
照着实现时很容易再踩一遍（对应源码里都有注释）：

1. **内容回灌自激循环**（`src/renderer/App.tsx`）
   Milkdown 的 `markdownUpdated` 回调是 **200ms 防抖**的，载荷是 `latestTr.doc` 的
   序列化结果，**不包含 `appendTransaction` 的产物**（例如 `trailing` 插件补的空段落）；
   而 `readMarkdown(editor)` 读的是当前 state。两者天然可能不相等。
   如果把回调结果写回 state、再用它去驱动编辑器，就会形成
   「改动 → 回灌 → 整篇 `replaceAll` → 再改动」的无限循环 —— 表现为勾选被回滚、
   文档结构被反复重排。
   **解法**：内容通道做成**单向**的。编辑器的变化只写 ref；只有「打开文件 / 新建」
   这类真正的外部替换才会回到 state 并推给编辑器（带自增 token，保证同内容也会重置）。

2. **任务列表复选框「点了没反应」**（`src/core/task-list.ts`）
   两个独立的坑：
   - HTML 规范规定复选框的 `checkedness` 在 click 事件**派发前**翻转（真实点击），
     事件被取消则回滚；而合成的 `el.click()` 走 activation behavior，翻转发生在
     **派发之后**。原生 `<input>` 的翻转时序不受我们控制，
     所以改用 `<span role="checkbox">`，显示完全由文档模型推导。
   - ProseMirror 的 `WidgetType.eq()` 在 `spec.key` 相等时直接判等 → 视图层复用旧 DOM
     → 旧元素上的闭包还持有过期的 `pos` / `attrs`。
     所以用「元素池 + 每次重建手动刷新 `checked` / `data-pos`」，
     点击时再从 `data-pos` 反查**当前** state 里的节点。

3. **保存时把 `-` 列表改写成 `*`**（`src/core/editor.ts`）
   `remark-stringify` v11 的 compiler 是
   `toMarkdown(tree, { ...self.data('settings'), ...options, ... })`，
   `options` 优先级更高，而 Milkdown 恰好把 `remarkStringifyOptionsCtx` 当作 options
   传了进去 —— 所以走 `data('toMarkdown', ...)` 的老写法**根本不生效**。
   正确入口是 `ctx.update(remarkStringifyOptionsCtx, ...)`。

4. **正文留白「点了没反应」**（`src/core/editor.ts` + `src/renderer/EditorPane.tsx`）
   ProseMirror 的 `contenteditable` 只覆盖正文本身，而正文左右两侧的留白、
   正文下方 45vh 的空白都在它**外面**——浏览器不会给这些区域派发编辑事件，
   于是「点击左边空一大片打不进字」「必须精确点到那一行才能编辑」。
   **解法**：在编辑区容器上挂 `mousedown`，当落点不在 `contenteditable` 内时，
   自己把坐标换算成文档位置（先用 `view.posAtCoords()` 精确命中，
   拿不到就按「最近的可编辑块 + 左右」兜底），再 `setSelection` + `focus`。
   行为上：点留白 → 光标落到最近的一行。

5. **老 md 文件「打不开」（其实是乱码）**（`src/main/encoding.ts`）
   `readFileSync(path, 'utf8')` 对 GBK 文件不会报错，只会解出一篇乱码 ——
   而「打不开文件」正是用户对乱码最常见的描述。
   Node 的 `Buffer.from(str, 'gbk')` 不存在（只能解码不能编码），
   所以 GBK 的**回写**必须靠 `iconv-lite`；只解码的话 Node 自带的
   `TextDecoder('gbk')` 就够了（Electron 带完整 ICU）。
   规矩：**读时探编码，写时按原编码写回**，绝不擅自改用户文件的编码。
   另外，拖放打开原来是在渲染层用 `FileReader` 读的（只有 UTF-8），
   现在统一交给主进程，避免两条路径行为不一致。

## v0.2 踩的坑（做标签页 / 自动保存 / 图片 / 公式时）

1. **标签页共享一个编辑器 → 撤销栈串味**
   多个标签页共用一个 ProseMirror 实例时，切换标签页只是「整篇替换内容」，
   撤销栈里还留着上一个标签页的步骤 —— 在新标签页按 `Ctrl+Z` 会把
   上一个标签页的内容撤销回来，甚至把步骤应用到不相干的文档上。
   **解法**：每个标签页挂一个**独立的编辑器实例**（`EditorPane` 一标签页一个），
   文档、撤销栈、光标、滚动位置全都各管各的。代价是内存换正确性。

2. **启动信息被第一次同步冲掉**
   渲染层挂载后会立刻把「当前标签页清单」同步给主进程，而那时清单还是空的 ——
   于是「用文件启动应用，标签页标题却变成『未命名』」。
   **解法**：主进程把「启动时的状态」和「当前状态」分成两份字段，
   启动那份**不可变**，同步只写当前那份。

3. **`$remark()` 返回的是二元组，`.use()` 只摊平一层**
   `$remark('remarkMath', () => remarkMath)` 返回 `[配置 ctx, 插件]`，
   直接塞进 `.use([...])` 会被当成一个插件，数学公式静默不生效。
   **解法**：`...$remark(...)` 摊平后再传。

4. **源码模式下的脏标记不能用编辑器的序列化**
   所见即所得下用 `api.getMarkdown()` 比基线是对的；
   但源码模式下用户改的是 textarea 里的原文，编辑器还停在旧内容 ——
   拿编辑器的序列化去比，会永远判定成「没改动」，自动保存也就不会触发。
   **解法**：按模式分流：源码模式用载荷文本，所见即所得用实时序列化。

5. **图片路径：模型里存相对路径，渲染时才解析**
   如果把绝对路径直接写进文档模型，markdown 里就会留下 `C:/Users/...` 这种
   换台电脑就失效的链接；如果直接把相对路径交给 DOM，编辑器里又显示不出来
   （编辑器跑在 `file://app/index.html` 下，相对路径的基准根本不是文档目录）。
   **解法**：模型里始终是「markdown 该写的样子」，渲染时再按文档目录解析成
   `file://` 绝对地址（`toDOM` 里做），序列化时原样输出。

## v0.3 踩的坑

1. **自绘标题栏的高度必须和 CSS 变量对齐**
   Windows 的最小化 / 最大化 / 关闭按钮是系统画在这一行上的，
   高度对不上按钮就会压住标签栏。主进程的 `TITLEBAR_HEIGHT`（36px）
   与渲染层的 `--tfn-titlebar-h` 必须一起改；
   `verify-ui.mjs` 会量实际高度（实测 36px），并检查标签栏有没有被窗口按钮压住。

2. **自绘菜单栏之后就不能再挂原生菜单**
   Electron 的 `titleBarStyle: 'hidden'` 会把系统菜单栏一起去掉，
   菜单改由渲染层画（`src/renderer/MenuBar.tsx`）。
   这时主进程再 `setApplicationMenu`，同一个快捷键就会被触发两次 ——
   所以只有 macOS 才挂原生菜单（见 `src/main/index.ts`）。

3. **文件关联的两处细节：引号，和值名里的那个点**
   electron-builder 自带的关联宏生成的打开命令**不带引号**，
   装到带空格的目录双击必然失败；`SupportedTypes` 的值名必须写成 `.md`（带点），
   否则 Windows 的「默认应用」界面认不出这个应用对应 `.md`。
   `build/installer.nsh` 在 `customInstall` 里补写这两处，
   并且**不读也不写** `FileExts\.md\UserChoice` —— 系统里已选的默认应用保持原样。

4. **「打开一个文件」和「再打开一个文件」走的是两条路**
   单实例锁拿到的是第二次启动的 argv，主进程把它交给已有窗口的
   `menu:command → file.openPaths`，由渲染层开新标签页；
   渲染层还要判断「这个文件是不是已经开着」—— 开着就切过去，不重复开标签页。

## 验证

没有 GUI 自动化工具时，用 **CDP 探针**做程序化验证：

```powershell
# 1. 以真实 .md 启动（带调试端口）
#    用便携版 exe：它始终是最新构建，不会像 win-unpacked 那样被运行中的实例锁住
$exe = 'release\Trifluisnote-0.3.0-x64-portable.exe'
Start-Process $exe -ArgumentList @($doc, '--remote-debugging-port=9444')

# 2. 探针：DOM 结构、表格、高亮 token、主题切换、查找栏、控制台错误
node tools\cdp-check2.mjs 9444

# 3. 截图（人工复核中文渲染与排版）
node tools\shot-app.mjs 9444 app-shot.png
```

### 回归测试

v0.2 新增的四个脚本（都不依赖 GUI 自动化库，走 CDP / 纯 node）：

```powershell
# v0.2 主回归：标签页 / 数学公式 / 公式编辑 / 图片落盘 / 自动保存（32 项）
node tools\cdp-v02-test.mjs 9444 $env:TEMP\tfn-v02-test.md

# 崩溃恢复：改内容 → 强杀进程 → 重启 → 提示恢复 → 恢复（6 项，自己拉起应用）
node tools\cdp-v02-crash-test.mjs

# 首启内容：干净的 userData 首次有示例文档、之后空白页（4 项）
node tools\test-first-run.mjs

# 图片路径 / 内嵌 / 迁移的纯逻辑单测（17 项）
node tools\test-embed.mjs
```

v0.1 的两个脚本覆盖「打开文件 → 编辑 → 磁盘内容正确」这条链路，
以及保存写回的正确性：

```powershell
# 回归：加载 / 勾选 / 不自激 / 磁盘内容与编辑器一致（15 项）
node tools\cdp-regression.mjs 9444 $env:TEMP\regression-tasklist.md

# 保存链路：勾选 → Ctrl+S → 磁盘写回正确（10 项）
node tools\cdp-save-test.mjs 9445 $env:TEMP\save-test-copy.md
```

### v0.3 新增的验收脚本

```powershell
# 顶部布局：标题栏 + 标签栏合并 / 菜单栏 / 正文留白 / 四档窗口宽度（40 项）
node tools\verify-ui.mjs

# 正文自适应宽度：自然换行 / 代码块 / 表格 / 长链接 / 源码模式留白（12 项）
node tools\verify-layout.mjs

# 文件打开链路：带文件启动 + 运行中再开一个 .md 开新标签页（6 项）
node tools\verify-open.mjs
```

打开链路与编码的端到端回归（自己拉起应用、自造 UTF-8 / UTF-8 BOM / GBK 三种夹具）：

```powershell
node tools\cdp-open-test.mjs        # 8 项：正文正确 / BOM 不残留 / GBK 不乱码 / 保存后仍是 GBK / 窗口标题带文件名
```

> ⚠️ 跑 `verify-fixes.mjs` 这类**真实鼠标 / 键盘**的脚本时，
> 窗口必须在前台可见：Electron 窗口被完全遮挡时 Chromium 会把页面标记成
> `document.hidden`，`requestAnimationFrame` 与定时器一起被节流，
> 脚本会误判成「点不动 / 打不进字」。

开发版、`release\win-unpacked` 与便携版 exe 三者都跑过，**全部通过**。

首轮验收的三项修复另有一个专门的回归脚本（真实鼠标事件 + 真实键盘输入）：

```powershell
# 启动带调试端口的实例后：
node tools\verify-fixes.mjs 9222     # 9 项：查找栏开合 / 标题栏单行与行高 / 留白点击落光标 / 源码模式往返
```

导出链路的端到端验证（HTML + PDF 落盘）：

```powershell
node tools\build-export-test.mjs                                   # 单独打出导出模块
electron.exe tools\export-test-main.cjs                            # 生成 HTML / PDF 样张
electron.exe tools\shot-export.cjs <html> <png>                    # 截图复核
```

> ⚠️ 处理中文文本时**不要**用 PowerShell 5.1 的 `Get-Content -Raw`（默认按系统 GBK 解码），
> 会把 UTF-8 中文读成乱码并写坏文件。用 Node 的 `fs.readFileSync(p, 'utf8')`。

样张产物默认落在 `export-test-out/`（可用 `TFN_EXPORT_OUT` 环境变量或脚本第 1 个参数改写输出目录）。

### 本次发布（v0.3.0）的验证结果

`npm run typecheck` 与 `npm run build` 都通过之后，基于构建产物把上面全部脚本跑了一遍，
合计 **164 项断言全部通过**：

| 脚本 | 结果 | 覆盖 |
|---|---|---|
| `verify-ui` | 40/40 | 标题栏 + 标签栏合并、菜单栏、正文 16px 留白、640 / 1000 / 1600 / 最大化四档宽度 |
| `verify-layout` | 12/12 | 正文自适应宽度、代码块与表格自己横向滚动、长链接词内断开、源码模式留白 |
| `verify-open` | 6/6 | 带文件启动、运行中再开一个 `.md` 开新标签页 |
| `verify-fixes` | 9/9 | 查找栏开合 / 标题栏单行与 36px 行高 / 留白点击落光标 / 源码模式往返 |
| `cdp-v02-test` | 32/32 | 标签页 / 数学公式 / 公式编辑 / 图片落盘 / 自动保存 |
| `cdp-regression` | 15/15 | 打开 → 勾选 → 不自激 → 磁盘内容与编辑器一致 |
| `cdp-save-test` | 10/10 | 勾选 → Ctrl+S → 磁盘写回正确 |
| `cdp-open-test` | 8/8 | UTF-8 / UTF-8 BOM / GBK 三种编码打开与回写 |
| `cdp-v02-crash-test` | 6/6 | 强杀进程 → 重启 → 提示恢复 → 恢复 |
| `cdp-startup-test` | 5/5 | 首启示例文档 / 之后空白页 |
| `test-embed` | 17/17 | 图片路径 / 内嵌 / 迁移的纯逻辑单测 |
| `test-first-run` | 4/4 | 首启标记 |

> `verify-fixes.mjs` 用的是**真实鼠标 / 键盘**事件。窗口被遮挡时 Chromium 会把页面
> 标记成 `document.hidden`，`requestAnimationFrame` 跟着停摆 —— 源码模式靠 rAF 聚焦
> textarea，停摆就聚焦不到，脚本会误判成「源码模式打不进字」。
> 脚本里开了 `Emulation.setFocusEmulationEnabled`，所以在后台也能跑。

## 技术选型

| 层 | 选型 | 理由 |
|---|---|---|
| 编辑器内核 | Milkdown 7（ProseMirror + remark） | Markdown 语义原生、schema 可控；未采用已停维护的 CodeMirror 5 |
| 桌面壳 | Electron 45 + electron-vite | 多窗口、菜单、导出 PDF 一条龙 |
| 界面 | React 19 | — |
| 打包 | electron-builder 26 | NSIS + 便携版双形态 |
| 代码高亮 | highlight.js | 纯 JS、无原生依赖；分词后转成 ProseMirror decoration，文档模型保持纯净 |
| 数学公式 | KaTeX + remark-math | Milkdown 7 的预设里没有数学节点，`remark-math` 负责 markdown 解析/序列化，KaTeX 负责渲染；两者都是纯 JS |
| 编码转换 | iconv-lite | GBK 回写必须靠它（Node 只能解码不能编码） |

## 已知限制（v0.3）

- 数学公式在所见即所得模式下是原子节点，不能直接编辑，要双击弹框改源码（源码模式里可以随便改）
- 未命名文档里的图片先落在应用数据目录，markdown 记绝对路径；「另存为」之后会搬进新目录并改写成相对路径
- 无设置持久化（主题选择每次启动回到默认；主题下拉框在状态栏右侧）
- 表格不支持拖拽调整列宽
- 保存时会按 remark 的默认规则规范化排版（例如表格单元格补齐空格、
  有序列表统一编号），与部分 Markdown 工具的规范化策略不完全一致
- **打开带 GFM 表格的文件也会触发一次自动保存**：remark 序列化时会把分隔行
  （`| --- |` 可能写成 `| - |`）、把单元格补齐空格。表格语义没变，但文件字节会变 ——
  磁盘上留下的是规范化之后的结果
- 自动保存按「停止输入 2 秒」触发，磁盘内容最多比编辑器慢 2 秒

## 许可证

[MIT](LICENSE) © Fey

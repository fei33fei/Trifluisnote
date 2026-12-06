; ---------------------------------------------------------------------------
; 安装器补充脚本（electron-builder nsis.include）
;
; 背景：electron-builder 自带的 APP_ASSOCIATE 宏只写三样东西 ——
;   扩展名 → ProgID、ProgID → 打开命令、ProgID 的图标。
; 它**不写** Software\Classes\Applications\<exe>。少了这一项，
; 应用就不会出现在 Windows 的「打开方式」列表里：
; 右键 md 文件 → 打开方式，列表里没有 Trifluisnote，只能去「选择其他应用」
; 里翻文件夹找 exe。默认关联虽然能用，但用户等于「没装上」。
;
; 这里把缺的键补上，并在卸载时清掉。
;
; 另外：安装时删掉「首次启动标记」，让每次安装之后的第一次启动
; 都能看到一次启动内容（示例文档）；之后启动一律空白页。
;
; 注意：portable 目标用的是另一份 NSIS 脚本（portable.nsi），
; 不会调用 customInstall，所以便携版不会往注册表里写临时路径 ——
; 这点必须保持，否则便携版会把「打开方式」指到一个随时会被清掉的临时目录。
; ---------------------------------------------------------------------------
;
; 【写入时机】electron-builder 模板 installSection.nsh 里：
;     !insertmacro registerFileAssociations   ← 先写扩展名 / ProgID
;     !insertmacro customInstall              ← 后写本脚本
; 所以这里覆盖的同名键一定赢过 electron-builder 写的值。
; 卸载端 uninstaller.nsh 顺序相反（customUnInstall 先，unregister 后）。
; ---------------------------------------------------------------------------

!macro customInstall
  ; --- 1. 应用自身的注册：让它出现在「打开方式」列表里 ---
  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}" "" "${PRODUCT_NAME}"
  ; SupportedTypes 的值名必须带点（Windows 自己写的是 ".md"）。
  ; 少了点，Windows 的「默认应用」界面就找不到这个应用对应 .md。
  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" ".md" "Markdown 文档"
  ; 清掉 0.2 版留下的老写法（值名没有点），别让两条并存。
  DeleteRegValue SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" "md"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"

  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\shell" "" "open"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\shell\open" "" "Open with ${PRODUCT_NAME}"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'

  ; --- 2. 覆盖 ProgID 的打开命令：给 exe 路径补上引号 ---
  ;
  ; electron-builder 26 的 APP_ASSOCIATE 宏生成的是
  ;     "$appExe \"%1\""
  ; NSIS 解析之后落到注册表里是
  ;     D:\path\Trifluisnote.exe "%1"          ← exe 路径没有引号
  ; 装到带空格的目录（Program Files、用户自选目录）时双击会直接失败，
  ; 所以这里用 customInstall 覆盖成带引号的写法。
  WriteRegStr SHELL_CONTEXT "Software\Classes\Markdown Document\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHELL_CONTEXT "Software\Classes\Markdown Document\DefaultIcon" "" '"$INSTDIR\resources\md.ico"'

  ; --- 3. 不碰 Windows 的「默认应用」机制 ---
  ;
  ; FileExts\.md\UserChoice 由 Windows 自己管（带 Hash 校验），
  ; 安装器既不读也不写 —— 用户在系统里选的默认应用保持不变，
  ; Trifluisnote 只是作为「可选的打开方式」登记进去。

  ; 删掉首次启动标记 = 这次安装算「刚装好」，启动内容会再出现一次。
  ; （Windows 路径不区分大小写，Trifluisnote / trifluisnote 是同一个目录。）
  Delete "$APPDATA\Trifluisnote\first-run.done"

  !insertmacro UPDATEFILEASSOC
!macroend

!macro customUnInstall
  ; 如果 .md 的默认 ProgID 指着我们（Markdown Document），把它摘掉。
  ; electron-builder 的 APP_UNASSOCIATE 只删 OpenWithProgids 里的值和
  ; ProgID 键本身，.md 的默认值会留下来指向一个已经不存在的 ProgID ——
  ; 卸载之后双击 .md 就变成「没有程序可以打开」。
  ReadRegStr $R9 SHELL_CONTEXT "Software\Classes\.md" ""
  ${if} $R9 == "Markdown Document"
    DeleteRegValue SHELL_CONTEXT "Software\Classes\.md" ""
  ${endif}

  DeleteRegKey SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}"
!macroend

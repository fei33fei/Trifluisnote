$ErrorActionPreference = 'Stop'
Add-Type @"
using System; using System.Runtime.InteropServices;
public class RS {
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int ht, bool repaint);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
}
"@

# 用法：resize-window.ps1 <pid> <宽> <高>
#
# 必须按 PID 定位：同机可能同时跑着开发版（electron.exe）和打包版
#（Trifluisnote.exe），按标题找第一个会缩错窗口。
# 最大化走另一个脚本 maximize-window.ps1。
$targetPid = [int]$args[0]
$proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
if (-not $proc) { Write-Output 'no-process'; exit 1 }
if ($proc.MainWindowHandle -eq 0) { Write-Output 'no-window-handle'; exit 1 }
[void][RS]::SetForegroundWindow($proc.MainWindowHandle)
[void][RS]::ShowWindow($proc.MainWindowHandle, 9)
[void][RS]::MoveWindow($proc.MainWindowHandle, 40, 40, [int]$args[1], [int]$args[2], $true)
Write-Output 'ok'

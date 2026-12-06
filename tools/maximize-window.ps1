$ErrorActionPreference = 'Stop'
Add-Type @"
using System; using System.Runtime.InteropServices;
public class MX {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
"@

# 用法：maximize-window.ps1 <pid>
#
# 真最大化：SW_MAXIMIZE = 3。
# MoveWindow 只是改大小，窗口状态仍是「普通窗口」，不算最大化场景。
# 单独一个脚本，不去解析宽高，失败面最小。
$targetPid = [int]$args[0]
$proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
if (-not $proc) { Write-Output 'no-process'; exit 1 }
if ($proc.MainWindowHandle -eq 0) { Write-Output 'no-window-handle'; exit 1 }
[void][MX]::SetForegroundWindow($proc.MainWindowHandle)
[void][MX]::ShowWindow($proc.MainWindowHandle, 3)
Write-Output 'ok'

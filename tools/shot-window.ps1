$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W33 {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int ht, bool repaint);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
"@
[void][W33]::SetProcessDPIAware()
$out = $args[0]
# 可选参数：宽 / 高 —— 用来测不同窗口尺寸
$wantW = if ($args.Count -ge 2) { [int]$args[1] } else { 0 }
$wantH = if ($args.Count -ge 3) { [int]$args[2] } else { 0 }
$proc = Get-Process -ErrorAction SilentlyContinue |
  Where-Object { $_.ProcessName -in @('electron','Trifluisnote') -and $_.MainWindowTitle -like '*Trifluisnote*' } |
  Select-Object -First 1
if (-not $proc) { throw '没找到 Trifluisnote 窗口' }
$hwnd = $proc.MainWindowHandle
[void][W33]::ShowWindow($hwnd, 9)
[void][W33]::SetForegroundWindow($hwnd)
Start-Sleep -Milliseconds 700
if ($wantW -gt 0 -and $wantH -gt 0) {
  [void][W33]::MoveWindow($hwnd, 40, 40, $wantW, $wantH, $true)
  Start-Sleep -Milliseconds 900
}
$r = New-Object W33+RECT
[void][W33]::GetWindowRect($hwnd, [ref]$r)
$w = $r.Right - $r.Left; $h = $r.Bottom - $r.Top
$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
#
# 用真实屏幕抓取，不用 PrintWindow：
# PrintWindow 抓不到 DWM 合成的原生菜单行，也抓不到 titleBarOverlay
# 画上去的最小化/最大化/关闭按钮 —— 而这两样正是要验收的东西。
#
$g.CopyFromScreen($r.Left, $r.Top, 0, 0, (New-Object System.Drawing.Size($w, $h)))
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
"-> $out ($w x $h)"
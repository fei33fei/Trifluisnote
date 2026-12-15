param(
  [Parameter(Mandatory = $true)][string]$Source,
  [Parameter(Mandatory = $true)][string]$Out,
  [int[]]$Sizes = @(16, 24, 32, 48, 64, 128, 256)
)

# 把一张方形图片打成多尺寸 .ico（每个尺寸一条 32bpp DIB，AND 掩码全 0，
# 透明度走 alpha 通道）。结构与仓库里原来的 icon.ico 一致。

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$src = [System.Drawing.Image]::FromFile($Source)
$entries = New-Object System.Collections.Generic.List[object]

try {
  foreach ($s in $Sizes) {
    $bmp = New-Object System.Drawing.Bitmap($s, $s, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CompositingQuality = 'HighQuality'
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.PixelOffsetMode = 'HighQuality'
    $g.SmoothingMode = 'HighQuality'
    $g.Clear([System.Drawing.Color]::White)
    $g.DrawImage($src, (New-Object System.Drawing.Rectangle(0, 0, $s, $s)))
    $g.Dispose()

    $rect = New-Object System.Drawing.Rectangle(0, 0, $s, $s)
    $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $stride = $data.Stride
    $px = New-Object byte[] ($stride * $s)
    [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $px, 0, $px.Length)
    $bmp.UnlockBits($data)
    $bmp.Dispose()

    $xorLen = $s * $s * 4
    $maskRow = [int][Math]::Ceiling($s / 32.0) * 4
    $maskLen = $maskRow * $s

    $ms = New-Object System.IO.MemoryStream
    $bw = New-Object System.IO.BinaryWriter($ms)
    $bw.Write([uint32]40)
    $bw.Write([int32]$s)
    $bw.Write([int32]($s * 2))
    $bw.Write([uint16]1)
    $bw.Write([uint16]32)
    $bw.Write([uint32]0)
    $bw.Write([uint32]($xorLen + $maskLen))
    $bw.Write([int32]0)
    $bw.Write([int32]0)
    $bw.Write([uint32]0)
    $bw.Write([uint32]0)
    for ($y = $s - 1; $y -ge 0; $y--) {
      $bw.Write($px, $y * $stride, $s * 4)
    }
    $mask = New-Object byte[] $maskLen
    $bw.Write($mask, 0, $maskLen)
    $bw.Flush()
    $entries.Add([pscustomobject]@{ Size = $s; Data = $ms.ToArray() })
    $bw.Dispose()
    $ms.Dispose()
  }
}
finally {
  $src.Dispose()
}

$fs = [System.IO.File]::Create($Out)
try {
  $bw = New-Object System.IO.BinaryWriter($fs)
  $bw.Write([uint16]0)
  $bw.Write([uint16]1)
  $bw.Write([uint16]$entries.Count)
  $offset = 6 + 16 * $entries.Count
  foreach ($e in $entries) {
    $dim = if ($e.Size -ge 256) { 0 } else { $e.Size }
    $bw.Write([byte]$dim)
    $bw.Write([byte]$dim)
    $bw.Write([byte]0)
    $bw.Write([byte]0)
    $bw.Write([uint16]1)
    $bw.Write([uint16]32)
    $bw.Write([uint32]$e.Data.Length)
    $bw.Write([uint32]$offset)
    $offset += $e.Data.Length
  }
  foreach ($e in $entries) { $bw.Write($e.Data, 0, $e.Data.Length) }
  $bw.Flush()
  $bw.Dispose()
}
finally {
  $fs.Dispose()
}

Write-Output ("wrote {0} ({1} bytes, sizes: {2})" -f $Out, (Get-Item $Out).Length, ($Sizes -join ','))

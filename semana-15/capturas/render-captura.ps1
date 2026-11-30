param(
  [Parameter(Mandatory = $true)][string]$Title,
  [string]$Subtitle = '',
  [Parameter(Mandatory = $true)][string]$InputFile,
  [Parameter(Mandatory = $true)][string]$OutputFile,
  [string]$Prompt = 'PS C:\ServidorWeb>'
)

Add-Type -AssemblyName System.Drawing

function Remove-Ansi([string]$text) {
  return [regex]::Replace($text, '\x1B\[[0-9;]*[a-zA-Z]', '')
}

$rawLines = Get-Content -LiteralPath $InputFile -Encoding UTF8
$lines = @()
foreach ($raw in $rawLines) {
  $clean = (Remove-Ansi $raw).TrimEnd()
  if ($clean.Length -gt 190) {
    $chunks = [regex]::Matches($clean, '.{1,190}')
    foreach ($chunk in $chunks) { $lines += $chunk.Value }
  } else {
    $lines += $clean
  }
}
if ($lines.Count -eq 0) { $lines = @('(sin salida)') }

$width = 1500
$headerHeight = 58
$padding = 26
$lineHeight = 22
$fontSize = 13
$bodyHeight = $padding * 2 + $lines.Count * $lineHeight + 18
$height = $headerHeight + $bodyHeight

$bitmap = New-Object System.Drawing.Bitmap($width, $height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

$background = [System.Drawing.ColorTranslator]::FromHtml('#101418')
$headerColor = [System.Drawing.ColorTranslator]::FromHtml('#1C2430')
$textColor = [System.Drawing.ColorTranslator]::FromHtml('#D7E0EA')
$mutedColor = [System.Drawing.ColorTranslator]::FromHtml('#8B98A8')
$green = [System.Drawing.ColorTranslator]::FromHtml('#7EE787')
$red = [System.Drawing.ColorTranslator]::FromHtml('#FF7B72')
$blue = [System.Drawing.ColorTranslator]::FromHtml('#79C0FF')
$yellow = [System.Drawing.ColorTranslator]::FromHtml('#E3B341')

$graphics.Clear($background)
$graphics.FillRectangle((New-Object System.Drawing.SolidBrush($headerColor)), 0, 0, $width, $headerHeight)

# Botones de ventana.
$dotY = 18
foreach ($dot in @(
    @{ X = 24; Color = '#FF5F57' },
    @{ X = 48; Color = '#FEBC2E' },
    @{ X = 72; Color = '#28C840' }
  )) {
  $brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($dot.Color))
  $graphics.FillEllipse($brush, $dot.X, $dotY, 12, 12)
  $brush.Dispose()
}

$titleFont = New-Object System.Drawing.Font('Segoe UI Semibold', 11)
$subtitleFont = New-Object System.Drawing.Font('Segoe UI', 9)
$monoFont = New-Object System.Drawing.Font('Consolas', $fontSize)
$footerFont = New-Object System.Drawing.Font('Segoe UI', 8)

$titleBrush = New-Object System.Drawing.SolidBrush($textColor)
$mutedBrush = New-Object System.Drawing.SolidBrush($mutedColor)
$graphics.DrawString($Title, $titleFont, $titleBrush, 100, 10)
if ($Subtitle) {
  $graphics.DrawString($Subtitle, $subtitleFont, $mutedBrush, 100, 31)
}

$y = $headerHeight + $padding
foreach ($line in $lines) {
  $color = $textColor
  if ($line -match '\bFAIL\b|ERROR|Traceback') { $color = $red }
  elseif ($line -match '\[OK|passed|superada|pong|successfully') { $color = $green }
  elseif ($line -match '^PS |^> ') { $color = $blue }
  elseif ($line -match '^\s*"') { $color = $yellow }
  $brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml(
      ('#' + $color.R.ToString('X2') + $color.G.ToString('X2') + $color.B.ToString('X2'))
    ))
  $graphics.DrawString($line, $monoFont, $brush, $padding, $y)
  $brush.Dispose()
  $y += $lineHeight
}

$graphics.DrawString('CourseHub API - Semana 15', $footerFont, $mutedBrush, ($width - 190), ($height - 20))

$graphics.Dispose()
$bitmap.Save($OutputFile, [System.Drawing.Imaging.ImageFormat]::Png)
$bitmap.Dispose()
Write-Output "Captura generada: $OutputFile"

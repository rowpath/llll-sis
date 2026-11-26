# DataSource/*.json を、HTML から <script> で読み込める DataSource/*.js に変換する。
# JSON を更新したら再実行すること:  powershell -ExecutionPolicy Bypass -File tools\build-data.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$src = Join-Path $root 'DataSource'
$utf8 = New-Object System.Text.UTF8Encoding $false
foreach ($pair in @(@('cards.json', 'cards.js', 'LLLL_CARDS'), @('songs.json', 'songs.js', 'LLLL_SONGS'))) {
  $in = Join-Path $src $pair[0]
  $json = [IO.File]::ReadAllText($in, [Text.Encoding]::UTF8)
  $count = (ConvertFrom-Json $json).Count  # 壊れた JSON はここで止める
  [IO.File]::WriteAllText((Join-Path $src $pair[1]), "window.$($pair[2]) = $json;`n", $utf8)
  Write-Host "$($pair[0]) -> $($pair[1]) ($count items)"
}

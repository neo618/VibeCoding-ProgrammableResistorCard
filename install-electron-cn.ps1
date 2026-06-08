$ErrorActionPreference = "Stop"
$version = "28.0.0"
$mirror = "https://npmmirror.com/mirrors/electron"

Write-Host "=== 程控电阻卡调试助手 - Electron 国内镜像安装 ==="

Write-Host "[1/3] npm install --ignore-scripts..."
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
Remove-Item -Force package-lock.json -ErrorAction SilentlyContinue
npm install --ignore-scripts

Write-Host "[2/3] 下载并解压 electron npm 包..."
$tgz = "$pwd\electron-$version.tgz"
$npmUrl = "https://registry.npmmirror.com/electron/-/electron-$version.tgz"
Invoke-WebRequest -Uri $npmUrl -OutFile $tgz
Remove-Item package -Recurse -Force -ErrorAction SilentlyContinue
tar -xzf $tgz
Move-Item -Force package node_modules/electron
Remove-Item $tgz
Write-Host "  electron npm 包解压完成"

Write-Host "[3/3] 下载 electron v$version 二进制..."
$dist = "node_modules/electron/dist"
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$binUrl = "$mirror/v$version/electron-v$version-win32-x64.zip"
Invoke-WebRequest -Uri $binUrl -OutFile "$dist/electron.zip"
Expand-Archive -Path "$dist/electron.zip" -DestinationPath $dist -Force
Remove-Item "$dist/electron.zip" -ErrorAction SilentlyContinue
[System.IO.File]::WriteAllText("$pwd\node_modules\electron\path.txt", "electron.exe", [System.Text.Encoding]::ASCII)

Write-Host ""
Write-Host "=== 验证 ==="
$code = @"
const pkg = require('./node_modules/electron/package.json');
console.log('electron:', pkg.version);
console.log('path:', require('./node_modules/electron'));
"@
node -e $code
Write-Host "=== 安装完成 ==="
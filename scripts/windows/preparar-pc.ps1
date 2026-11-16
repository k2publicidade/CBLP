# Prepara um PC Windows para rodar e testar o App CBLP (iPhone e Android simulados).
# Uso: abra o PowerShell na pasta do projeto e rode:  powershell -ExecutionPolicy Bypass -File scripts\windows\preparar-pc.ps1
$ErrorActionPreference = "Stop"

function Tem($cmd) { $null -ne (Get-Command $cmd -ErrorAction SilentlyContinue) }

Write-Host "`n== App CBLP: preparando o computador ==" -ForegroundColor Cyan

if (-not (Tem "winget")) { throw "O winget não foi encontrado. Atualize o 'Instalador de Aplicativo' pela Microsoft Store e rode de novo." }

if (-not (Tem "node")) {
  Write-Host "Instalando Node.js LTS..." -ForegroundColor Yellow
  winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
  $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
}
if (-not (Tem "git")) {
  Write-Host "Instalando Git..." -ForegroundColor Yellow
  winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements
}

Write-Host "Node $(node -v) · npm $(npm -v)" -ForegroundColor Green

Write-Host "Instalando dependências do projeto..." -ForegroundColor Yellow
npm ci

Write-Host "Instalando os navegadores de teste (Chromium = Android, WebKit = iPhone/Safari)..." -ForegroundColor Yellow
npx playwright install chromium webkit

Write-Host "`nPronto. Próximos passos:" -ForegroundColor Green
Write-Host "  1) npm run dev            (deixe esta janela aberta)"
Write-Host "  2) Em outra janela:  npm run ver:iphone    -> abre o app num iPhone 15 simulado (motor do Safari)"
Write-Host "                       npm run ver:android   -> abre o app num Pixel 7 simulado (motor do Chrome)"
Write-Host "  3) Testes automáticos:   npm run test:mobile   (relatório: npm run test:mobile:report)"
Write-Host "  Emulador Android completo: scripts\windows\instalar-emulador-android.ps1"

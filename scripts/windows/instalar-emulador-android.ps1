# Instala o emulador Android oficial (sem o Android Studio inteiro) e cria um Pixel 7 com Android 14.
# Uso (PowerShell como Administrador, na pasta do projeto):
#   powershell -ExecutionPolicy Bypass -File scripts\windows\instalar-emulador-android.ps1
# Requisitos: Windows 10/11 64 bits, virtualização ligada na BIOS, ~12 GB livres.
$ErrorActionPreference = "Stop"
$sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
$tools = Join-Path $sdk "cmdline-tools\latest\bin"

Write-Host "`n== Emulador Android para o App CBLP ==" -ForegroundColor Cyan

# 1. Aceleração de hardware (Windows Hypervisor Platform)
$whpx = Get-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform
if ($whpx.State -ne "Enabled") {
  Write-Host "Ligando a 'Plataforma do Hipervisor do Windows' (necessária para o emulador)..." -ForegroundColor Yellow
  Enable-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform -All -NoRestart | Out-Null
  Write-Host "REINICIE o computador e rode este script de novo." -ForegroundColor Red
  exit 0
}

# 2. Java (exigido pelas ferramentas do Android)
if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
  Write-Host "Instalando Java 17..." -ForegroundColor Yellow
  winget install --id Microsoft.OpenJDK.17 -e --accept-source-agreements --accept-package-agreements
  $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
}

# 3. Ferramentas de linha de comando do Android
if (-not (Test-Path (Join-Path $tools "sdkmanager.bat"))) {
  Write-Host "Baixando as ferramentas do Android SDK..." -ForegroundColor Yellow
  $zip = Join-Path $env:TEMP "cmdline-tools.zip"
  Invoke-WebRequest "https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip" -OutFile $zip
  $tmp = Join-Path $env:TEMP "cmdline-tools-x"
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive $zip $tmp
  New-Item -ItemType Directory -Force (Join-Path $sdk "cmdline-tools") | Out-Null
  Move-Item (Join-Path $tmp "cmdline-tools") (Join-Path $sdk "cmdline-tools\latest")
}
[System.Environment]::SetEnvironmentVariable("ANDROID_HOME", $sdk, "User")
$env:ANDROID_HOME = $sdk
$env:Path += ";$tools;$(Join-Path $sdk 'platform-tools');$(Join-Path $sdk 'emulator')"

# 4. Emulador + imagem do Android 14 com Google (inclui Chrome)
Write-Host "Instalando emulador e imagem do Android 14 (pode levar alguns minutos)..." -ForegroundColor Yellow
"y`ny`ny`ny`ny`ny`ny`n" | & (Join-Path $tools "sdkmanager.bat") --licenses | Out-Null
& (Join-Path $tools "sdkmanager.bat") "platform-tools" "emulator" "system-images;android-34;google_apis_playstore;x86_64"

# 5. Aparelho virtual
$avd = "CBLP_Pixel_7"
$existe = & (Join-Path $sdk "emulator\emulator.exe") -list-avds | Select-String $avd
if (-not $existe) {
  "no" | & (Join-Path $tools "avdmanager.bat") create avd -n $avd -k "system-images;android-34;google_apis_playstore;x86_64" -d "pixel_7"
}

Write-Host "`nPronto. Para testar:" -ForegroundColor Green
Write-Host "  1) npm run dev   (em uma janela)"
Write-Host "  2) scripts\windows\abrir-no-android.ps1   (abre o emulador e o app no Chrome do Android)"

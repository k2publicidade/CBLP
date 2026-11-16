# Liga o emulador Android e abre o App CBLP no Chrome do aparelho virtual.
# Antes: rode `npm run dev` em outra janela.
$ErrorActionPreference = "Stop"
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA "Android\Sdk" }
$adb = Join-Path $sdk "platform-tools\adb.exe"
$emu = Join-Path $sdk "emulator\emulator.exe"
$avd = "CBLP_Pixel_7"

if (-not (& $adb devices | Select-String "emulator-")) {
  Write-Host "Ligando o emulador $avd..." -ForegroundColor Yellow
  Start-Process $emu -ArgumentList "-avd $avd -netdelay none -netspeed full"
  & $adb wait-for-device
  do { Start-Sleep 2; $boot = (& $adb shell getprop sys.boot_completed).Trim() } while ($boot -ne "1")
}

# "localhost" do Android passa a apontar para o seu PC: assim o app roda em contexto seguro
# (service worker e instalação como app funcionam sem certificado).
& $adb reverse tcp:5173 tcp:5173 | Out-Null
& $adb shell am start -a android.intent.action.VIEW -d "http://localhost:5173" com.android.chrome | Out-Null
Write-Host "App aberto no Chrome do emulador. Para instalar como app: menu ⋮ > Adicionar à tela inicial." -ForegroundColor Green

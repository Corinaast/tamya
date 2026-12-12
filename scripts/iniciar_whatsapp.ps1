# Enciende el chatbot Tamya de WhatsApp. El panel (scripts\iniciar.ps1) debe estar encendido.
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\iniciar_whatsapp.ps1
$ErrorActionPreference = "Stop"
$raiz = Split-Path $PSScriptRoot -Parent
$bot = Join-Path $raiz "whatsapp-bot"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "Falta Node.js. Instale la versión LTS desde https://nodejs.org y vuelva a abrir este archivo." -ForegroundColor Red
    exit 1
}
if ([int]((node -v) -replace '^v(\d+)\..*', '$1') -lt 20) {
    Write-Host "Se necesita Node.js 20 o superior. Actualícelo desde https://nodejs.org" -ForegroundColor Red
    exit 1
}
Set-Location $bot
if (-not (Test-Path (Join-Path $bot "node_modules"))) {
    Write-Host "Instalando el chatbot por primera vez (necesita internet)..." -ForegroundColor Yellow
    npm install --no-fund --no-audit
    if ($LASTEXITCODE -ne 0) { Write-Host "No se pudo instalar. Revise su conexión a internet." -ForegroundColor Red; exit 1 }
}
Write-Host "Chatbot Tamya de WhatsApp" -ForegroundColor Green
Write-Host "La primera vez: escanee el codigo QR con el telefono que sera Tamya." -ForegroundColor Green
Write-Host "Deje esta ventana abierta. Detener: Ctrl + C" -ForegroundColor Yellow
node index.js

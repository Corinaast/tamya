# Instala el entorno de TAMYA en Windows (ejecutar una sola vez desde la raíz del proyecto)
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\instalar.ps1
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

Write-Host "1/4 Verificando Python..." -ForegroundColor Cyan
python --version

if (-not (Test-Path ".venv")) {
    Write-Host "2/4 Creando entorno virtual .venv ..." -ForegroundColor Cyan
    python -m venv .venv
} else {
    Write-Host "2/4 El entorno virtual ya existe." -ForegroundColor Cyan
}

Write-Host "3/4 Instalando dependencias..." -ForegroundColor Cyan
& .\.venv\Scripts\python.exe -m pip install --upgrade pip
& .\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "4/4 Se creó el archivo .env a partir de .env.example" -ForegroundColor Cyan
} else {
    Write-Host "4/4 El archivo .env ya existe." -ForegroundColor Cyan
}
Write-Host "Listo. Inicie el sistema con: powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1" -ForegroundColor Green

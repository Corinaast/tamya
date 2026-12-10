# Inicia la API y el panel de TAMYA en http://127.0.0.1:8000
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1
$ErrorActionPreference = "Stop"
$raiz = Split-Path $PSScriptRoot -Parent
$python = Join-Path $raiz ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
    Write-Host "No existe el entorno virtual. Ejecute primero scripts\instalar.ps1" -ForegroundColor Red
    exit 1
}
Set-Location (Join-Path $raiz "backend")
Write-Host "Panel:          http://127.0.0.1:8000" -ForegroundColor Green
Write-Host "Documentación:  http://127.0.0.1:8000/docs" -ForegroundColor Green
Write-Host "Detener:        Ctrl + C" -ForegroundColor Yellow
Start-Process "http://127.0.0.1:8000"
& $python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

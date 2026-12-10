# Ejecuta las pruebas automáticas del backend
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\pruebas.ps1
$raiz = Split-Path $PSScriptRoot -Parent
Set-Location (Join-Path $raiz "backend")
& (Join-Path $raiz ".venv\Scripts\python.exe") -m pytest -v
exit $LASTEXITCODE

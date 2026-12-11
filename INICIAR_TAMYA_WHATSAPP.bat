@echo off
chcp 65001 >nul
title Chatbot Tamya de WhatsApp
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\iniciar_whatsapp.ps1"
echo.
pause

@echo off
chcp 65001 >nul
title CAN1L eSports - Portal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e rode este arquivo de novo.
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando dependencias pela primeira vez...
  call npm install --omit=dev
)

echo.
echo  CAN1L eSports no ar: http://localhost:3000
echo  Feche esta janela para desligar o site.
echo.
start "" http://localhost:3000
node server.js
pause

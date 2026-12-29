@echo off
cd /d "%~dp0"
title Coleccion Pokemon
where node >nul 2>nul
if errorlevel 1 (
  echo No encuentro Node.js. Instalalo desde https://nodejs.org y vuelve a abrir este archivo.
  pause
  exit /b 1
)
echo Preparando la app...
call npm install --omit=dev --no-audit --no-fund
if errorlevel 1 if not exist node_modules (
  echo No se pudo instalar. La primera vez hace falta conexion a internet.
  pause
  exit /b 1
)
set ABRIR=1
node --disable-warning=ExperimentalWarning servidor\index.js
pause

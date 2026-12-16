@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 食安标签通 - 本地预览（免安装版）
set PORT=8765

echo.
echo    食安标签通  本地预览（免安装版，不需要 Python）
echo    地址  http://127.0.0.1:%PORT%/index.html
echo    识别功能要靠这个窗口，关掉窗口网站就停了
echo.

rem 先试 Python（有的话用原方式），没有就用 PowerShell 免安装服务
python -c "import sys" >nul 2>nul
if errorlevel 1 goto ps

start "" /min cmd /c "timeout /t 2 >nul & explorer http://127.0.0.1:%PORT%/index.html"
python -m http.server %PORT% --bind 127.0.0.1
goto end

:ps
start "" /min cmd /c "timeout /t 2 >nul & explorer http://127.0.0.1:%PORT%/index.html"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"

:end

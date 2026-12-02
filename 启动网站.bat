@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PORT=8765
title 食安标签通 - 本地预览

python -c "import sys" >nul 2>nul
if errorlevel 1 goto nopython

echo.
echo    食安标签通  本地预览
echo    地址  http://127.0.0.1:%PORT%/index.html
echo    识别功能要靠这个窗口，关掉窗口网站就停了
echo.

rem 稍等两秒再开浏览器，避免比服务先到
start "" /min cmd /c "timeout /t 2 >nul & explorer http://127.0.0.1:%PORT%/index.html"

python -m http.server %PORT% --bind 127.0.0.1
goto end

:nopython
echo.
echo    没找到 Python，识别功能加载不了模型。
echo    两个办法：
echo      1. 装一个 Python，再双击本文件
echo      2. 直接用线上版本，功能一样：
echo         https://yhandme.github.io/food-label-ai/
echo.
pause

:end

@echo off
title 阅析 - 一键安装

echo ========================================
echo   阅析 - AI网页智能阅读助手 一键安装
echo ========================================
echo.
echo 支持的浏览器：Chrome / Edge / Firefox
echo.

:choose_browser
echo 请选择你的浏览器：
echo   [1] Google Chrome
echo   [2] Microsoft Edge
echo   [3] Mozilla Firefox
set /p BROWSER="输入数字 (1/2/3): "

if "%BROWSER%"=="1" set BUILD_DIR=chrome-mv3-prod & set EXT_URL=chrome://extensions/ & goto install
if "%BROWSER%"=="2" set BUILD_DIR=chrome-mv3-prod & set EXT_URL=edge://extensions/ & goto install
if "%BROWSER%"=="3" set BUILD_DIR=firefox-mv3-prod & set EXT_URL=about:debugging#/runtime/this-firefox & goto install
echo 输入无效，请输入 1、2 或 3
goto choose_browser

:install
set INSTALL_DIR=%LOCALAPPDATA%\Yuexi
echo.
echo 📁 正在复制插件文件到 %INSTALL_DIR%...
if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"
xcopy /E /Y /Q "%~dp0build\%BUILD_DIR%" "%INSTALL_DIR%" >nul
echo ✅ 复制完成

echo.
echo 🔧 正在打开浏览器扩展管理页...
start "" "%EXT_URL%"

echo.
echo ========================================
echo   ✅ 安装文件已就绪！
echo.
if "%BROWSER%"=="3" (
  echo   Firefox 用户请按以下步骤：
  echo   1. 点击「临时加载附加组件」
  echo   2. 选择 %INSTALL_DIR%
  echo   3. 选择任意一个文件（如 manifest.json）
) else (
  echo   请按以下步骤操作：
  echo   1. 在打开的页面中，打开右上角「开发者模式」
  echo   2. 点击左上角「加载已解压的扩展程序」
  echo   3. 选择这个文件夹：
  echo      %INSTALL_DIR%
)
echo.
echo   以后更新插件，重新双击本文件即可。
echo ========================================
echo.
pause

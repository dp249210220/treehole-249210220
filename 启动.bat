@echo off
title 树洞 249210220 一键启动
cd /d "%~dp0"

echo ==================================================
echo    树洞网站 一键启动     学号 249210220
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [错误] 没有检测到 Node.js
  echo        请先安装 https://nodejs.org 后重新双击本文件
  pause
  exit /b 1
)

echo 提示: 请双击本文件启动, 不要直接双击 public 里的 index.html
echo.
echo [1/3] 检查运行环境...

netstat -ano | findstr ":3000" | findstr "LISTENING" >nul
if not errorlevel 1 (
  echo       3000 端口已有服务在跑, 直接复用
  goto tunnel
)

if not exist "node_modules" (
  echo       首次运行, 正在安装依赖, 大约 1 分钟...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo [错误] 依赖安装失败, 请检查网络后重试
    pause
    exit /b 1
  )
) else (
  echo       依赖已就绪
)

echo [2/3] 启动本地服务...
start "treehole-server 别关这个窗口" cmd /c "node server.js & echo. & echo 服务已退出, 按任意键关闭 & pause"
echo       等待服务就绪...

set n=0
:wait
timeout /t 1 >nul
set /a n+=1
powershell -NoProfile -Command "try{ $r=Invoke-WebRequest 'http://localhost:3000/249210220/' -UseBasicParsing -TimeoutSec 2; if($r.StatusCode -eq 200){exit 0}else{exit 1} }catch{ exit 1 }" >nul 2>&1
if not errorlevel 1 goto ready
if %n% lss 15 goto wait

echo.
echo [错误] 服务没有起来, 请查看 treehole-server 窗口里的报错
pause
exit /b 1

:ready
echo       本地地址: http://localhost:3000/249210220/
start "" http://localhost:3000/249210220/

:tunnel
echo [3/3] 建立公网隧道...
if not exist "%LOCALAPPDATA%\ngrok\ngrok.exe" goto nonngrok

netstat -ano | findstr ":4040" | findstr "LISTENING" >nul
if not errorlevel 1 (
  echo       ngrok 已在运行, 直接复用
  goto showurl
)

pushd "%LOCALAPPDATA%\ngrok"
start "treehole-ngrok 别关这个窗口" cmd /k ngrok.exe http 3000 --url=https://hastily-eldest-either.ngrok-free.dev
popd
timeout /t 5 >nul

:showurl
echo.
echo ==================================================
echo   公网地址 (发给别人用这个, 最后的斜杠别丢):
echo   https://hastily-eldest-either.ngrok-free.dev/249210220/
echo.
echo   本机地址: http://localhost:3000/249210220/
echo   第一次打开公网地址会出现 ngrok 的提示页, 点 Visit Site 即可
echo ==================================================
echo.
echo 关掉本窗口不影响服务; 要停止请双击 停止.bat
pause
exit /b 0

:nonngrok
echo       没找到 ngrok, 只在本机运行
start "" http://localhost:3000/249210220/
pause
exit /b 0
@echo off
title 停止树洞服务
echo 正在停止 3000 端口服务与公网隧道...

for /f "tokens=5" %%a in ('netstat -ano ^| findstr :3000 ^| findstr LISTENING') do (
  taskkill /f /pid %%a >nul 2>&1
)
taskkill /f /im ngrok.exe >nul 2>&1

echo 已停止
timeout /t 2 >nul
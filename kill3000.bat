@echo off
cd C:\Users\Hanae\Desktop\rosee
:: Find and kill process on port 3000
for /f "tokens=5" %%a in ('netstat -ano ^| find ":3000" ^| find "LISTEN"') do (
    taskkill /F /PID %%a 2>nul
)
timeout /t 3 /nobreak >nul
echo Port 3000 killed
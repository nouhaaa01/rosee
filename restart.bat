@echo off
cd C:\Users\Hanae\Desktop\rosee
taskkill /F /IM tsx.exe /T 2>nul
timeout /t 2 /nobreak >nul
npm run dev
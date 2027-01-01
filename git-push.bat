@echo off
cd C:\Users\Hanae\Desktop\rosee
git add clear-vite-cache.cjs kill3000.bat restart.bat package-lock.json
git commit -m "feat: add launch scripts and lock file"
git push origin main
echo Push complete
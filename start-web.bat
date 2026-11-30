@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================================
echo   ระบบบัญชีคุมยอดและตัดงบประมาณ (สสจ.นนทบุรี)
echo ============================================================
echo.

if not exist "node_modules" (
  echo กำลังติดตั้งแพ็กเกจครั้งแรก...
  call npm install
)

if not exist "dist\index.html" (
  echo กำลังสร้างไฟล์หน้าเว็บ...
  call npm run build
)

echo กำลังเปิดเซิร์ฟเวอร์ที่ http://localhost:3456 ...
start "" http://localhost:3456
call npm start
pause

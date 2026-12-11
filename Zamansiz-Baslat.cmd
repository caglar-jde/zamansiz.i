@echo off
title Zamansiz - Video Studyosu
cd /d "%~dp0"

echo.
echo  Zamansiz baslatiliyor...
echo  Birkac saniye icinde tarayici acilacak.
echo  Uygulamayi kapatmak icin bu pencereyi kapat.
echo.

rem Sunucu ayaga kalkinca tarayiciyi ac
start "" /min cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:3000"

call npm.cmd run dev

echo.
echo  Sunucu durdu. Bir hata varsa yukarida yaziyor.
pause

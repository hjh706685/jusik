@echo off
chcp 65001 >nul
title Jusik 주식 사이트
cd /d "%~dp0"

echo.
echo  ========================================
echo   Jusik 주식 사이트 시작 중...
echo  ========================================
echo.

echo [1/3] 필요한 라이브러리 확인/설치...
py -m pip install -r backend\requirements.txt -q
if errorlevel 1 (
    echo.
    echo  Python 설치가 필요합니다. https://www.python.org/downloads/
    pause
    exit /b 1
)

echo [2/3] 서버 시작 (백엔드 + 사이트 통합)...
start "Jusik Server" /MIN cmd /c "cd /d "%~dp0backend" && py -m uvicorn main:app --host 127.0.0.1 --port 8000"

echo [3/3] 브라우저 열기...
timeout /t 4 /nobreak >nul
start http://127.0.0.1:8000/

echo.
echo  완료! 브라우저에서 사이트가 열렸습니다.
echo  주소: http://127.0.0.1:8000/
echo.
echo  종료하려면 작업 표시줄의 "Jusik Server" 창을 닫으세요.
echo.
pause

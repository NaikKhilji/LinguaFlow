@echo off
:: ============================================================
::  LinguaFlow — Windows Setup Script
::  Run this once to set up the project on Windows.
::  Double-click or run from Command Prompt as Administrator.
:: ============================================================

title LinguaFlow Setup

echo.
echo  ========================================
echo   LinguaFlow — Windows Setup
echo  ========================================
echo.

:: ── Check Python ────────────────────────────────────────────
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not in PATH.
    echo.
    echo  Please install Python 3.9+ from:
    echo  https://www.python.org/downloads/
    echo.
    echo  IMPORTANT: Check "Add Python to PATH" during install!
    echo.
    pause
    exit /b 1
)
echo [OK] Python found:
python --version

:: ── Check pip ───────────────────────────────────────────────
pip --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] pip not found. Re-install Python with pip included.
    pause
    exit /b 1
)
echo [OK] pip found.

:: ── Check ffmpeg ─────────────────────────────────────────────
echo.
echo [CHECK] Checking for ffmpeg (required for audio processing)...
ffmpeg -version >nul 2>&1
if errorlevel 1 (
    echo.
    echo  [WARNING] ffmpeg is NOT installed or not in PATH.
    echo.
    echo  ffmpeg is required for voice/audio features.
    echo  Download it from: https://ffmpeg.org/download.html
    echo.
    echo  Quick install options:
    echo    - winget: winget install Gyan.FFmpeg
    echo    - choco:  choco install ffmpeg
    echo    - scoop:  scoop install ffmpeg
    echo.
    echo  After installing, re-run this setup script.
    echo  (Text and file translation will still work without ffmpeg.)
    echo.
) else (
    echo [OK] ffmpeg found.
)

:: ── Create virtual environment ───────────────────────────────
echo.
echo [1/5] Creating virtual environment...
if exist venv (
    echo       venv already exists, skipping.
) else (
    python -m venv venv
    if errorlevel 1 (
        echo [ERROR] Failed to create virtual environment.
        pause
        exit /b 1
    )
    echo [OK] Virtual environment created.
)

:: ── Activate venv ────────────────────────────────────────────
echo.
echo [2/5] Activating virtual environment...
call venv\Scripts\activate.bat
if errorlevel 1 (
    echo [ERROR] Could not activate virtual environment.
    pause
    exit /b 1
)
echo [OK] Virtual environment activated.

:: ── Upgrade pip ──────────────────────────────────────────────
echo.
echo [3/5] Upgrading pip...
python -m pip install --upgrade pip --quiet

:: ── Install dependencies ─────────────────────────────────────
echo.
echo [4/5] Installing Python dependencies (this may take a minute)...
pip install -r requirements.txt
if errorlevel 1 (
    echo [ERROR] Dependency installation failed.
    echo         Check your internet connection and try again.
    pause
    exit /b 1
)
echo [OK] All dependencies installed.
echo.
echo [NOTE] If you see "No module named audioop" when running the app,
echo        run: pip install audioop-lts
echo        (This fixes a Python 3.13 compatibility issue with pydub.)

:: ── Create .env and auto-generate SECRET_KEY ─────────────────
echo.
echo [5/5] Setting up environment config...
if not exist .env (
    copy .env.example .env >nul
    echo [OK] Created .env from template.

    :: Auto-generate SECRET_KEY
    for /f "delims=" %%i in ('python -c "import secrets; print(secrets.token_hex(32))"') do set SKEY=%%i
    python -c "
import re
with open('.env', 'r') as f: content = f.read()
content = re.sub(r'SECRET_KEY=.*', 'SECRET_KEY=%SKEY%', content)
with open('.env', 'w') as f: f.write(content)
" >nul 2>&1
    echo [OK] SECRET_KEY auto-generated in .env.
    echo.
    echo  OPTIONAL: For reliable speech-to-text, add your free Groq API key:
    echo    1. Sign up at https://console.groq.com  (free, no credit card)
    echo    2. Create an API key
    echo    3. Open .env in Notepad and set: GROQ_API_KEY=gsk_...
    echo.
) else (
    echo [OK] .env already exists.
)

:: ── Create required directories ──────────────────────────────
if not exist static\audio mkdir static\audio
if not exist uploads mkdir uploads

:: ── Done ─────────────────────────────────────────────────────
echo.
echo  ========================================
echo   Setup Complete!
echo  ========================================
echo.
echo  To start LinguaFlow:
echo    1. Double-click  run.bat
echo    OR
echo    1. Open Command Prompt in this folder
echo    2. Run:  venv\Scripts\activate
echo    3. Run:  python app.py
echo.
echo  Then open http://localhost:5000 in your browser.
echo.

:: ── Ask to run now ───────────────────────────────────────────
set /p RUNNOW="Start the app now? (y/n): "
if /i "%RUNNOW%"=="y" (
    echo.
    echo  Starting LinguaFlow...
    echo  Press Ctrl+C to stop the server.
    echo.
    python app.py
)

pause

@echo off
:: ============================================================
::  LinguaFlow — Windows Run Script
::  Double-click this to start the server after setup.
:: ============================================================

title LinguaFlow Server

echo.
echo  ========================================
echo   LinguaFlow — Starting Server
echo  ========================================
echo.

:: Check venv exists
if not exist venv\Scripts\activate.bat (
    echo [ERROR] Virtual environment not found.
    echo         Please run setup.bat first.
    echo.
    pause
    exit /b 1
)

:: Check .env exists
if not exist .env (
    echo [WARNING] .env file not found. Copying from .env.example...
    copy .env.example .env >nul
    echo          Please edit .env and set your SECRET_KEY.
    echo.
)

:: Ensure output dirs exist
if not exist static\audio mkdir static\audio
if not exist uploads mkdir uploads

:: Activate and run
call venv\Scripts\activate.bat

echo  Server starting at http://localhost:5000
echo  Press Ctrl+C to stop.
echo.

python app.py

pause

# ============================================================
#  LinguaFlow — Windows PowerShell Setup Script
#  Run with: powershell -ExecutionPolicy Bypass -File setup.ps1
# ============================================================

$Host.UI.RawUI.WindowTitle = "LinguaFlow Setup"

Write-Host ""
Write-Host " ========================================" -ForegroundColor Cyan
Write-Host "  LinguaFlow — Windows PowerShell Setup" -ForegroundColor Cyan
Write-Host " ========================================" -ForegroundColor Cyan
Write-Host ""

# ── Check Python ─────────────────────────────────────────────
try {
    $pyVersion = python --version 2>&1
    Write-Host "[OK] $pyVersion found." -ForegroundColor Green
} catch {
    Write-Host "[ERROR] Python not found. Install from https://www.python.org/downloads/" -ForegroundColor Red
    Write-Host "        Tick 'Add Python to PATH' during installation!" -ForegroundColor Yellow
    Read-Host "Press Enter to exit"
    exit 1
}

# ── Check ffmpeg ──────────────────────────────────────────────
Write-Host ""
Write-Host "[CHECK] Checking for ffmpeg (required for voice/audio features)..." -ForegroundColor Yellow
$ffmpegFound = $null
try { $ffmpegFound = Get-Command ffmpeg -ErrorAction Stop } catch {}

if ($null -eq $ffmpegFound) {
    Write-Host ""
    Write-Host "  [WARNING] ffmpeg is NOT installed or not in PATH." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "  ffmpeg is required for voice recording and audio file upload." -ForegroundColor White
    Write-Host "  Text and document translation will still work without it." -ForegroundColor Gray
    Write-Host ""
    Write-Host "  To install ffmpeg (choose one):" -ForegroundColor White
    Write-Host "    winget : winget install Gyan.FFmpeg" -ForegroundColor Cyan
    Write-Host "    choco  : choco install ffmpeg" -ForegroundColor Cyan
    Write-Host "    scoop  : scoop install ffmpeg" -ForegroundColor Cyan
    Write-Host "    manual : https://ffmpeg.org/download.html" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "  After installing, re-run this setup script." -ForegroundColor Gray
    Write-Host ""
} else {
    Write-Host "[OK] ffmpeg found." -ForegroundColor Green
}

# ── Virtual environment ───────────────────────────────────────
Write-Host ""
Write-Host "[1/5] Setting up virtual environment..." -ForegroundColor Yellow
if (Test-Path "venv") {
    Write-Host "      venv already exists, skipping." -ForegroundColor Gray
} else {
    python -m venv venv
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Failed to create venv." -ForegroundColor Red
        exit 1
    }
    Write-Host "[OK] Virtual environment created." -ForegroundColor Green
}

# ── Activate ─────────────────────────────────────────────────
Write-Host ""
Write-Host "[2/5] Activating virtual environment..." -ForegroundColor Yellow
& ".\venv\Scripts\Activate.ps1"
Write-Host "[OK] Activated." -ForegroundColor Green

# ── Upgrade pip ──────────────────────────────────────────────
Write-Host ""
Write-Host "[3/5] Upgrading pip..." -ForegroundColor Yellow
python -m pip install --upgrade pip --quiet
Write-Host "[OK] pip upgraded." -ForegroundColor Green

# ── Install dependencies ──────────────────────────────────────
Write-Host ""
Write-Host "[4/5] Installing dependencies..." -ForegroundColor Yellow
pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Dependency install failed. Check internet and try again." -ForegroundColor Red
    exit 1
}
Write-Host "[OK] All dependencies installed." -ForegroundColor Green
Write-Host ""
Write-Host "  Note: If you see 'No module named audioop' when running the app," -ForegroundColor Gray
Write-Host "        run: pip install audioop-lts" -ForegroundColor Gray
Write-Host "        (Fixes a Python 3.13 compatibility issue with pydub.)" -ForegroundColor Gray

# ── .env setup ───────────────────────────────────────────────
Write-Host ""
Write-Host "[5/5] Configuring environment..." -ForegroundColor Yellow
if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "[OK] .env created from template." -ForegroundColor Green

    # Auto-generate SECRET_KEY and write it into .env
    $secret = python -c "import secrets; print(secrets.token_hex(32))"
    $envContent = Get-Content ".env" -Raw
    $envContent = $envContent -replace "SECRET_KEY=.*", "SECRET_KEY=$secret"
    Set-Content ".env" $envContent -NoNewline
    Write-Host "[OK] SECRET_KEY auto-generated in .env." -ForegroundColor Green

    Write-Host ""
    Write-Host "  OPTIONAL — Reliable Speech-to-Text (free):" -ForegroundColor Cyan
    Write-Host "    1. Go to https://console.groq.com and sign up (free, no credit card)" -ForegroundColor White
    Write-Host "    2. Create an API key" -ForegroundColor White
    Write-Host "    3. Open .env and set: GROQ_API_KEY=gsk_..." -ForegroundColor White
    Write-Host "    Without this, voice features fall back to Google (less reliable)." -ForegroundColor Gray
    Write-Host ""
} else {
    Write-Host "[OK] .env already exists." -ForegroundColor Green
}

# ── Create directories ────────────────────────────────────────
New-Item -ItemType Directory -Force -Path "static\audio" | Out-Null
New-Item -ItemType Directory -Force -Path "uploads" | Out-Null

# ── Done ─────────────────────────────────────────────────────
Write-Host ""
Write-Host " ========================================" -ForegroundColor Cyan
Write-Host "  Setup Complete!" -ForegroundColor Green
Write-Host " ========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Run the app:" -ForegroundColor White
Write-Host "    Double-click run.bat" -ForegroundColor Yellow
Write-Host "    OR: python app.py" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Then open: http://localhost:5000" -ForegroundColor Cyan
Write-Host ""

$start = Read-Host "Start the server now? (y/n)"
if ($start -eq "y" -or $start -eq "Y") {
    Write-Host ""
    Write-Host "  Starting LinguaFlow at http://localhost:5000 ..." -ForegroundColor Cyan
    Write-Host "  Press Ctrl+C to stop." -ForegroundColor Gray
    Write-Host ""
    python app.py
}

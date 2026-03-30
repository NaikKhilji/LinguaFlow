# ⬡ LinguaFlow — Multilingual AI Translation Platform

A full-stack translation web app built with **Flask + SQLite** and a modern dark/light UI.  
Supports text, voice, and file translation across 107 languages.

---

## ✨ Features

| Feature | Details |
|---|---|
| 🔐 Auth | Signup / Login / Logout, PBKDF2-SHA256 hashing, session-based |
| 🌍 Text Translation | 107 languages, auto-detect, debounced auto-translate, Ctrl+Enter |
| 🎤 Voice Input | Live mic recording + audio file upload → Whisper transcription |
| 🔊 Text-to-Speech | gTTS playback, stop button, audio download |
| 📄 File Translation | .txt / .pdf / .docx, drag & drop, downloadable result |
| 📜 History | Paginated, delete single / clear all |
| ⭐ Favorites | Star any translation, dedicated favorites page |
| 🌙 Dark / Light Mode | Persisted to localStorage |
| 📱 Responsive | Mobile-first layout |
| 🧹 Auto Cleanup | Stale TTS audio files removed on startup |

---

## ⚙️ Setup

### 1. Prerequisites
- **Python 3.9+**
- **ffmpeg** (required for audio processing)
  - Ubuntu/Debian: `sudo apt install ffmpeg`
  - macOS: `brew install ffmpeg`
  - Windows: https://ffmpeg.org/download.html → add to PATH

### 2. Extract & enter directory
```bash
cd linguaflow_fixed
```

### 3. Create virtual environment
```bash
python -m venv venv
source venv/bin/activate        # Linux/macOS
venv\Scripts\activate           # Windows
```

### 4. Install dependencies
```bash
pip install -r requirements.txt
```

### 5. Configure `.env`
```bash
cp .env.example .env
```
Then edit `.env`:
```
SECRET_KEY=<generate with: python -c "import secrets; print(secrets.token_hex(32))">
FLASK_DEBUG=true
```

### 6. (Recommended) Add a free Groq API key for reliable Speech-to-Text
1. Go to **https://console.groq.com** — sign up (free, no credit card)
2. Create an API key
3. Add it to `.env`:
   ```
   GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```
> Without this key, speech-to-text falls back to Google Web Speech (works but has unreliable quota).  
> The Groq free tier gives **7,200 audio seconds per day** using Whisper large-v3.

### 7. Run
```bash
python app.py
```
Open **http://localhost:5000**

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Backend | Flask 3, Flask-SQLAlchemy, Flask-Login |
| Database | SQLite (dev) / PostgreSQL (prod) |
| Translation | `deep-translator` → Google Translate (free) |
| TTS | `gTTS` |
| STT | Groq Whisper large-v3 (primary) / Google Web Speech (fallback) |
| Audio | `pydub` + `ffmpeg` |
| PDF | `pypdf` |
| DOCX | `python-docx` |
| Language detection | `langdetect` |
| Password hashing | Werkzeug PBKDF2-SHA256 |
| Frontend | Vanilla HTML/CSS/JS |

---

## 🚀 Production

```bash
pip install gunicorn
export SECRET_KEY="your-production-secret"
export FLASK_DEBUG=false
export GROQ_API_KEY="gsk_..."
gunicorn -w 4 -b 0.0.0.0:8000 "app:app"
```

> Voice recording requires **HTTPS** in production (browser security policy).  
> Use nginx as a reverse proxy with an SSL certificate.

---

## 🐛 Bugs Fixed (v2 → v2.1)

| # | File | Fix |
|---|---|---|
| 1 | `routes/auth.py` | `url_for('main.index')` → `url_for('index')` — crashed login/signup/logout |
| 2 | `templates/index.html` | Added missing voice tab mic buttons (`voiceRecordBtn`, `voiceStopBtn`) |
| 3 | `services/translation_service.py` | `meta` variable `UnboundLocalError` in `translate_large_text()` |
| 4 | `services/file_service.py` | Replaced deprecated `PyPDF2` with `pypdf` |
| 5 | `services/speech_service.py` | Replaced unreliable Google-only STT with Groq Whisper + Google fallback |
| 6 | `static/js/translate.js` | Swap button ternary was always identical — languages never swapped |
| 7 | `static/js/translate.js` | Typing in voice transcription box didn't enable Translate button |
| 8 | `routes/translate.py` | `/history/clear` route registered after `/<int:id>` — reordered |
| 9 | `requirements.txt` | Removed broken `SpeechRecognition`, added `pypdf`, `groq` |
| 10 | `app.py` | Added session lifetime, secure cookie flags, TTS cleanup on startup |

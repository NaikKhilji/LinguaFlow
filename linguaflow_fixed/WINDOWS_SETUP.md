# 🪟 LinguaFlow — Windows Installation Guide

Complete step-by-step guide to run LinguaFlow on Windows 10/11.

---

## ✅ Prerequisites

### 1. Install Python 3.9+
1. Go to https://www.python.org/downloads/
2. Download the latest Python 3.x installer
3. Run the installer
4. ⚠️ **IMPORTANT:** Check ✅ **"Add Python to PATH"** before clicking Install
5. Click **Install Now**

Verify installation — open Command Prompt and type:
```
python --version
```
You should see something like `Python 3.11.x`

---

### 2. Install ffmpeg (Required for Voice/Audio features)

**Option A — Automatic (recommended): via winget**
Open Command Prompt as Administrator and run:
```
winget install ffmpeg
```

**Option B — Manual install:**
1. Go to https://www.gyan.dev/ffmpeg/builds/
2. Download `ffmpeg-release-essentials.zip`
3. Extract it to `C:\ffmpeg`
4. Add `C:\ffmpeg\bin` to your system PATH:
   - Search "Environment Variables" in Start Menu
   - Click "Environment Variables"
   - Under "System variables" → select `Path` → click Edit
   - Click New → type `C:\ffmpeg\bin`
   - Click OK on all dialogs

Verify:
```
ffmpeg -version
```

> **Note:** Without ffmpeg, voice recording and audio upload features won't work, but text translation will still work fine.

---

## 🚀 Quick Setup (Easiest Method)

1. **Extract** the `linguaflow.zip` to a folder (e.g. `C:\Projects\linguaflow_final`)
2. **Double-click** `setup.bat`
3. Follow the prompts
4. When done, **double-click** `run.bat` to start the server
5. Open your browser at **http://localhost:5000**

---

## 🛠️ Manual Setup (Command Prompt)

Open Command Prompt, navigate to the project folder:
```cmd
cd C:\Projects\linguaflow_final
```

**Step 1 — Create virtual environment:**
```cmd
python -m venv venv
```

**Step 2 — Activate it:**
```cmd
venv\Scripts\activate
```
Your prompt will change to `(venv) C:\...`

**Step 3 — Install dependencies:**
```cmd
pip install -r requirements.txt
```

**Step 4 — Create config file:**
```cmd
copy .env.example .env
```
Open `.env` in Notepad and set a secret key:
```cmd
notepad .env
```
Change `change-me-to-a-long-random-string` to something random. You can generate one:
```cmd
python -c "import secrets; print(secrets.token_hex(32))"
```
Copy the output and paste it as the `SECRET_KEY` value.

**Step 5 — Run the app:**
```cmd
python app.py
```

Open **http://localhost:5000** in your browser.

---

## 🔵 PowerShell Setup (Alternative)

Right-click `setup.ps1` → **Run with PowerShell**

If you get an execution policy error, open PowerShell as Administrator and run:
```powershell
Set-ExecutionPolicy RemoteSigned -Scope CurrentUser
```
Then run the script again.

---

## 🔁 Starting the App After First Setup

Every time you want to run LinguaFlow:

**Method 1 — Double-click `run.bat`** (easiest)

**Method 2 — Command Prompt:**
```cmd
cd C:\Projects\linguaflow_final
venv\Scripts\activate
python app.py
```

Then open **http://localhost:5000**

---

## ❗ Common Windows Errors & Fixes

### `'python' is not recognized as an internal or external command`
→ Python is not in your PATH. Reinstall Python and check "Add to PATH".

### `pip install` fails with SSL error
→ Run: `python -m pip install --trusted-host pypi.org --trusted-host files.pythonhosted.org -r requirements.txt`

### `OSError: [WinError 10048]` (port already in use)
→ Change the port in `app.py` line at the bottom:
```python
app.run(debug=True, port=5001)   # change 5000 to something else
```

### Microphone not working
→ Make sure your browser has microphone permission:
- Click the 🔒 lock icon in your browser address bar
- Set Microphone to **Allow**

### `pydub` audio errors
→ ffmpeg is not installed or not in PATH. Follow the ffmpeg setup above.

### `ModuleNotFoundError: No module named 'xxx'`
→ Make sure the virtual environment is activated (`venv\Scripts\activate`) before running.

---

## 📁 Where Files Are Stored

| Location | Contents |
|---|---|
| `static\audio\` | Generated TTS audio files |
| `uploads\` | Temporary uploaded files |
| `instance\linguaflow.db` | SQLite database (your data) |
| `.env` | Your configuration |

---

## 🔒 Stopping the Server

Press **Ctrl + C** in the Command Prompt / PowerShell window where the server is running.

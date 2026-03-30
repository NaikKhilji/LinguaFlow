"""
LinguaFlow - Speech Service
=============================
TTS : gTTS  (Google Text-to-Speech, free, no key needed)
STT : Groq Whisper API  (primary  — free tier: 7200 s/day, set GROQ_API_KEY in .env)
      Google Web Speech  (fallback — no key, unreliable quota)

Python 3.13 note:
  pydub depends on 'audioop' removed in Python 3.13.
  Fix: pip install audioop-lts  (already in requirements.txt for Python >= 3.13)
"""
import os
import io
import logging
import hashlib
import json
import requests

from gtts import gTTS
from gtts.lang import tts_langs

logger = logging.getLogger(__name__)

# ── Build the set of codes gTTS actually supports (fetched once at import) ──
_GTTS_SUPPORTED = set(k.lower() for k in tts_langs().keys())

# ── Explicit code remappings for gTTS ───────────────────────────────────────
# Keys: translation service codes that differ from gTTS codes OR are unsupported.
# Values: best gTTS code to use instead.
#
# Strategy for unsupported languages:
#   Arabic-script  (ps, sd, fa, ug) → 'ar'  (same script, closer sound than 'en')
#   CJK                             → 'zh-CN' or 'ja'
#   Latin-script unsupported        → 'en'  (at least pronounces loanwords)
#   Close linguistic relatives used where possible
TTS_LANG_MAP = {
    # ── Code normalisations (gTTS uses different code) ──
    'zh-cn': 'zh-CN',
    'zh-tw': 'zh-TW',
    'iw':    'he',        # Hebrew
    'jw':    'jw',        # Javanese (supported in gTTS)
    # ── Arabic-script languages ──
    'ps':    'ar',        # Pashto   → Arabic (same script)
    'sd':    'ar',        # Sindhi   → Arabic (same script)
    'fa':    'ar',        # Persian/Farsi → Arabic (same script, similar)
    'ug':    'ar',        # Uyghur   → Arabic (same script)
    # ── Languages with no gTTS support → best linguistic neighbour ──
    'az':    'tr',        # Azerbaijani → Turkish (Turkic family, Latin script)
    'be':    'ru',        # Belarusian → Russian (East Slavic, Cyrillic)
    'ceb':   'tl',        # Cebuano → Filipino (both Austronesian, Philippines)
    'co':    'it',        # Corsican → Italian (very close, Latin script)
    'eo':    'en',        # Esperanto → English (Latin script constructed lang)
    'fy':    'nl',        # Frisian → Dutch (closely related West Germanic)
    'ga':    'en',        # Irish → English (no Celtic TTS available)
    'gd':    'en',        # Scots Gaelic → English
    'haw':   'en',        # Hawaiian → English
    'hmn':   'zh-CN',     # Hmong → Chinese (tonal, spoken near same region)
    'ht':    'fr',        # Haitian Creole → French (derived from French)
    'hy':    'ru',        # Armenian → Russian (no Armenian TTS in gTTS)
    'ig':    'yo',        # Igbo → Yoruba (both Niger-Congo, West Africa) — if yo supported, else en
    'ka':    'ru',        # Georgian → Russian (no Georgian TTS)
    'kk':    'tr',        # Kazakh → Turkish (Turkic family)
    'ku':    'ar',        # Kurdish → Arabic (spoken in similar region)
    'ky':    'tr',        # Kyrgyz → Turkish (Turkic family)
    'lb':    'de',        # Luxembourgish → German (closely related)
    'lo':    'th',        # Lao → Thai (same script family, tonal)
    'mg':    'fr',        # Malagasy → French (Madagascar official language)
    'mi':    'en',        # Maori → English
    'mk':    'bg',        # Macedonian → Bulgarian (South Slavic, Cyrillic)
    'mn':    'ru',        # Mongolian → Russian (Cyrillic script)
    'mt':    'it',        # Maltese → Italian (heavily influenced by Italian)
    'ny':    'sw',        # Chichewa → Swahili (both Bantu) — if sw supported
    'or':    'hi',        # Odia → Hindi (Indic script, related)
    'sl':    'hr',        # Slovenian → Croatian (South Slavic, mutually intelligible)
    'sm':    'en',        # Samoan → English
    'sn':    'sw',        # Shona → Swahili (both Bantu)
    'so':    'ar',        # Somali → Arabic (Arabic-influenced, Horn of Africa)
    'st':    'sw',        # Sesotho → Swahili (both Bantu)
    'tg':    'ru',        # Tajik → Russian (Cyrillic script in Soviet legacy)
    'uz':    'tr',        # Uzbek → Turkish (Turkic family)
    'xh':    'sw',        # Xhosa → Swahili (both Bantu)
    'yi':    'he',        # Yiddish → Hebrew (Hebrew script, related)
    'yo':    'sw',        # Yoruba — if not supported, use Swahili (both Sub-Saharan)
    'zu':    'sw',        # Zulu → Swahili (both Bantu)
}

SUPPORTED_AUDIO_FORMATS = {'mp3', 'wav', 'ogg', 'flac', 'm4a', 'webm'}
MAX_AUDIO_SIZE_MB = 25
# Minimum valid MP3 size - Google TTS returns ~3KB silence for unsupported text
_MIN_AUDIO_BYTES = 8_000


# ═══════════════════════════════════════════════════════════════════════════════
#  TEXT-TO-SPEECH
# ═══════════════════════════════════════════════════════════════════════════════

def text_to_speech(text: str, language: str, output_dir: str) -> dict:
    """
    Convert text → MP3 using gTTS.
    - Uses content-hash caching: same text+language reuses existing file instantly.
    - Falls back through language alternatives if primary code is unsupported.
    - Validates output size to catch silent/empty files Google returns for some scripts.

    Returns {'filename': str, 'filepath': str} or {'error': str}.
    """
    if not text or not text.strip():
        return {'error': 'No text provided for speech synthesis'}
    text = text.strip()
    if len(text) > 5000:
        text = text[:5000]

    # ── Content-hash cache: reuse file if already generated ──────────────────
    cache_key  = hashlib.md5(f"{text}:{language}".encode('utf-8')).hexdigest()
    cache_file = f"tts_{cache_key}.mp3"
    cache_path = os.path.join(output_dir, cache_file)

    if os.path.exists(cache_path) and os.path.getsize(cache_path) >= _MIN_AUDIO_BYTES:
        logger.debug(f"TTS cache hit: {cache_file}")
        return {'filename': cache_file, 'filepath': cache_path, 'cached': True}

    # ── Resolve language code ─────────────────────────────────────────────────
    lang_code  = TTS_LANG_MAP.get(language, language)
    lang_short = lang_code.split('-')[0]

    # Validate against gtts supported set; if not found, fall to short code then 'en'
    def is_supported(code):
        return code.lower() in _GTTS_SUPPORTED

    candidates = []
    for c in [lang_code, lang_short]:
        if is_supported(c) and c not in candidates:
            candidates.append(c)
    if 'en' not in candidates:
        candidates.append('en')

    # ── Try each candidate ────────────────────────────────────────────────────
    last_error = None
    for attempt_lang in candidates:
        try:
            tts = gTTS(text=text, lang=attempt_lang, slow=False)
            buf = io.BytesIO()
            tts.write_to_fp(buf)
            audio_bytes = buf.getvalue()

            # Guard against silent/near-empty responses
            if len(audio_bytes) < _MIN_AUDIO_BYTES:
                logger.warning(
                    f"TTS ({attempt_lang}): file too small ({len(audio_bytes)} bytes) "
                    f"— Google returned silence for this script. Trying next fallback."
                )
                last_error = f"Audio too small for lang={attempt_lang}"
                continue

            # Write to cache file
            with open(cache_path, 'wb') as f:
                f.write(audio_bytes)

            result = {'filename': cache_file, 'filepath': cache_path}
            if attempt_lang != lang_code:
                result['fallback_lang'] = attempt_lang
                logger.info(
                    f"TTS: '{language}' not supported by gTTS, used '{attempt_lang}' instead"
                )
            return result

        except Exception as e:
            logger.warning(f"TTS attempt failed (lang={attempt_lang}): {e}")
            last_error = str(e)

    return {
        'error': (
            f'Text-to-speech is not available for this language. '
            f'({last_error})'
        )
    }


# ═══════════════════════════════════════════════════════════════════════════════
#  SPEECH-TO-TEXT  (public entry point)
# ═══════════════════════════════════════════════════════════════════════════════

# Groq Whisper language map (ISO 639-1)
WHISPER_LANG_MAP = {
    'zh-cn': 'zh', 'zh-tw': 'zh',
    'iw':    'he', 'jw':    'jv',
    'tl':    'tl', 'auto':  None,
}


def speech_to_text(audio_data: bytes, filename: str, source_language: str = 'en') -> dict:
    """
    Convert audio → text.
    Primary: Groq Whisper API (if GROQ_API_KEY set in .env)
    Fallback: Google Web Speech API
    """
    if not audio_data:
        return {'error': 'Audio file is empty.'}

    ext = _get_extension(filename).lower()
    if ext not in SUPPORTED_AUDIO_FORMATS:
        return {
            'error': (
                f'Unsupported format ".{ext}". '
                'Please use mp3, wav, ogg, flac, m4a, or webm.'
            )
        }

    groq_key = os.getenv('GROQ_API_KEY', '').strip()

    if groq_key:
        result = _groq_stt(audio_data, filename, ext, source_language, groq_key)
        if 'error' not in result:
            result['language'] = source_language
            return result
        logger.warning(f"Groq STT failed ({result.get('error')}), falling back to Google.")

    try:
        flac_data, sample_rate = _convert_to_flac(audio_data, ext)
    except RuntimeError as e:
        return {'error': str(e)}
    except Exception as e:
        logger.error(f"Audio conversion error: {e}")
        return {'error': f'Could not process audio: {str(e)}'}

    lang_bcp47 = _map_google_lang(source_language)
    result = _google_stt(flac_data, sample_rate, lang_bcp47)
    if 'error' not in result:
        result['language'] = source_language
    return result


# ═══════════════════════════════════════════════════════════════════════════════
#  GROQ WHISPER  (primary STT)
# ═══════════════════════════════════════════════════════════════════════════════

def _groq_stt(audio_data, filename, ext, source_language, api_key):
    lang = WHISPER_LANG_MAP.get(source_language, source_language)
    if lang == 'auto':
        lang = None

    try:
        logger.info(f"Groq STT: {len(audio_data)} bytes, ext={ext}, lang={lang or 'auto'}")
        files = {'file': (f"audio.{ext}", audio_data, _mime_for(ext))}
        data  = {'model': 'whisper-large-v3'}
        if lang:
            data['language'] = lang

        resp = requests.post(
            'https://api.groq.com/openai/v1/audio/transcriptions',
            headers={'Authorization': f'Bearer {api_key}'},
            files=files, data=data, timeout=60
        )

        if resp.status_code == 401:
            return {'error': 'Invalid GROQ_API_KEY. Check your .env file.'}
        if resp.status_code == 429:
            return {'error': 'rate_limit'}
        if resp.status_code != 200:
            return {'error': f'groq_error_{resp.status_code}'}

        return {'text': resp.json().get('text', '').strip()}

    except requests.Timeout:
        return {'error': 'timeout'}
    except requests.ConnectionError:
        return {'error': 'connection'}
    except Exception as e:
        return {'error': str(e)}


def _mime_for(ext):
    return {
        'mp3': 'audio/mpeg', 'wav': 'audio/wav', 'ogg': 'audio/ogg',
        'flac': 'audio/flac', 'm4a': 'audio/mp4', 'webm': 'audio/webm',
    }.get(ext, 'audio/webm')


# ═══════════════════════════════════════════════════════════════════════════════
#  GOOGLE WEB SPEECH  (fallback STT)
# ═══════════════════════════════════════════════════════════════════════════════

def _google_stt(flac_data, sample_rate, lang_code):
    if not flac_data.startswith(b'fLaC'):
        return {'error': 'Audio conversion produced invalid FLAC data.'}

    url = (
        'https://www.google.com/speech-api/v2/recognize'
        f'?output=json&lang={lang_code}'
        '&key=AIzaSyBOti4mM-6x9WDnZIjIeyEU21OpBXqWBgw'
    )
    headers = {'Content-Type': f'audio/x-flac; rate={sample_rate}'}

    try:
        resp = requests.post(url, data=flac_data, headers=headers, timeout=20)
    except requests.Timeout:
        return {'error': 'Speech recognition timed out. Try a shorter recording.'}
    except requests.ConnectionError:
        return {'error': 'Could not reach speech service. Check your internet.'}
    except Exception as e:
        return {'error': f'Speech recognition failed: {str(e)}'}

    if resp.status_code == 403:
        return _google_stt_chromium(flac_data, sample_rate, lang_code)

    if resp.status_code != 200:
        return {
            'error': (
                'Speech recognition is temporarily unavailable. '
                'Set GROQ_API_KEY in your .env for reliable transcription '
                '(free at https://console.groq.com).'
            )
        }

    transcript = _parse_google_response(resp.text)
    if transcript is None:
        return {'text': '', 'message': 'No speech detected.'}
    return {'text': transcript}


def _google_stt_chromium(flac_data, sample_rate, lang_code):
    url = (
        'https://www.google.com/speech-api/v2/recognize'
        f'?client=chromium&lang={lang_code}&maxresults=1'
    )
    headers = {
        'Content-Type': f'audio/x-flac; rate={sample_rate}',
        'User-Agent': 'Mozilla/5.0 (compatible; Chromium)',
    }
    try:
        resp = requests.post(url, data=flac_data, headers=headers, timeout=20)
        if resp.status_code == 200:
            t = _parse_google_response(resp.text)
            if t is not None:
                return {'text': t}
    except Exception as e:
        logger.warning(f"Chromium STT fallback failed: {e}")

    return {
        'error': (
            'Speech-to-text is currently unavailable. '
            'Add a free GROQ_API_KEY in your .env '
            '(https://console.groq.com).'
        )
    }


def _parse_google_response(text):
    for line in reversed(text.strip().split('\n')):
        line = line.strip()
        if not line:
            continue
        try:
            data = json.loads(line)
            results = data.get('result', [])
            if results:
                alts = results[0].get('alternative', [])
                if alts:
                    return alts[0].get('transcript', '')
        except (json.JSONDecodeError, KeyError, IndexError):
            continue
    return None


# ═══════════════════════════════════════════════════════════════════════════════
#  AUDIO HELPERS
# ═══════════════════════════════════════════════════════════════════════════════

def _convert_to_flac(audio_data, source_format):
    """Convert audio bytes → 16 kHz mono FLAC."""
    try:
        from pydub import AudioSegment
    except (ImportError, ModuleNotFoundError) as e:
        if 'audioop' in str(e) or 'pyaudioop' in str(e):
            raise RuntimeError(
                'pydub requires "audioop" removed in Python 3.13. '
                'Fix: pip install audioop-lts'
            ) from e
        raise RuntimeError(f'pydub not available: {e}') from e

    fmt_map = {
        'mp3': 'mp3', 'ogg': 'ogg', 'flac': 'flac',
        'm4a': 'mp4', 'webm': 'webm', 'wav': 'wav',
    }
    fmt = fmt_map.get(source_format, source_format)

    try:
        seg = AudioSegment.from_file(io.BytesIO(audio_data), format=fmt)
    except Exception as e:
        if 'ffmpeg' in str(e).lower() or 'avconv' in str(e).lower():
            raise RuntimeError(
                'ffmpeg is required. Install: sudo apt install ffmpeg  '
                'or brew install ffmpeg  or winget install Gyan.FFmpeg'
            ) from e
        raise

    seg = seg.set_frame_rate(16000).set_channels(1)
    buf = io.BytesIO()
    seg.export(buf, format='flac', parameters=['-q', '8'])
    flac_data = buf.getvalue()
    if not flac_data:
        raise ValueError("FLAC conversion produced empty output.")
    return flac_data, 16000


def _map_google_lang(lang_code):
    mapping = {
        'zh-cn': 'zh-CN', 'zh-tw': 'zh-TW',
        'iw': 'he-IL', 'jw': 'jv-ID',
        'auto': 'en-US', 'tl': 'fil-PH',
    }
    return mapping.get(lang_code, lang_code)


def _get_extension(filename):
    return filename.rsplit('.', 1)[-1] if '.' in filename else 'webm'

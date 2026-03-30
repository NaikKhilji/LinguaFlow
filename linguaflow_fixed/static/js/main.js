/**
 * LinguaFlow — main.js
 * Global utilities: theme toggle, flash messages, shared helpers.
 */

'use strict';

/* ─── Theme ──────────────────────────────────────────────────────────────── */
(function initTheme() {
  const saved = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
})();

document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('theme', next);
    });
  }

  const navToggle = document.getElementById('navToggle');
  const navLinks  = document.querySelector('.nav-links');
  if (navToggle && navLinks) {
    navToggle.addEventListener('click', () => {
      const isOpen = navLinks.classList.toggle('open');
      navToggle.classList.toggle('open', isOpen);
      navToggle.setAttribute('aria-expanded', isOpen);
    });
    // Close menu when a link is clicked on mobile
    navLinks.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('open');
        navToggle.classList.remove('open');
      });
    });
  }

  document.querySelectorAll('.flash').forEach(el => {
    setTimeout(() => el.remove(), 5000);
  });
});

/* ─── Shared Language Loader ─────────────────────────────────────────────── */
/**
 * Fetch all supported languages from the backend and populate <select> elements.
 * @param {HTMLSelectElement[]} selects  - Array of select elements to populate
 * @param {boolean} includeAuto         - Whether to add "Auto Detect" as first option
 * @param {string} defaultTarget        - Default target language code (e.g. 'es')
 */
async function loadLanguages(selects, includeAuto = false, defaultTarget = 'es') {
  try {
    const res = await fetch('/languages');
    const langs = await res.json();

    selects.forEach(sel => {
      const isSource = sel.id && sel.id.toLowerCase().includes('source');
      const addAuto = includeAuto && isSource;
      const currentVal = sel.value;

      sel.innerHTML = '';

      if (addAuto) {
        const opt = document.createElement('option');
        opt.value = 'auto';
        opt.textContent = '🌐 Auto Detect';
        sel.appendChild(opt);
      }

      Object.entries(langs).forEach(([code, name]) => {
        if (code === 'auto') return; // skip raw 'auto' entry
        const opt = document.createElement('option');
        opt.value = code;
        opt.textContent = name;
        sel.appendChild(opt);
      });

      // Restore or set sensible defaults
      if (currentVal && [...sel.options].some(o => o.value === currentVal)) {
        sel.value = currentVal;
      } else if (addAuto) {
        sel.value = 'auto';
      } else {
        sel.value = defaultTarget;
        // Try to restore from localStorage
        const saved = localStorage.getItem(`lf_${sel.id}`);
        if (saved && [...sel.options].some(o => o.value === saved)) sel.value = saved;
      }
    });
  } catch (err) {
    console.error('Failed to load languages:', err);
  }
}

/* ─── Alert Helper ───────────────────────────────────────────────────────── */
/**
 * Show an inline alert inside a container element.
 * @param {string|HTMLElement} container - CSS selector or element
 * @param {string} message
 * @param {'error'|'success'|'warning'|'info'} type
 * @param {number} autoDismiss - ms before auto-dismiss (0 = never)
 */
function showAlert(container, message, type = 'error', autoDismiss = 5000) {
  const el = typeof container === 'string'
    ? document.querySelector(container)
    : container;
  if (!el) return;

  el.innerHTML = `
    <div class="alert alert-${type}" role="alert">
      <span>${message}</span>
      <button onclick="this.parentElement.remove()" style="background:none;border:none;cursor:pointer;color:inherit;font-size:1.1rem;opacity:.7;margin-left:auto;">×</button>
    </div>`;

  if (autoDismiss > 0) {
    setTimeout(() => { if (el.firstChild) el.innerHTML = ''; }, autoDismiss);
  }
}

function clearAlert(container) {
  const el = typeof container === 'string'
    ? document.querySelector(container)
    : container;
  if (el) el.innerHTML = '';
}

/* ─── Button State Helpers ───────────────────────────────────────────────── */
function setLoading(btn, loading) {
  if (!btn) return;
  btn.disabled = loading;
  btn.classList.toggle('loading', loading);
}

/* ─── Copy to Clipboard ──────────────────────────────────────────────────── */
async function copyToClipboard(text, btn) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      const original = btn.innerHTML;
      btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`;
      btn.classList.add('copy-flash');
      setTimeout(() => {
        btn.innerHTML = original;
        btn.classList.remove('copy-flash');
      }, 1500);
    }
  } catch {
    // Fallback
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/* ─── Debounce ───────────────────────────────────────────────────────────── */
function debounce(fn, delay) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

/* ─── Format timestamp ───────────────────────────────────────────────────── */
function formatDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

/* ─── Render a history/favorites card ───────────────────────────────────── */
function renderTranslationCard(item, options = {}) {
  const { onDelete, onFavoriteToggle, showDeleteBtn = true } = options;

  const typeClass = { text: 'type-text', file: 'type-file', audio: 'type-audio' }[item.translation_type] || 'type-text';
  const typeLabel = { text: '✦ Text', file: '📄 File', audio: '🎤 Audio' }[item.translation_type] || 'Text';

  const card = document.createElement('div');
  card.className = 'history-item';
  card.dataset.id = item.id;

  card.innerHTML = `
    <div class="history-meta">
      <span class="lang-badge">
        ${item.source_language_name || item.source_language}
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
        ${item.target_language_name || item.target_language}
      </span>
      <span class="history-type-badge ${typeClass}">${typeLabel}</span>
      <span class="history-timestamp">${formatDate(item.created_at)}</span>
    </div>

    <div class="history-texts">
      <div class="text-col">
        <label>Original</label>
        <div class="text-preview">${escapeHtml(item.original_text)}</div>
      </div>
      <div class="text-col">
        <label>Translation</label>
        <div class="text-preview">${escapeHtml(item.translated_text)}</div>
      </div>
    </div>

    <div class="history-actions">
      <button class="btn btn-ghost btn-sm fav-btn ${item.is_favorite ? 'active' : ''}"
        data-id="${item.id}" title="${item.is_favorite ? 'Remove from favorites' : 'Add to favorites'}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="${item.is_favorite ? 'var(--warning)' : 'none'}" stroke="${item.is_favorite ? 'var(--warning)' : 'currentColor'}" stroke-width="2">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
        ${item.is_favorite ? 'Saved' : 'Save'}
      </button>

      <button class="btn btn-ghost btn-sm copy-card-btn" data-text="${escapeAttr(item.translated_text)}" title="Copy translation">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        Copy
      </button>

      <button class="btn btn-ghost btn-sm tts-card-btn"
        data-text="${escapeAttr(item.translated_text)}"
        data-lang="${item.target_language}" title="Play audio">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
        Play
      </button>

      ${showDeleteBtn ? `
      <button class="btn btn-danger btn-sm delete-card-btn" data-id="${item.id}" title="Delete" style="margin-left:auto;">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
      </button>` : ''}
    </div>`;

  // Bind copy
  card.querySelector('.copy-card-btn').addEventListener('click', function () {
    copyToClipboard(item.translated_text, this);
  });

  // Bind TTS
  card.querySelector('.tts-card-btn').addEventListener('click', function () {
    if (this.dataset.playing === 'true') {
      _stopAllAudio();
      _setTtsButtonState(this, 'play');
      this.dataset.playing = 'false';
      _currentTtsTriggerBtn = null;
    } else {
      playTTS(item.translated_text, item.target_language, this);
    }
  });

  // Bind favorite toggle
  const favBtn = card.querySelector('.fav-btn');
  if (favBtn && onFavoriteToggle) {
    favBtn.addEventListener('click', () => onFavoriteToggle(item.id, favBtn));
  }

  // Bind delete
  if (showDeleteBtn) {
    const delBtn = card.querySelector('.delete-card-btn');
    if (delBtn && onDelete) {
      delBtn.addEventListener('click', () => onDelete(item.id, card));
    }
  }

  return card;
}

/* ─── Shared TTS Player ──────────────────────────────────────────────────── */
let _currentAudio = null;
let _currentTtsTriggerBtn = null;
let _currentUtterance = null;   // tracks Web Speech utterance

function _setTtsButtonState(btn, state) {
  if (!btn) return;
  const icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
  if (state === 'play') {
    btn.disabled = false;
    btn.dataset.playing = 'false';
    btn.innerHTML = `${icon} Play`;
  } else if (state === 'stop') {
    btn.disabled = false;
    btn.dataset.playing = 'true';
    btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/></svg> Stop`;
  } else if (state === 'loading') {
    btn.disabled = true;
    btn.dataset.playing = 'false';
    btn.innerHTML = `<span class="spinner" style="display:inline-block;width:12px;height:12px;border:2px solid transparent;border-top-color:currentColor;border-radius:50%;animation:spin .7s linear infinite;"></span> Loading…`;
  }
}

/* ─── Language → BCP-47 tag used by Web Speech API ──────────────────────── */
// Maps the app's internal language codes to BCP-47 locale tags.
// Web Speech API uses these to pick the right native voice on the OS.
const _LANG_TO_BCP47 = {
  'af':'af-ZA','sq':'sq-AL','am':'am-ET','ar':'ar-SA','hy':'hy-AM',
  'az':'az-AZ','eu':'eu-ES','be':'be-BY','bn':'bn-BD','bs':'bs-BA',
  'bg':'bg-BG','ca':'ca-ES','ceb':'fil-PH','zh-cn':'zh-CN','zh-tw':'zh-TW',
  'co':'it-IT','hr':'hr-HR','cs':'cs-CZ','da':'da-DK','nl':'nl-NL',
  'en':'en-US','eo':'en-US','et':'et-EE','fi':'fi-FI','fr':'fr-FR',
  'fy':'nl-NL','gl':'gl-ES','ka':'ka-GE','de':'de-DE','el':'el-GR',
  'gu':'gu-IN','ht':'fr-FR','ha':'ha-NG','haw':'en-US','iw':'he-IL',
  'he':'he-IL','hi':'hi-IN','hmn':'zh-CN','hu':'hu-HU','is':'is-IS',
  'ig':'ig-NG','id':'id-ID','ga':'ga-IE','it':'it-IT','ja':'ja-JP',
  'jw':'id-ID','kn':'kn-IN','kk':'kk-KZ','km':'km-KH','ko':'ko-KR',
  'ku':'ar-IQ','ky':'ky-KG','lo':'lo-LA','lv':'lv-LV','lt':'lt-LT',
  'lb':'de-LU','mk':'mk-MK','mg':'fr-MG','ms':'ms-MY','ml':'ml-IN',
  'mt':'mt-MT','mi':'mi-NZ','mr':'mr-IN','mn':'mn-MN','my':'my-MM',
  'ne':'ne-NP','no':'nb-NO','ny':'ny-MW','or':'or-IN','ps':'ps-AF',
  'fa':'fa-IR','pl':'pl-PL','pt':'pt-PT','pa':'pa-IN','ro':'ro-RO',
  'ru':'ru-RU','sm':'sm-WS','gd':'gd-GB','sr':'sr-RS','st':'st-ZA',
  'sn':'sn-ZW','sd':'ur-PK','si':'si-LK','sk':'sk-SK','sl':'sl-SI',
  'so':'so-SO','es':'es-ES','su':'su-ID','sw':'sw-KE','sv':'sv-SE',
  'tl':'fil-PH','tg':'tg-TJ','ta':'ta-IN','te':'te-IN','th':'th-TH',
  'tr':'tr-TR','uk':'uk-UA','ur':'ur-PK','ug':'ug-CN','uz':'uz-UZ',
  'vi':'vi-VN','cy':'cy-GB','xh':'xh-ZA','yi':'he-IL','yo':'yo-NG',
  'zu':'zu-ZA',
};

/* ─── Web Speech voices cache (populated on first use) ──────────────────── */
let _voicesCache = null;

function _getVoices() {
  return new Promise(resolve => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length) { resolve(voices); return; }
    // Chrome loads voices asynchronously
    window.speechSynthesis.onvoiceschanged = () => {
      resolve(window.speechSynthesis.getVoices());
    };
    // Safety timeout – resolve with empty if never fires
    setTimeout(() => resolve(window.speechSynthesis.getVoices() || []), 1500);
  });
}

/**
 * Pick the best available voice for a BCP-47 locale.
 * Priority: exact locale > same language > any voice > null
 */
function _pickVoice(voices, bcp47) {
  if (!voices || !voices.length || !bcp47) return null;
  const lang = bcp47.split('-')[0].toLowerCase();
  const bcp47Lower = bcp47.toLowerCase();

  // 1. Exact locale match (prefer non-network/local voices)
  let match = voices.find(v => v.lang.toLowerCase() === bcp47Lower && !v.localService === false);
  if (!match) match = voices.find(v => v.lang.toLowerCase() === bcp47Lower);

  // 2. Same base language
  if (!match) match = voices.find(v => v.lang.toLowerCase().startsWith(lang + '-'));

  // 3. Same language, any variant
  if (!match) match = voices.find(v => v.lang.toLowerCase().split('-')[0] === lang);

  return match || null;
}

/**
 * Play TTS using Web Speech API (browser-native voices).
 * Falls back to gTTS server audio if no voice is available.
 */
async function playTTS(text, language, triggerBtn) {
  if (!text) return;

  // ── Stop whatever is currently playing (synchronously) ──────────────────
  _stopAllAudio();

  if (_currentTtsTriggerBtn && _currentTtsTriggerBtn !== triggerBtn) {
    _setTtsButtonState(_currentTtsTriggerBtn, 'play');
    _currentTtsTriggerBtn.dataset.playing = 'false';
  }
  _currentTtsTriggerBtn = triggerBtn;

  if (triggerBtn) _setTtsButtonState(triggerBtn, 'loading');

  // ── Resolve BCP-47 and find a matching OS voice ──────────────────────────
  const bcp47  = _LANG_TO_BCP47[language] || (language.includes('-') ? language : language + '-' + language.toUpperCase());
  const voices = window.speechSynthesis ? await _getVoices() : [];
  const voice  = _pickVoice(voices, bcp47);

  if (window.speechSynthesis && voice) {
    // ── Primary path: Web Speech API with native voice ─────────────────────
    return new Promise(resolve => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang  = voice.lang;
      utterance.rate  = 0.95;   // slightly slower for clarity
      utterance.pitch = 1.0;
      _currentUtterance = utterance;

      if (triggerBtn) _setTtsButtonState(triggerBtn, 'stop');

      utterance.onend = utterance.onerror = () => {
        _currentUtterance = null;
        if (triggerBtn) {
          _setTtsButtonState(triggerBtn, 'play');
          triggerBtn.dataset.playing = 'false';
        }
        _currentTtsTriggerBtn = null;
        resolve();
      };

      window.speechSynthesis.speak(utterance);
    });
  }

  // ── Fallback path: server-side gTTS ────────────────────────────────────
  try {
    const res = await fetch('/text-to-speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language })
    });

    const data = await res.json();
    if (data.error) throw new Error(data.error);

    const audio = new Audio(data.audio_url);
    _currentAudio = audio;

    if (triggerBtn) _setTtsButtonState(triggerBtn, 'stop');

    audio.play();

    return new Promise(resolve => {
      audio.addEventListener('ended', () => {
        _currentAudio = null;
        if (triggerBtn) {
          _setTtsButtonState(triggerBtn, 'play');
          triggerBtn.dataset.playing = 'false';
        }
        _currentTtsTriggerBtn = null;
        resolve(data.audio_url);
      });
      audio.addEventListener('error', () => {
        _currentAudio = null;
        if (triggerBtn) {
          _setTtsButtonState(triggerBtn, 'play');
          triggerBtn.dataset.playing = 'false';
        }
        _currentTtsTriggerBtn = null;
        resolve();
      });
    });
  } catch (err) {
    if (triggerBtn) {
      _setTtsButtonState(triggerBtn, 'play');
      triggerBtn.dataset.playing = 'false';
    }
    _currentTtsTriggerBtn = null;
    console.error('TTS failed:', err);
  }
}

/** Stop any active Web Speech utterance or HTML Audio playback. */
function _stopAllAudio() {
  if (_currentUtterance && window.speechSynthesis) {
    window.speechSynthesis.cancel();
    _currentUtterance = null;
  }
  if (_currentAudio) {
    _currentAudio.pause();
    _currentAudio.currentTime = 0;
    _currentAudio = null;
  }
}

/* ─── Render Pagination ──────────────────────────────────────────────────── */
function renderPagination(container, data, onPageChange) {
  const el = typeof container === 'string' ? document.querySelector(container) : container;
  if (!el) return;
  el.innerHTML = '';
  if (data.pages <= 1) return;

  const prev = document.createElement('button');
  prev.className = 'page-btn';
  prev.textContent = '←';
  prev.disabled = !data.has_prev;
  prev.addEventListener('click', () => onPageChange(data.current_page - 1));
  el.appendChild(prev);

  for (let i = 1; i <= data.pages; i++) {
    if (data.pages > 7 && Math.abs(i - data.current_page) > 2 && i !== 1 && i !== data.pages) {
      if (i === data.current_page - 3 || i === data.current_page + 3) {
        const dots = document.createElement('span');
        dots.textContent = '…';
        dots.style.cssText = 'padding:0 .5rem;color:var(--text-faint);';
        el.appendChild(dots);
      }
      continue;
    }
    const btn = document.createElement('button');
    btn.className = `page-btn ${i === data.current_page ? 'active' : ''}`;
    btn.textContent = i;
    btn.addEventListener('click', () => onPageChange(i));
    el.appendChild(btn);
  }

  const next = document.createElement('button');
  next.className = 'page-btn';
  next.textContent = '→';
  next.disabled = !data.has_next;
  next.addEventListener('click', () => onPageChange(data.current_page + 1));
  el.appendChild(next);
}

/* ─── Utility: escape HTML ───────────────────────────────────────────────── */
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  if (!str) return '';
  return str.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* ─── API helper ─────────────────────────────────────────────────────────── */
async function apiFetch(url, options = {}) {
  const defaults = {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin'
  };
  const merged = { ...defaults, ...options };
  if (merged.body && typeof merged.body === 'object' && !(merged.body instanceof FormData)) {
    merged.body = JSON.stringify(merged.body);
  }
  if (merged.body instanceof FormData) {
    delete merged.headers['Content-Type'];
  }

  const res = await fetch(url, merged);
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok && !data.error) data.error = `Server error (${res.status})`;
  return { ok: res.ok, status: res.status, data };
}

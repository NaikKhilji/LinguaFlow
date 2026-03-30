/**
 * LinguaFlow — translate.js  (fully rewritten)
 *
 * FIXES:
 *  1. Voice audio file upload (same UX as document tab)
 *  2. Stop recording button — always visible and functional during recording
 *  3. Translation persists across page refresh (localStorage)
 *  4. Loader visible in dark theme (CSS variable fix in main.css)
 *  5. Loader stops correctly — never spins infinitely
 *  6. Voice translation text visible (textarea, not div)
 *  7. Hover tooltips on all icon buttons
 *  8. Stop button fully works in voice and file tabs — resets label + state
 */

'use strict';

document.addEventListener('DOMContentLoaded', async () => {

  /* ── State ─────────────────────────────────────────────────────────────── */
  let currentTranslationId  = null;
  let currentTranslatedText = '';
  let currentTargetLang     = 'es';
  let currentAudioFilename  = null;
  let ttsAudio              = null;
  let mediaRecorder         = null;
  let recordingChunks       = [];
  let isRecording           = false;
  let selectedFile          = null;
  let fileTranslatedText    = '';
  let voiceTranslationText  = '';
  let voiceIsRecording      = false;
  let voiceMediaRecorder    = null;
  let voiceChunks           = [];
  let voiceStream           = null;
  let translateAbortCtrl    = null;

  /* ── DOM ────────────────────────────────────────────────────────────────── */
  const $ = id => document.getElementById(id);

  // Text tab
  const sourceText          = $('sourceText');
  const outputText          = $('outputText');
  const sourceLangSel       = $('sourceLang');
  const targetLangSel       = $('targetLang');
  const translateBtn        = $('translateBtn');
  const swapBtn             = $('swapBtn');
  const clearBtn            = $('clearBtn');
  const charCounter         = $('charCounter');
  const detectedLabel       = $('detectedLabel');
  const translatingOverlay  = $('translatingOverlay');
  const textAlertBox        = $('textAlertBox');
  const translationMeta     = $('translationMeta');
  const copyBtn             = $('copyBtn');
  const ttsBtn              = $('ttsBtn');
  const stopAudioBtn        = $('stopAudioBtn');
  const downloadAudioBtn    = $('downloadAudioBtn');
  const downloadTextBtn     = $('downloadTextBtn');
  const favBtn              = $('favBtn');
  const restoredBadge       = $('restoredBadge');

  // Voice tab
  const voiceSourceLang           = $('voiceSourceLang');
  const voiceTargetLang           = $('voiceTargetLang');
  const voiceRecordBtn            = $('voiceRecordBtn');
  const voiceRecordLabel          = $('voiceRecordLabel');
  const voiceStopBtn              = $('voiceStopBtn');
  const voiceRecordingIndicator   = $('voiceRecordingIndicator');
  const voiceTranscription        = $('voiceTranscription');
  const voiceTranslation          = $('voiceTranslation');
  const voiceTranslateBtn         = $('voiceTranslateBtn');
  const voiceCopyBtn              = $('voiceCopyBtn');
  const voiceTtsBtn               = $('voiceTtsBtn');
  const voiceDownloadBtn          = $('voiceDownloadBtn');
  const voiceClearBtn             = $('voiceClearBtn');
  const voiceAlertBox             = $('voiceAlertBox');
  const voiceTranscribeStatus     = $('voiceTranscribeStatus');
  const audioDropZone             = $('audioDropZone');
  const audioFileInput            = $('audioFileInput');
  const audioFileName             = $('audioFileName');
  const audioUploadTranscribeBtn  = $('audioUploadTranscribeBtn');

  // Text panel record button
  const recordBtn           = $('recordBtn');
  const recordingIndicator  = $('recordingIndicator');

  // File tab
  const fileDropZone            = $('fileDropZone');
  const fileInput               = $('fileInput');
  const fileSourceLang          = $('fileSourceLang');
  const fileTargetLang          = $('fileTargetLang');
  const fileTranslateBtn        = $('fileTranslateBtn');
  const fileProgress            = $('fileProgress');
  const fileAlertBox            = $('fileAlertBox');
  const fileResultArea          = $('fileResultArea');
  const fileTranslationOutput   = $('fileTranslationOutput');
  const fileDownloadBtn         = $('fileDownloadBtn');
  const fileCopyBtn             = $('fileCopyBtn');
  const fileNameDisplay         = $('fileNameDisplay');
  const fileNameText            = $('fileNameText');
  const fileTtsBtn              = $('fileTtsBtn');

  /* ── Load Languages ─────────────────────────────────────────────────────── */
  await loadLanguages(
    [sourceLangSel, targetLangSel, voiceSourceLang, voiceTargetLang, fileSourceLang, fileTargetLang],
    true, 'es'
  );

  // Restore saved preferences
  const savedSrc = localStorage.getItem('lf_sourceLang');
  const savedTgt = localStorage.getItem('lf_targetLang');
  if (savedSrc) sourceLangSel.value = savedSrc;
  if (savedTgt) { targetLangSel.value = savedTgt; currentTargetLang = savedTgt; }
  syncLangSelects();

  if (voiceTranscription) {
    voiceTranscription.addEventListener('input', () => {
      voiceTranslateBtn.disabled = !voiceTranscription.value.trim();
    });
  }

  /* ── Restore last translation after page refresh ────────────────────────── */
  restoreLastTranslation();

  function saveTranslationToStorage(sourceVal, translatedVal, srcLang, tgtLang, meta) {
    try {
      localStorage.setItem('lf_last', JSON.stringify({
        sourceVal, translatedVal, srcLang, tgtLang, meta,
        ts: Date.now()
      }));
    } catch {}
  }

  function restoreLastTranslation() {
    try {
      const raw = localStorage.getItem('lf_last');
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || Date.now() - d.ts > 3600000) return;

      if (d.sourceVal) {
        sourceText.value = d.sourceVal;
        charCounter.textContent = `${d.sourceVal.length} / 5000`;
      }
      if (d.translatedVal) {
        outputText.textContent = d.translatedVal;
        currentTranslatedText = d.translatedVal;
        currentTargetLang = d.tgtLang || currentTargetLang;
        if (d.meta) translationMeta.textContent = d.meta;
        enableOutputBtns();
        if (restoredBadge) {
          restoredBadge.style.display = 'inline-flex';
          setTimeout(() => restoredBadge.style.display = 'none', 4000);
        }
      }
      if (d.srcLang && sourceLangSel) sourceLangSel.value = d.srcLang;
      if (d.tgtLang && targetLangSel) targetLangSel.value = d.tgtLang;
    } catch {}
  }

  /* ── Tab switching ──────────────────────────────────────────────────────── */
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
    });
  });

  /* ══════════════════════════════════════════════════════════════════════════
     TEXT TRANSLATION
  ══════════════════════════════════════════════════════════════════════════ */

  sourceText.addEventListener('input', () => {
    const len = sourceText.value.length;
    charCounter.textContent = `${len} / 5000`;
    charCounter.className = 'char-counter' + (len > 4500 ? ' danger' : len > 4000 ? ' warn' : '');
    debouncedDetect();
    debouncedTranslate();
  });

  const debouncedDetect = debounce(async () => {
    const text = sourceText.value.trim();
    if (!text || text.length < 10 || sourceLangSel.value !== 'auto') {
      detectedLabel.style.display = 'none'; return;
    }
    const res = await apiFetch('/detect', { method: 'POST', body: { text } });
    if (res.ok && res.data.name) {
      detectedLabel.textContent = `Detected: ${res.data.name}`;
      detectedLabel.style.display = 'inline-flex';
    }
  }, 800);

  const debouncedTranslate = debounce(() => {
    if (sourceText.value.trim().length >= 3) doTranslate();
  }, 700);

  translateBtn.addEventListener('click', doTranslate);

  sourceText.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); doTranslate(); }
  });

  async function doTranslate() {
    const text = sourceText.value.trim();
    if (!text) { showAlert(textAlertBox, 'Please enter some text to translate.', 'warning', 4000); return; }
    if (text.length > 5000) { showAlert(textAlertBox, 'Text exceeds 5,000 characters.', 'error'); return; }

    if (translateAbortCtrl) { translateAbortCtrl.abort(); }
    translateAbortCtrl = new AbortController();
    const signal = translateAbortCtrl.signal;

    clearAlert(textAlertBox);
    setLoading(translateBtn, true);
    translatingOverlay.classList.add('visible');
    disableOutputBtns();
    outputText.innerHTML = '<span class="output-placeholder">Translating…</span>';
    currentTranslatedText = '';
    currentTranslationId  = null;

    const source = sourceLangSel.value;
    const target = targetLangSel.value;
    currentTargetLang = target;

    try {
      const res = await apiFetch('/translate', {
        method: 'POST',
        body: { text, source_language: source, target_language: target },
        signal
      });

      if (signal.aborted) return;

      if (!res.ok) {
        showAlert(textAlertBox, res.data.error || 'Translation failed.', 'error');
        outputText.innerHTML = '<span class="output-placeholder">Translation failed.</span>';
        return;
      }

      const d = res.data;
      currentTranslatedText = d.translated_text;
      currentTranslationId  = d.translation_id || null;
      currentAudioFilename  = null;

      outputText.textContent = d.translated_text;
      const metaStr = `${d.char_count} chars · ${d.source_language_name} → ${d.target_language_name}`;
      translationMeta.textContent = metaStr;

      localStorage.setItem('lf_sourceLang', source);
      localStorage.setItem('lf_targetLang', target);
      saveTranslationToStorage(text, d.translated_text, source, target, metaStr);

      enableOutputBtns();
      resetFavBtn();

    } catch (err) {
      if (err && err.name === 'AbortError') return;
      showAlert(textAlertBox, 'Network error. Check your connection and try again.', 'error');
      outputText.innerHTML = '<span class="output-placeholder">Error occurred.</span>';
    } finally {
      if (!signal.aborted) {
        setLoading(translateBtn, false);
        translatingOverlay.classList.remove('visible');
      }
    }
  }

  sourceLangSel.addEventListener('change', () => {
    localStorage.setItem('lf_sourceLang', sourceLangSel.value);
    detectedLabel.style.display = 'none';
    syncLangSelects();
  });
  targetLangSel.addEventListener('change', () => {
    currentTargetLang = targetLangSel.value;
    localStorage.setItem('lf_targetLang', targetLangSel.value);
    syncLangSelects();
  });

  clearBtn.addEventListener('click', () => {
    sourceText.value = '';
    outputText.innerHTML = '<span class="output-placeholder">Translation will appear here…</span>';
    charCounter.textContent = '0 / 5000';
    charCounter.className = 'char-counter';
    detectedLabel.style.display = 'none';
    translationMeta.textContent = '';
    currentTranslatedText = '';
    currentTranslationId  = null;
    clearAlert(textAlertBox);
    disableOutputBtns();
    stopAudioPlayback();
    localStorage.removeItem('lf_last');
    sourceText.focus();
  });

  swapBtn.addEventListener('click', () => {
    const srcVal = sourceLangSel.value;
    const tgtVal = targetLangSel.value;

    const newSrc = srcVal === 'auto' ? tgtVal : tgtVal;
    const newTgt = srcVal === 'auto' ? tgtVal : srcVal;

    sourceLangSel.value = newSrc;
    targetLangSel.value = newTgt;

    const srcText = sourceText.value;
    if (currentTranslatedText) {
      sourceText.value = currentTranslatedText;
      outputText.textContent = srcText;
      charCounter.textContent = `${currentTranslatedText.length} / 5000`;
      currentTranslatedText = srcText;
    }
    currentTargetLang = targetLangSel.value;
    detectedLabel.style.display = 'none';
    localStorage.setItem('lf_sourceLang', sourceLangSel.value);
    localStorage.setItem('lf_targetLang', targetLangSel.value);
    syncLangSelects();
  });

  /* ── Output button helpers ─────────────────────────────────────────────── */
  function enableOutputBtns()  { [copyBtn,ttsBtn,downloadAudioBtn,downloadTextBtn,favBtn].forEach(b=>b&&(b.disabled=false)); }
  function disableOutputBtns() { [copyBtn,ttsBtn,stopAudioBtn,downloadAudioBtn,downloadTextBtn,favBtn].forEach(b=>b&&(b.disabled=true)); if(stopAudioBtn)stopAudioBtn.style.display='none'; }
  function resetFavBtn() { if(!favBtn) return; favBtn.classList.remove('active'); const s=favBtn.querySelector('svg'); s.setAttribute('fill','none'); s.setAttribute('stroke','currentColor'); }

  function setButtonLabel(btn, text) {
    if (!btn) return;
    const tooltip = btn.querySelector('.btn-tooltip');
    const ownText = btn.querySelector('.btn-text');
    if (ownText) ownText.textContent = text;
    else if (tooltip) tooltip.textContent = text;
    else btn.title = text;
  }

  copyBtn.addEventListener('click', () => copyToClipboard(currentTranslatedText, copyBtn));

  downloadTextBtn.addEventListener('click', async () => {
    if (!currentTranslatedText) return;
    setLoading(downloadTextBtn, true);
    try {
      const res = await fetch('/download-text', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text:currentTranslatedText}) });
      triggerDownload(await res.blob(), 'translated_text.txt');
    } catch { showAlert(textAlertBox, 'Download failed.', 'error'); }
    finally { setLoading(downloadTextBtn, false); }
  });

  /* ── TTS ───────────────────────────────────────────────────────────────── */
  ttsBtn.addEventListener('click', () => generateAndPlayTTS(currentTranslatedText, currentTargetLang, {
    playBtn: ttsBtn,
    stopBtn: stopAudioBtn,
    onPlay: () => { setButtonLabel(ttsBtn, 'Stop'); },
    onEnd: () => { setButtonLabel(ttsBtn, 'Play'); }
  }));
  stopAudioBtn.addEventListener('click', stopAudioPlayback);

  async function generateAndPlayTTS(text, lang, options = {}) {
    if (!text) return;

    const playBtn = options.playBtn || ttsBtn;
    const stopBtn = options.stopBtn || stopAudioBtn;
    const onPlay  = typeof options.onPlay === 'function' ? options.onPlay : () => {};
    const onEnd   = typeof options.onEnd  === 'function' ? options.onEnd  : () => {};

    stopAudioPlayback();

    if (playBtn) { playBtn.disabled = true; playBtn.classList.add('loading'); }
    if (stopBtn) { stopBtn.style.display = 'inline-flex'; stopBtn.disabled = true; }

    const bcp47  = (typeof _LANG_TO_BCP47 !== 'undefined' && _LANG_TO_BCP47[lang])
                   || (lang.includes('-') ? lang : lang + '-' + lang.toUpperCase());
    const voices = (window.speechSynthesis && typeof _getVoices === 'function')
                   ? await _getVoices() : [];
    const voice  = (typeof _pickVoice === 'function') ? _pickVoice(voices, bcp47) : null;

    if (window.speechSynthesis && voice) {
      if (playBtn) { playBtn.style.display = 'none'; playBtn.classList.remove('loading'); }
      if (stopBtn) { stopBtn.style.display = 'inline-flex'; stopBtn.disabled = false; }
      onPlay();

      const utterance  = new SpeechSynthesisUtterance(text);
      utterance.voice  = voice;
      utterance.lang   = voice.lang;
      utterance.rate   = 0.95;
      utterance.pitch  = 1.0;

      const resetTts = () => {
        ttsAudio = null;
        if (playBtn) {
          playBtn.style.display = 'inline-flex';
          playBtn.disabled = false;
          playBtn.classList.remove('loading');
          setButtonLabel(playBtn, 'Play');
        }
        if (stopBtn) { stopBtn.style.display = 'none'; stopBtn.disabled = true; }
        onEnd();
      };

      utterance.onend   = resetTts;
      utterance.onerror = () => { showAlert(textAlertBox, 'Audio playback failed.', 'error'); resetTts(); };
      window.speechSynthesis.speak(utterance);
      ttsAudio = { _isSpeechUtterance: true };
      return;
    }

    // Fallback: server-side gTTS
    try {
      const res = await apiFetch('/text-to-speech', { method: 'POST', body: { text, language: lang } });
      if (!res.ok) {
        showAlert(textAlertBox, res.data.error || 'Audio failed.', 'error');
        if (playBtn) { playBtn.disabled = false; playBtn.classList.remove('loading'); }
        if (stopBtn) { stopBtn.style.display = 'none'; stopBtn.disabled = true; }
        return;
      }

      currentAudioFilename = res.data.filename;
      ttsAudio = new Audio(res.data.audio_url);

      if (playBtn) { playBtn.style.display = 'none'; playBtn.classList.remove('loading'); }
      if (stopBtn) { stopBtn.style.display = 'inline-flex'; stopBtn.disabled = false; }
      onPlay();

      downloadAudioBtn.disabled = false;
      downloadAudioBtn.dataset.filename = res.data.filename;

      ttsAudio.play();

      const resetTts = () => {
        ttsAudio = null;
        if (playBtn) {
          playBtn.style.display = 'inline-flex';
          playBtn.disabled = false;
          playBtn.classList.remove('loading');
          setButtonLabel(playBtn, 'Play');
        }
        if (stopBtn) { stopBtn.style.display = 'none'; stopBtn.disabled = true; }
        onEnd();
      };

      ttsAudio.addEventListener('ended', resetTts);
      ttsAudio.addEventListener('error', () => { showAlert(textAlertBox, 'Audio playback failed.', 'error'); resetTts(); });

    } catch (err) {
      if (playBtn) { playBtn.disabled = false; playBtn.classList.remove('loading'); }
      if (stopBtn) { stopBtn.style.display = 'none'; stopBtn.disabled = true; }
      showAlert(textAlertBox, 'Audio generation failed. Please try again.', 'error');
    }
  }

  function stopAudioPlayback() {
    // Cancel any active Web Speech utterance
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    if (ttsAudio) {
      if (typeof ttsAudio.pause === 'function') {
        ttsAudio.pause();
        ttsAudio.currentTime = 0;
      }
      ttsAudio = null;
    }

    if (window._currentAudio) {
      window._currentAudio.pause();
      window._currentAudio.currentTime = 0;
      window._currentAudio = null;
    }

    // Reset text tab play button
    if (ttsBtn) {
      ttsBtn.style.display = 'inline-flex';
      ttsBtn.disabled = !currentTranslatedText;
      ttsBtn.classList.remove('loading');
      setButtonLabel(ttsBtn, 'Play');
    }

    // Reset voice tab TTS button fully
    if (voiceTtsBtn) {
      voiceTtsBtn.dataset.playing = 'false';
      voiceTtsBtn.disabled = !voiceTranslationText;
      setButtonLabel(voiceTtsBtn, 'Play');
      if (typeof _setTtsButtonState === 'function') {
        _setTtsButtonState(voiceTtsBtn, 'play');
      }
    }

    // Reset file tab TTS button fully
    if (fileTtsBtn) {
      fileTtsBtn.dataset.playing = 'false';
      fileTtsBtn.disabled = !fileTranslatedText;
      setButtonLabel(fileTtsBtn, 'Play');
      if (typeof _setTtsButtonState === 'function') {
        _setTtsButtonState(fileTtsBtn, 'play');
      }
    }

    if (stopAudioBtn) {
      stopAudioBtn.style.display = 'none';
      stopAudioBtn.disabled = true;
    }

    if (window._currentTtsTriggerBtn) {
      if (typeof _setTtsButtonState === 'function') {
        _setTtsButtonState(window._currentTtsTriggerBtn, 'play');
      }
      window._currentTtsTriggerBtn = null;
    }
  }

  downloadAudioBtn.addEventListener('click', async () => {
    const fn = downloadAudioBtn.dataset.filename;
    if (fn) { window.location.href=`/download-audio/${fn}`; return; }
    if (!currentTranslatedText) return;
    setLoading(downloadAudioBtn, true);
    const res = await apiFetch('/text-to-speech',{method:'POST',body:{text:currentTranslatedText,language:currentTargetLang}});
    setLoading(downloadAudioBtn, false);
    if (res.ok) window.location.href=`/download-audio/${res.data.filename}`;
  });

  favBtn.addEventListener('click', async () => {
    if (!currentTranslationId) return;
    favBtn.disabled = true;
    const res = await apiFetch(`/favorite/${currentTranslationId}`,{method:'POST'});
    favBtn.disabled = false;
    if (res.ok) {
      const isFav = res.data.is_favorite;
      favBtn.classList.toggle('active', isFav);
      const s = favBtn.querySelector('svg');
      s.setAttribute('fill', isFav ? 'var(--warning)' : 'none');
      s.setAttribute('stroke', isFav ? 'var(--warning)' : 'currentColor');
    }
  });

  /* ══════════════════════════════════════════════════════════════════════════
     VOICE RECORDING — Text panel mic button
  ══════════════════════════════════════════════════════════════════════════ */
  if (recordBtn) {
    recordBtn.addEventListener('click', () => {
      isRecording ? stopInlineRecording() : startInlineRecording();
    });
  }

  async function startInlineRecording() {
    if (isRecording) return;
    clearAlert(textAlertBox);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio:true });
      recordingChunks = [];
      mediaRecorder = new MediaRecorder(stream, { mimeType: getBestMime() });
      mediaRecorder.ondataavailable = e => { if(e.data.size>0) recordingChunks.push(e.data); };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t=>t.stop());
        const blob = new Blob(recordingChunks, { type: getBestMime() });
        await transcribeAndFill(blob, getBestExt(), sourceLangSel.value, sourceText, textAlertBox);
      };
      mediaRecorder.start(250);
      isRecording = true;
      recordBtn.classList.add('recording');
      recordBtn.title = 'Click to stop recording';
      if (recordingIndicator) recordingIndicator.classList.add('visible');
    } catch(err) {
      showAlert(textAlertBox, err.name==='NotAllowedError' ? 'Microphone access denied. Please allow it in browser settings.' : `Mic error: ${err.message}`, 'error');
    }
  }

  function stopInlineRecording() {
    if (!isRecording || !mediaRecorder) return;
    mediaRecorder.stop();
    isRecording = false;
    recordBtn.classList.remove('recording');
    recordBtn.title = 'Click to record voice. Click again to stop.';
    if (recordingIndicator) recordingIndicator.classList.remove('visible');
  }

  /* ══════════════════════════════════════════════════════════════════════════
     VOICE TAB — Microphone recording
  ══════════════════════════════════════════════════════════════════════════ */
  if (voiceRecordBtn) voiceRecordBtn.addEventListener('click', startVoiceRecording);
  if (voiceStopBtn) voiceStopBtn.addEventListener('click', stopVoiceRecording);

  async function startVoiceRecording() {
    if (voiceIsRecording) return;
    clearAlert(voiceAlertBox);
    try {
      voiceStream = await navigator.mediaDevices.getUserMedia({ audio:true });
      voiceChunks = [];
      voiceMediaRecorder = new MediaRecorder(voiceStream, { mimeType: getBestMime() });
      voiceMediaRecorder.ondataavailable = e => { if(e.data.size>0) voiceChunks.push(e.data); };
      voiceMediaRecorder.onstop = async () => {
        if (voiceStream) voiceStream.getTracks().forEach(t=>t.stop());
        voiceStream = null;
        const blob = new Blob(voiceChunks, { type: getBestMime() });
        await transcribeVoiceBlob(blob, getBestExt());
      };
      voiceMediaRecorder.start(250);
      voiceIsRecording = true;

      voiceRecordBtn.style.display = 'none';
      voiceStopBtn.style.display   = 'flex';
      voiceRecordingIndicator.classList.add('visible');
      const micHint = document.getElementById('vfMicHint');
      if (micHint) micHint.textContent = 'Recording… click Stop when done';
    } catch(err) {
      showAlert(voiceAlertBox, err.name==='NotAllowedError' ? 'Microphone access denied. Please allow it in browser settings.' : `Mic error: ${err.message}`, 'error');
    }
  }

  function stopVoiceRecording() {
    if (!voiceIsRecording || !voiceMediaRecorder) return;
    voiceMediaRecorder.stop();
    voiceIsRecording = false;
    voiceRecordBtn.style.display = 'flex';
    voiceStopBtn.style.display   = 'none';
    voiceRecordingIndicator.classList.remove('visible');
    const micHint = document.getElementById('vfMicHint');
    if (micHint) micHint.textContent = 'Click to start speaking';
  }

  async function transcribeVoiceBlob(blob, ext) {
    voiceTranscription.value = '';
    voiceTranscribeStatus.textContent = '⏳ Transcribing…';
    voiceTranslateBtn.disabled = true;
    clearAlert(voiceAlertBox);

    const formData = new FormData();
    formData.append('audio', blob, `recording.${ext}`);
    formData.append('source_language', voiceSourceLang.value === 'auto' ? 'en' : voiceSourceLang.value);

    try {
      const res = await fetch('/speech-to-text', { method:'POST', body:formData, credentials:'same-origin' });
      const data = await res.json();
      voiceTranscribeStatus.textContent = '';
      if (data.error) {
        showAlert(voiceAlertBox, data.error, 'error');
      } else {
        voiceTranscription.value = data.text;
        voiceTranslateBtn.disabled = false;
      }
    } catch {
      voiceTranscribeStatus.textContent = '';
      showAlert(voiceAlertBox, 'Transcription failed. Please try again.', 'error');
    }
  }

  /* ── Audio File Upload in Voice Tab ────────────────────────────────────── */
  audioDropZone.addEventListener('click', () => audioFileInput.click());
  audioDropZone.addEventListener('keydown', e => { if(e.key==='Enter'||e.key===' ') audioFileInput.click(); });

  audioDropZone.addEventListener('dragover', e => { e.preventDefault(); audioDropZone.classList.add('dragging'); });
  audioDropZone.addEventListener('dragleave', () => audioDropZone.classList.remove('dragging'));
  audioDropZone.addEventListener('drop', e => {
    e.preventDefault(); audioDropZone.classList.remove('dragging');
    const f = e.dataTransfer.files[0];
    if (f) handleAudioFileSelected(f);
  });

  audioFileInput.addEventListener('change', () => {
    if (audioFileInput.files[0]) handleAudioFileSelected(audioFileInput.files[0]);
  });

  function handleAudioFileSelected(file) {
    clearAlert(voiceAlertBox);
    const allowed = ['mp3','wav','ogg','flac','m4a','webm'];
    const ext = file.name.split('.').pop().toLowerCase();
    if (!allowed.includes(ext)) {
      showAlert(voiceAlertBox, `Unsupported format ".${ext}". Use mp3, wav, ogg, m4a, or webm.`, 'error'); return;
    }
    const sizeMB = file.size / (1024*1024);
    if (sizeMB > 25) {
      showAlert(voiceAlertBox, `File too large (${sizeMB.toFixed(1)} MB). Max is 25 MB.`, 'error'); return;
    }
    audioFileName.textContent = `${file.name}  (${sizeMB.toFixed(2)} MB)`;
    audioFileName.style.display = 'block';
    audioUploadTranscribeBtn.style.display = 'flex';
    audioUploadTranscribeBtn.dataset.file = file.name;
    audioUploadTranscribeBtn._file = file;
  }

  audioUploadTranscribeBtn.addEventListener('click', async () => {
    const file = audioUploadTranscribeBtn._file;
    if (!file) return;
    clearAlert(voiceAlertBox);
    setLoading(audioUploadTranscribeBtn, true);
    voiceTranscription.value = '';
    voiceTranscribeStatus.textContent = '⏳ Transcribing uploaded file…';
    voiceTranslateBtn.disabled = true;

    const formData = new FormData();
    formData.append('audio', file, file.name);
    formData.append('source_language', voiceSourceLang.value === 'auto' ? 'en' : voiceSourceLang.value);

    try {
      const res = await fetch('/speech-to-text', { method:'POST', body:formData, credentials:'same-origin' });
      const data = await res.json();
      voiceTranscribeStatus.textContent = '';
      setLoading(audioUploadTranscribeBtn, false);
      if (data.error) {
        showAlert(voiceAlertBox, data.error, 'error');
      } else {
        voiceTranscription.value = data.text;
        voiceTranslateBtn.disabled = false;
        showAlert(voiceAlertBox, '✓ Transcription complete. Click Translate to continue.', 'success', 4000);
      }
    } catch {
      voiceTranscribeStatus.textContent = '';
      setLoading(audioUploadTranscribeBtn, false);
      showAlert(voiceAlertBox, 'Transcription failed. Please try again.', 'error');
    }
  });

  /* ── Voice translate / copy / tts / download / clear ──────────────────── */
  voiceTranslateBtn.addEventListener('click', async () => {
    stopAudioPlayback();
    const text = voiceTranscription.value.trim();
    if (!text) return;
    setLoading(voiceTranslateBtn, true);
    voiceTranslation.value = 'Translating…';
    const res = await apiFetch('/translate', {
      method:'POST',
      body:{ text, source_language:voiceSourceLang.value, target_language:voiceTargetLang.value }
    });
    setLoading(voiceTranslateBtn, false);
    if (res.ok) {
      voiceTranslationText = res.data.translated_text;
      voiceTranslation.value = voiceTranslationText;
      voiceCopyBtn.disabled = false;
      voiceTtsBtn.disabled  = false;
      voiceDownloadBtn.disabled = false;
    } else {
      showAlert(voiceAlertBox, res.data.error||'Translation failed.', 'error');
      voiceTranslation.value = '';
    }
  });

  voiceCopyBtn.addEventListener('click', () => copyToClipboard(voiceTranslationText, voiceCopyBtn));

  voiceTtsBtn.addEventListener('click', () => {
    if (voiceTtsBtn.dataset.playing === 'true') {
      // Stop playback and fully reset button
      stopAudioPlayback();
      voiceTtsBtn.dataset.playing = 'false';
      voiceTtsBtn.disabled = !voiceTranslationText;
      setButtonLabel(voiceTtsBtn, 'Play');
      if (typeof _setTtsButtonState === 'function') _setTtsButtonState(voiceTtsBtn, 'play');
      return;
    }
    if (!voiceTranslationText) return;
    
    voiceTtsBtn.disabled = true;
    voiceTtsBtn.dataset.playing = 'true';
    let promiseResolved = false;
    
    playTTS(voiceTranslationText, voiceTargetLang.value, voiceTtsBtn)
      .then(() => {
        promiseResolved = true;
        voiceTtsBtn.dataset.playing = 'false';
        voiceTtsBtn.disabled = !voiceTranslationText;
        setButtonLabel(voiceTtsBtn, 'Play');
      })
      .catch(() => {
        promiseResolved = true;
        voiceTtsBtn.dataset.playing = 'false';
        voiceTtsBtn.disabled = !voiceTranslationText;
        setButtonLabel(voiceTtsBtn, 'Play');
      });
    
    // Safety timeout: if promise doesn't resolve within 30 seconds, reset button anyway
    setTimeout(() => {
      if (!promiseResolved) {
        voiceTtsBtn.dataset.playing = 'false';
        voiceTtsBtn.disabled = !voiceTranslationText;
        setButtonLabel(voiceTtsBtn, 'Play');
      }
    }, 30000);
  });

  if (fileTtsBtn) {
    fileTtsBtn.addEventListener('click', () => {
      if (fileTtsBtn.dataset.playing === 'true') {
        // Stop playback and fully reset button
        stopAudioPlayback();
        fileTtsBtn.dataset.playing = 'false';
        fileTtsBtn.disabled = !fileTranslatedText;
        setButtonLabel(fileTtsBtn, 'Play');
        if (typeof _setTtsButtonState === 'function') _setTtsButtonState(fileTtsBtn, 'play');
        return;
      }
      if (!fileTranslatedText) return;
      
      fileTtsBtn.disabled = true;
      fileTtsBtn.dataset.playing = 'true';
      let promiseResolved = false;
      
      playTTS(fileTranslatedText, fileTargetLang.value, fileTtsBtn)
        .then(() => {
          promiseResolved = true;
          fileTtsBtn.dataset.playing = 'false';
          fileTtsBtn.disabled = !fileTranslatedText;
          setButtonLabel(fileTtsBtn, 'Play');
        })
        .catch(() => {
          promiseResolved = true;
          fileTtsBtn.dataset.playing = 'false';
          fileTtsBtn.disabled = !fileTranslatedText;
          setButtonLabel(fileTtsBtn, 'Play');
        });
      
      // Safety timeout: if promise doesn't resolve within 30 seconds, reset button anyway
      setTimeout(() => {
        if (!promiseResolved) {
          fileTtsBtn.dataset.playing = 'false';
          fileTtsBtn.disabled = !fileTranslatedText;
          setButtonLabel(fileTtsBtn, 'Play');
        }
      }, 30000);
    });
  }

  voiceDownloadBtn.addEventListener('click', async () => {
    if (!voiceTranslationText) return;
    setLoading(voiceDownloadBtn, true);
    try {
      const res = await fetch('/download-text',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:voiceTranslationText})});
      triggerDownload(await res.blob(), 'voice_translation.txt');
    } catch { showAlert(voiceAlertBox,'Download failed.','error'); }
    finally { setLoading(voiceDownloadBtn, false); }
  });

  voiceClearBtn.addEventListener('click', () => {
    stopAudioPlayback();
    voiceTranscription.value = '';
    voiceTranslation.value   = '';
    voiceTranslationText     = '';
    voiceTranscribeStatus.textContent = '';
    audioFileName.style.display = 'none';
    audioUploadTranscribeBtn.style.display = 'none';
    audioUploadTranscribeBtn._file = null;
    audioFileInput.value = '';
    voiceCopyBtn.disabled     = true;
    voiceTtsBtn.disabled      = true;
    voiceDownloadBtn.disabled = true;
    voiceTranslateBtn.disabled = true;
    clearAlert(voiceAlertBox);
  });

  /* ══════════════════════════════════════════════════════════════════════════
     SHARED: transcribe blob → fill a textarea
  ══════════════════════════════════════════════════════════════════════════ */
  async function transcribeAndFill(blob, ext, lang, targetEl, alertEl) {
    if (targetEl) { targetEl.value = '⏳ Transcribing…'; targetEl.disabled = true; }
    const fd = new FormData();
    fd.append('audio', blob, `recording.${ext}`);
    fd.append('source_language', lang === 'auto' ? 'en' : lang);
    try {
      const res  = await fetch('/speech-to-text', { method:'POST', body:fd, credentials:'same-origin' });
      const data = await res.json();
      if (data.error) {
        showAlert(alertEl, data.error, 'error');
        if (targetEl) targetEl.value = '';
      } else {
        if (targetEl) {
          targetEl.value = data.text;
          targetEl.dispatchEvent(new Event('input', { bubbles:true }));
        }
      }
    } catch {
      showAlert(alertEl, 'Speech recognition failed.', 'error');
      if (targetEl) targetEl.value = '';
    } finally {
      if (targetEl) targetEl.disabled = false;
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════
     FILE TRANSLATION TAB
  ══════════════════════════════════════════════════════════════════════════ */
  fileDropZone.addEventListener('click', () => fileInput.click());
  fileDropZone.addEventListener('keydown', e => { if(e.key==='Enter'||e.key===' ') fileInput.click(); });
  fileDropZone.addEventListener('dragover', e => { e.preventDefault(); fileDropZone.classList.add('dragging'); });
  fileDropZone.addEventListener('dragleave', () => fileDropZone.classList.remove('dragging'));
  fileDropZone.addEventListener('drop', e => {
    e.preventDefault(); fileDropZone.classList.remove('dragging');
    if (e.dataTransfer.files[0]) handleDocFileSelected(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener('change', () => { if(fileInput.files[0]) handleDocFileSelected(fileInput.files[0]); });

  const fileEmptyState = $('fileEmptyState');
  function _setFileResult(visible) {
    if (fileResultArea) fileResultArea.style.display = visible ? 'block' : 'none';
    if (fileEmptyState) fileEmptyState.style.display = visible ? 'none' : 'flex';
  }
  _setFileResult(false);

  function handleDocFileSelected(file) {
    clearAlert(fileAlertBox);
    _setFileResult(false);
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['txt','pdf','docx'].includes(ext)) {
      showAlert(fileAlertBox, `Invalid type ".${ext}". Upload .txt, .pdf, or .docx.`, 'error'); return;
    }
    const sizeMB = file.size/(1024*1024);
    if (sizeMB > 10) {
      showAlert(fileAlertBox, `File too large (${sizeMB.toFixed(1)} MB). Max 10 MB.`, 'error'); return;
    }
    selectedFile = file;
    fileNameText.textContent = `${file.name}  (${sizeMB.toFixed(2)} MB)`;
    fileNameDisplay.style.display = 'flex';
    fileTranslateBtn.disabled = false;
  }

  window.clearFileSelection = () => {
    selectedFile = null;
    fileInput.value = '';
    fileNameDisplay.style.display = 'none';
    fileTranslateBtn.disabled = true;
    _setFileResult(false);
    clearAlert(fileAlertBox);
    fileProgress.classList.remove('visible');
  };

  fileTranslateBtn.addEventListener('click', async () => {
    if (!selectedFile) { showAlert(fileAlertBox, 'Please select a file first.', 'warning'); return; }
    clearAlert(fileAlertBox);
    setLoading(fileTranslateBtn, true);
    fileProgress.classList.add('visible');
    _setFileResult(false);

    const fd = new FormData();
    fd.append('file', selectedFile);
    fd.append('source_language', fileSourceLang.value);
    fd.append('target_language', fileTargetLang.value);

    try {
      const res  = await fetch('/upload-file', { method:'POST', body:fd, credentials:'same-origin' });
      const data = await res.json();
      if (!res.ok) { showAlert(fileAlertBox, data.error||'Translation failed.', 'error'); return; }

      fileTranslatedText = data.translated_text;
      fileTranslationOutput.value = fileTranslatedText;
      _setFileResult(true);
      if (fileTtsBtn) {
        fileTtsBtn.disabled = false;
        fileTtsBtn.dataset.playing = 'false';
        setButtonLabel(fileTtsBtn, 'Play');
      }
      showAlert(fileAlertBox, `✓ Translated successfully${data.page_count ? ` (${data.page_count} pages)` : ''}.`, 'success');
    } catch {
      showAlert(fileAlertBox, 'Network error. Please try again.', 'error');
    } finally {
      setLoading(fileTranslateBtn, false);
      fileProgress.classList.remove('visible');
    }
  });

  fileCopyBtn && fileCopyBtn.addEventListener('click', () => copyToClipboard(fileTranslatedText, fileCopyBtn));

  fileDownloadBtn.addEventListener('click', async () => {
    if (!fileTranslatedText) return;
    setLoading(fileDownloadBtn, true);
    try {
      const res = await fetch('/download-text',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:fileTranslatedText})});
      triggerDownload(await res.blob(), 'translated_document.txt');
    } catch { showAlert(fileAlertBox,'Download failed.','error'); }
    finally { setLoading(fileDownloadBtn, false); }
  });

  /* ══════════════════════════════════════════════════════════════════════════
     UTILITIES
  ══════════════════════════════════════════════════════════════════════════ */
  function syncLangSelects() {
    const s = sourceLangSel?.value || 'auto';
    const t = targetLangSel?.value || 'es';
    if (voiceSourceLang) voiceSourceLang.value = s;
    if (voiceTargetLang) voiceTargetLang.value = t;
    if (fileSourceLang)  fileSourceLang.value  = s;
    if (fileTargetLang)  fileTargetLang.value   = t;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a   = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
  }

  function getBestMime() {
    const types = ['audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus','audio/ogg'];
    return types.find(t => MediaRecorder.isTypeSupported(t)) || 'audio/webm';
  }

  function getBestExt() {
    return getBestMime().includes('webm') ? 'webm' : 'ogg';
  }

});
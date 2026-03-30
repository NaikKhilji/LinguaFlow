"""
LinguaFlow - Audio Upload Routes
Handles microphone recordings and uploaded audio files → Speech-to-Text.
"""
import os
import logging
from flask import Blueprint, request, jsonify, current_app
from flask_login import login_required, current_user
from services.speech_service import speech_to_text, SUPPORTED_AUDIO_FORMATS, MAX_AUDIO_SIZE_MB

upload_bp = Blueprint('upload', __name__)
logger = logging.getLogger(__name__)


@upload_bp.route('/speech-to-text', methods=['POST'])
@login_required
def stt_from_upload():
    """
    Accept an audio file (uploaded or recorded blob) and return transcribed text.
    Expects multipart/form-data with:
      - audio: file blob
      - source_language: language code (optional, default 'en')
    """
    if 'audio' not in request.files:
        return jsonify({'error': 'No audio file attached'}), 400

    audio_file = request.files['audio']
    if not audio_file or audio_file.filename == '':
        return jsonify({'error': 'No audio file selected'}), 400

    source_language = request.form.get('source_language', 'en').strip()
    filename = audio_file.filename or 'recording.webm'

    # Guard against oversized uploads
    audio_file.seek(0, 2)
    size_mb = audio_file.tell() / (1024 * 1024)
    audio_file.seek(0)

    if size_mb > MAX_AUDIO_SIZE_MB:
        return jsonify({
            'error': f'Audio file is too large ({size_mb:.1f} MB). Maximum is {MAX_AUDIO_SIZE_MB} MB.'
        }), 413

    try:
        audio_bytes = audio_file.read()
        if not audio_bytes:
            return jsonify({'error': 'Uploaded audio file is empty.'}), 400

        result = speech_to_text(audio_bytes, filename, source_language)

        if 'error' in result:
            return jsonify({'error': result['error']}), 422

        return jsonify({
            'text': result['text'],
            'language': result.get('language', source_language)
        })

    except Exception as err:
        logger.exception('Unexpected error in /speech-to-text: %s', err)
        return jsonify({'error': 'Internal server error while processing audio.'}), 500

"""
LinguaFlow - Translation Routes
Core translation, history, and favorites API endpoints.
"""
import os
import logging
from flask import (Blueprint, request, jsonify, send_file,
                   render_template, current_app)
from flask_login import login_required, current_user
from models import db, Translation, Favorite
from services.translation_service import (
    translate_text, translate_large_text, detect_language, LANGUAGES
)
from services.speech_service import text_to_speech
from services.file_service import extract_text_from_file

translate_bp = Blueprint('translate', __name__)
logger = logging.getLogger(__name__)

HISTORY_PAGE_SIZE = 10


# ─── Core Translation ──────────────────────────────────────────────────────────

@translate_bp.route('/translate', methods=['POST'])
@login_required
def translate():
    """Translate plain text. Saves to history."""
    data = request.get_json(silent=True)
    if not data:
        return jsonify({'error': 'Invalid request body'}), 400

    text = (data.get('text') or '').strip()
    source = (data.get('source_language') or 'auto').strip()
    target = (data.get('target_language') or 'en').strip()

    if not text:
        return jsonify({'error': 'Please enter text to translate'}), 400
    if not target or target == 'auto':
        return jsonify({'error': 'Please select a target language'}), 400
    if len(text) > 5000:
        return jsonify({'error': 'Text exceeds the 5,000 character limit'}), 400

    result = translate_text(text, source, target)
    if 'error' in result:
        return jsonify({'error': result['error']}), 502

    # Persist to history
    try:
        entry = Translation(
            user_id=current_user.id,
            original_text=text,
            translated_text=result['translated_text'],
            source_language=result['source_language'],
            source_language_name=result['source_language_name'],
            target_language=result['target_language'],
            target_language_name=result['target_language_name'],
            char_count=result['char_count'],
            translation_type='text'
        )
        db.session.add(entry)
        db.session.commit()
        result['translation_id'] = entry.id
        result['is_favorite'] = False
    except Exception as e:
        logger.error(f"DB save error: {e}")
        db.session.rollback()

    return jsonify(result)


@translate_bp.route('/detect', methods=['POST'])
@login_required
def detect():
    """Auto-detect the language of supplied text."""
    data = request.get_json(silent=True) or {}
    text = (data.get('text') or '').strip()
    if not text:
        return jsonify({'error': 'No text provided'}), 400
    result = detect_language(text)
    return jsonify(result)


@translate_bp.route('/languages', methods=['GET'])
def get_languages():
    """Return all supported language codes and names."""
    return jsonify(LANGUAGES)


# ─── History ───────────────────────────────────────────────────────────────────

@translate_bp.route('/history', methods=['GET'])
@login_required
def get_history():
    """Paginated translation history for current user."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', HISTORY_PAGE_SIZE, type=int)
    per_page = min(per_page, 50)  # cap to prevent abuse

    query = (Translation.query
             .filter_by(user_id=current_user.id)
             .order_by(Translation.created_at.desc()))

    pagination = query.paginate(page=page, per_page=per_page, error_out=False)
    items = [t.to_dict() for t in pagination.items]

    return jsonify({
        'items': items,
        'total': pagination.total,
        'pages': pagination.pages,
        'current_page': page,
        'has_next': pagination.has_next,
        'has_prev': pagination.has_prev
    })


@translate_bp.route('/history/clear', methods=['DELETE'])
@login_required
def clear_history():
    """Delete all history entries for the current user."""
    deleted = Translation.query.filter_by(user_id=current_user.id).delete()
    db.session.commit()
    return jsonify({'success': True, 'deleted_count': deleted})


@translate_bp.route('/history/<int:translation_id>', methods=['DELETE'])
@login_required
def delete_history_item(translation_id):
    """Delete a single history entry owned by the current user."""
    entry = Translation.query.filter_by(
        id=translation_id, user_id=current_user.id
    ).first_or_404()
    db.session.delete(entry)
    db.session.commit()
    return jsonify({'success': True, 'deleted_id': translation_id})


# ─── Favorites ─────────────────────────────────────────────────────────────────

@translate_bp.route('/favorite/<int:translation_id>', methods=['POST'])
@login_required
def toggle_favorite(translation_id):
    """Toggle favorite status on a translation."""
    entry = Translation.query.filter_by(
        id=translation_id, user_id=current_user.id
    ).first_or_404()

    existing = Favorite.query.filter_by(
        user_id=current_user.id, translation_id=translation_id
    ).first()

    if existing:
        db.session.delete(existing)
        db.session.commit()
        return jsonify({'success': True, 'is_favorite': False})
    else:
        fav = Favorite(user_id=current_user.id, translation_id=translation_id)
        db.session.add(fav)
        db.session.commit()
        return jsonify({'success': True, 'is_favorite': True})


@translate_bp.route('/favorites', methods=['GET'])
@login_required
def get_favorites():
    """Return all favorites for the current user, newest first."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', HISTORY_PAGE_SIZE, type=int)

    fav_ids = (db.session.query(Favorite.translation_id)
               .filter_by(user_id=current_user.id)
               .subquery())

    query = (Translation.query
             .filter(Translation.id.in_(fav_ids))
             .order_by(Translation.created_at.desc()))

    pagination = query.paginate(page=page, per_page=per_page, error_out=False)
    items = [t.to_dict() for t in pagination.items]

    return jsonify({
        'items': items,
        'total': pagination.total,
        'pages': pagination.pages,
        'current_page': page,
        'has_next': pagination.has_next,
        'has_prev': pagination.has_prev
    })


# ─── Text-to-Speech ────────────────────────────────────────────────────────────

@translate_bp.route('/text-to-speech', methods=['POST'])
@login_required
def tts():
    """Generate TTS audio for the given text and language."""
    data = request.get_json(silent=True) or {}
    text = (data.get('text') or '').strip()
    language = (data.get('language') or 'en').strip()

    if not text:
        return jsonify({'error': 'No text provided'}), 400

    audio_dir = os.path.join(current_app.root_path, 'static', 'audio')
    os.makedirs(audio_dir, exist_ok=True)

    result = text_to_speech(text, language, audio_dir)
    if 'error' in result:
        return jsonify({'error': result['error']}), 502

    audio_url = f"/static/audio/{result['filename']}"
    return jsonify({'audio_url': audio_url, 'filename': result['filename']})


@translate_bp.route('/download-audio/<filename>')
@login_required
def download_audio(filename):
    """Serve a generated TTS audio file for download."""
    # Sanitise: strip any path components, enforce tts_ prefix and .mp3 extension
    safe = os.path.basename(filename)
    if not safe.startswith('tts_') or not safe.endswith('.mp3'):
        return jsonify({'error': 'Invalid audio file'}), 400
    path = os.path.join(current_app.root_path, 'static', 'audio', safe)
    if not os.path.exists(path):
        return jsonify({'error': 'Audio file not found'}), 404
    return send_file(path, as_attachment=True, download_name='translation_audio.mp3')


@translate_bp.route('/download-text', methods=['POST'])
@login_required
def download_text():
    """Return translated text as a downloadable .txt file."""
    import io
    data = request.get_json(silent=True) or {}
    text = data.get('text', '')
    if not text:
        return jsonify({'error': 'No text to download'}), 400
    buf = io.BytesIO(text.encode('utf-8'))
    buf.seek(0)
    return send_file(buf, as_attachment=True, download_name='translated_text.txt',
                     mimetype='text/plain')


# ─── File Translation ──────────────────────────────────────────────────────────

@translate_bp.route('/upload-file', methods=['POST'])
@login_required
def upload_file():
    """Upload a document, extract text, and translate it."""
    if 'file' not in request.files:
        return jsonify({'error': 'No file attached'}), 400

    f = request.files['file']
    if f.filename == '':
        return jsonify({'error': 'No file selected'}), 400

    source = request.form.get('source_language', 'auto')
    target = request.form.get('target_language', 'en')

    # Size guard
    f.seek(0, 2)
    size_mb = f.tell() / (1024 * 1024)
    f.seek(0)
    if size_mb > 10:
        return jsonify({'error': f'File too large ({size_mb:.1f} MB). Maximum is 10 MB.'}), 413

    file_bytes = f.read()
    extract_result = extract_text_from_file(file_bytes, f.filename)
    if 'error' in extract_result:
        return jsonify({'error': extract_result['error']}), 422

    text = extract_result['text']
    if len(text) > 50_000:
        return jsonify({'error': 'Extracted text exceeds 50,000 characters.'}), 413

    translate_result = translate_large_text(text, source, target)
    if 'error' in translate_result:
        return jsonify({'error': translate_result['error']}), 502

    # Save to history
    try:
        entry = Translation(
            user_id=current_user.id,
            original_text=text[:2000],  # Store preview only
            translated_text=translate_result['translated_text'][:2000],
            source_language=translate_result['source_language'],
            source_language_name=translate_result['source_language_name'],
            target_language=translate_result['target_language'],
            target_language_name=translate_result['target_language_name'],
            char_count=translate_result['char_count'],
            translation_type='file'
        )
        db.session.add(entry)
        db.session.commit()
        translate_result['translation_id'] = entry.id
    except Exception as e:
        logger.error(f"File translation DB error: {e}")
        db.session.rollback()

    translate_result['page_count'] = extract_result.get('page_count')
    translate_result['original_text'] = text
    return jsonify(translate_result)

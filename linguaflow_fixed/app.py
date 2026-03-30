"""
LinguaFlow - Main Application Entry Point
Flask app factory with all blueprints, login manager, and DB initialised.
"""
import os
import logging
import time
from datetime import timedelta
from flask import Flask, render_template, redirect, url_for
from flask_login import LoginManager, login_required, current_user
from dotenv import load_dotenv

load_dotenv()

# ─── App Factory ──────────────────────────────────────────────────────────────

def create_app():
    app = Flask(__name__)

    # ── Configuration ──────────────────────────────────────────────────────────
    app.config['SECRET_KEY'] = os.getenv('SECRET_KEY', os.urandom(32).hex())
    app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL', 'sqlite:///linguaflow.db')
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['MAX_CONTENT_LENGTH'] = 25 * 1024 * 1024  # 25 MB max upload
    app.config['UPLOAD_FOLDER'] = os.path.join(app.root_path, 'uploads')
    # Sessions expire after 7 days when "remember me" is used, 2 hours otherwise
    app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=7)
    app.config['SESSION_COOKIE_HTTPONLY'] = True
    app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    # TTS audio files older than this many hours get cleaned up automatically
    app.config['TTS_AUDIO_MAX_AGE_HOURS'] = int(os.getenv('TTS_AUDIO_MAX_AGE_HOURS', '24'))

    os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
    os.makedirs(os.path.join(app.root_path, 'static', 'audio'), exist_ok=True)

    # ── Database ───────────────────────────────────────────────────────────────
    from models import db, User
    db.init_app(app)

    # ── Login Manager ──────────────────────────────────────────────────────────
    login_manager = LoginManager()
    login_manager.init_app(app)
    login_manager.login_view = 'auth.login'
    login_manager.login_message = 'Please log in to access this page.'
    login_manager.login_message_category = 'warning'

    @login_manager.user_loader
    def load_user(user_id):
        return db.session.get(User, int(user_id))

    # ── Blueprints ─────────────────────────────────────────────────────────────
    from routes.auth import auth_bp
    from routes.translate import translate_bp
    from routes.upload import upload_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(translate_bp)
    app.register_blueprint(upload_bp)

    # ── Main page routes ───────────────────────────────────────────────────────
    from flask_login import login_required

    @app.route('/')
    @login_required
    def index():
        return render_template('index.html')

    @app.route('/history-page')
    @login_required
    def history_page():
        return render_template('history.html')

    @app.route('/favorites-page')
    @login_required
    def favorites_page():
        return render_template('favorites.html')

    # ── Error Handlers ─────────────────────────────────────────────────────
    @app.errorhandler(413)
    def too_large(e):
        from flask import jsonify
        return jsonify({'error': 'File too large. Maximum upload size is 25 MB.'}), 413

    @app.errorhandler(404)
    def not_found(e):
        return render_template('404.html'), 404

    @app.errorhandler(500)
    def server_error(e):
        return render_template('500.html'), 500

    # ── TTS Audio Cleanup ──────────────────────────────────────────────────
    @app.route('/admin/cleanup-audio', methods=['POST'])
    @login_required
    def cleanup_audio():
        """Clean up old TTS audio files. Can be called manually or by a cron job."""
        from flask import jsonify
        audio_dir = os.path.join(app.root_path, 'static', 'audio')
        max_age_secs = app.config['TTS_AUDIO_MAX_AGE_HOURS'] * 3600
        now = time.time()
        removed = 0
        errors = 0
        if os.path.isdir(audio_dir):
            for fname in os.listdir(audio_dir):
                if not fname.startswith('tts_') or not fname.endswith('.mp3'):
                    continue
                fpath = os.path.join(audio_dir, fname)
                try:
                    if now - os.path.getmtime(fpath) > max_age_secs:
                        os.remove(fpath)
                        removed += 1
                except OSError:
                    errors += 1
        return jsonify({'removed': removed, 'errors': errors})

    # ── Logging ────────────────────────────────────────────────────────────────
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s [%(levelname)s] %(name)s: %(message)s'
    )

    # ── DB Init ────────────────────────────────────────────────────────────────
    with app.app_context():
        db.create_all()
        # Clean up any TTS files older than the configured max age on startup
        _cleanup_old_tts(app)

    return app


def _cleanup_old_tts(app):
    """Remove stale TTS mp3 files on startup."""
    audio_dir = os.path.join(app.root_path, 'static', 'audio')
    max_age = app.config.get('TTS_AUDIO_MAX_AGE_HOURS', 24) * 3600
    now = time.time()
    removed = 0
    if not os.path.isdir(audio_dir):
        return
    for fname in os.listdir(audio_dir):
        if not fname.startswith('tts_') or not fname.endswith('.mp3'):
            continue
        fpath = os.path.join(audio_dir, fname)
        try:
            if now - os.path.getmtime(fpath) > max_age:
                os.remove(fpath)
                removed += 1
        except OSError:
            pass
    if removed:
        logging.getLogger(__name__).info(f"Startup cleanup: removed {removed} stale TTS file(s).")


# ─── Entry Point ──────────────────────────────────────────────────────────────

app = create_app()

if __name__ == '__main__':
    app.run(debug=os.getenv('FLASK_DEBUG', 'false').lower() == 'true', port=5000)

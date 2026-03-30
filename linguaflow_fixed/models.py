"""
LinguaFlow - Database Models
Defines User, Translation, and Favorite models with relationships.
"""
from flask_sqlalchemy import SQLAlchemy
from flask_login import UserMixin
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime, timezone

db = SQLAlchemy()

def _utcnow():
    """Timezone-aware UTC now — replaces deprecated datetime.utcnow()."""
    return datetime.now(timezone.utc)


class User(UserMixin, db.Model):
    """User account model with secure password hashing."""
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    created_at = db.Column(db.DateTime, default=_utcnow)
    is_active = db.Column(db.Boolean, default=True)

    # Relationships
    translations = db.relationship('Translation', backref='user', lazy='dynamic',
                                   cascade='all, delete-orphan')
    favorites = db.relationship('Favorite', backref='user', lazy='dynamic',
                                cascade='all, delete-orphan')

    def set_password(self, password):
        """Hash and store the password."""
        self.password_hash = generate_password_hash(password, method='pbkdf2:sha256')

    def check_password(self, password):
        """Verify password against stored hash."""
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'email': self.email,
            'created_at': self.created_at.isoformat()
        }

    def __repr__(self):
        return f'<User {self.username}>'


class Translation(db.Model):
    """Stores every translation performed by a user."""
    __tablename__ = 'translations'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False, index=True)
    original_text = db.Column(db.Text, nullable=False)
    translated_text = db.Column(db.Text, nullable=False)
    source_language = db.Column(db.String(10), nullable=False)
    source_language_name = db.Column(db.String(60), nullable=False, default='')
    target_language = db.Column(db.String(10), nullable=False)
    target_language_name = db.Column(db.String(60), nullable=False, default='')
    char_count = db.Column(db.Integer, default=0)
    translation_type = db.Column(db.String(20), default='text')  # text, file, audio
    created_at = db.Column(db.DateTime, default=_utcnow, index=True)

    # One translation may have one favorite record
    favorite = db.relationship('Favorite', backref='translation', uselist=False,
                               cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'original_text': self.original_text,
            'translated_text': self.translated_text,
            'source_language': self.source_language,
            'source_language_name': self.source_language_name,
            'target_language': self.target_language,
            'target_language_name': self.target_language_name,
            'char_count': self.char_count,
            'translation_type': self.translation_type,
            'created_at': self.created_at.isoformat(),
            'is_favorite': self.favorite is not None
        }

    def __repr__(self):
        return f'<Translation {self.id}: {self.source_language}→{self.target_language}>'


class Favorite(db.Model):
    """Tracks which translations a user has starred."""
    __tablename__ = 'favorites'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False, index=True)
    translation_id = db.Column(db.Integer, db.ForeignKey('translations.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=_utcnow)

    __table_args__ = (
        db.UniqueConstraint('user_id', 'translation_id', name='unique_user_favorite'),
    )

    def to_dict(self):
        return {
            'id': self.id,
            'translation_id': self.translation_id,
            'created_at': self.created_at.isoformat()
        }

    def __repr__(self):
        return f'<Favorite user={self.user_id} translation={self.translation_id}>'

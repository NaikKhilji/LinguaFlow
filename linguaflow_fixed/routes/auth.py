"""
LinguaFlow - Authentication Routes
Signup, Login, Logout with flash messages and session management.
"""
import re
from flask import Blueprint, render_template, request, redirect, url_for, flash, session
from flask_login import login_user, logout_user, login_required, current_user
from models import db, User

auth_bp = Blueprint('auth', __name__)

EMAIL_RE = re.compile(r'^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$')
USERNAME_RE = re.compile(r'^[a-zA-Z0-9_\-]{3,30}$')


@auth_bp.route('/signup', methods=['GET', 'POST'])
def signup():
    if current_user.is_authenticated:
        return redirect(url_for('index'))

    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        email = request.form.get('email', '').strip().lower()
        password = request.form.get('password', '')
        confirm = request.form.get('confirm_password', '')

        # --- Validation ---
        errors = []
        if not USERNAME_RE.match(username):
            errors.append('Username must be 3–30 characters (letters, numbers, _ or -).')
        if not EMAIL_RE.match(email):
            errors.append('Enter a valid email address.')
        if len(password) < 8:
            errors.append('Password must be at least 8 characters.')
        if password != confirm:
            errors.append('Passwords do not match.')
        if User.query.filter_by(username=username).first():
            errors.append('Username is already taken.')
        if User.query.filter_by(email=email).first():
            errors.append('An account with this email already exists.')

        if errors:
            for e in errors:
                flash(e, 'error')
            return render_template('signup.html', username=username, email=email)

        # --- Create user ---
        user = User(username=username, email=email)
        user.set_password(password)
        db.session.add(user)
        db.session.commit()

        flash('Account created! Please log in.', 'success')
        return redirect(url_for('auth.login'))

    return render_template('signup.html')


@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    if current_user.is_authenticated:
        return redirect(url_for('index'))

    if request.method == 'POST':
        identifier = request.form.get('identifier', '').strip()
        password = request.form.get('password', '')
        remember = request.form.get('remember') == 'on'

        if not identifier or not password:
            flash('Please enter your username/email and password.', 'error')
            return render_template('login.html', identifier=identifier)

        # Allow login via username OR email
        user = User.query.filter(
            (User.username == identifier) | (User.email == identifier.lower())
        ).first()

        if not user or not user.check_password(password):
            flash('Invalid credentials. Please try again.', 'error')
            return render_template('login.html', identifier=identifier)

        if not user.is_active:
            flash('This account has been disabled. Contact support.', 'error')
            return render_template('login.html')

        login_user(user, remember=remember)
        flash(f'Welcome back, {user.username}!', 'success')

        # Safe redirect after login (avoid malformed encoded paths like %00)
        next_page = request.args.get('next', '')
        if next_page:
            # Only allow local paths and reject null bytes / absolute URLs
            from urllib.parse import unquote
            try:
                next_page_decoded = unquote(next_page)
            except Exception:
                next_page_decoded = next_page

            if next_page_decoded and next_page_decoded.startswith('/') and '\x00' not in next_page_decoded:
                return redirect(next_page_decoded)

        return redirect(url_for('index'))

    return render_template('login.html')


@auth_bp.route('/logout')
@login_required
def logout():
    logout_user()
    flash('You have been logged out.', 'info')
    return redirect(url_for('auth.login'))

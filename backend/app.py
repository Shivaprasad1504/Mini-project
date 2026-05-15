"""
PEER-TO-PEER BOOK EXCHANGE BARTER SYSTEM
Backend: Python + Flask + SQLite
DBMS Mini Project
"""

from flask import Flask, request, jsonify, session, send_from_directory
from flask_cors import CORS
import sqlite3, hashlib, os, re
from datetime import datetime
from functools import wraps

app = Flask(__name__, static_folder='../frontend', static_url_path='')
app.secret_key = 'book_barter_secret_2024'
CORS(app, supports_credentials=True)

DB_PATH = os.path.join(os.path.dirname(__file__), '..', 'database', 'book_barter.db')

# ─────────────────────────────────────────────
#  DB HELPERS
# ─────────────────────────────────────────────
def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row          # dict-like rows
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def hash_password(pw: str) -> str:
    return hashlib.sha256(pw.encode()).hexdigest()

def init_db():
    """Create tables and seed data on first run."""
    schema = os.path.join(os.path.dirname(__file__), '..', 'database', 'schema.sql')
    with get_db() as conn:
        # Run only CREATE / INSERT statements (skip comment lines starting with --)
        with open(schema) as f:
            sql = f.read()
        # Execute block by block
        conn.executescript(sql)
    print("✅  Database initialized.")

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({'error': 'Login required'}), 401
        return f(*args, **kwargs)
    return decorated

# ─────────────────────────────────────────────
#  SERVE FRONTEND
# ─────────────────────────────────────────────
@app.route('/')
def index():
    return send_from_directory('../frontend', 'index.html')

# ─────────────────────────────────────────────
#  AUTH ROUTES
# ─────────────────────────────────────────────
@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    required = ['username', 'email', 'password', 'full_name']
    if not all(data.get(k) for k in required):
        return jsonify({'error': 'All fields required'}), 400

    if not re.match(r'^[^@]+@[^@]+\.[^@]+$', data['email']):
        return jsonify({'error': 'Invalid email'}), 400

    try:
        with get_db() as conn:
            conn.execute(
                """INSERT INTO users (username, email, password, full_name, phone, location)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (data['username'], data['email'], hash_password(data['password']),
                 data['full_name'], data.get('phone',''), data.get('location',''))
            )
        return jsonify({'message': 'Registration successful!'}), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Username or email already exists'}), 409

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    with get_db() as conn:
        user = conn.execute(
            "SELECT * FROM users WHERE username=? AND password=?",
            (data.get('username'), hash_password(data.get('password','')))
        ).fetchone()
    if not user:
        return jsonify({'error': 'Invalid credentials'}), 401
    session['user_id']  = user['user_id']
    session['username'] = user['username']
    return jsonify({'message': 'Logged in', 'user': {
        'user_id':   user['user_id'],
        'username':  user['username'],
        'full_name': user['full_name'],
        'location':  user['location'],
        'rating':    user['rating']
    }})

@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'message': 'Logged out'})

@app.route('/api/me', methods=['GET'])
@login_required
def me():
    with get_db() as conn:
        user = conn.execute(
            "SELECT user_id,username,full_name,email,phone,location,bio,rating,created_at FROM users WHERE user_id=?",
            (session['user_id'],)
        ).fetchone()
    return jsonify(dict(user))

# ─────────────────────────────────────────────
#  BOOKS ROUTES
# ─────────────────────────────────────────────
@app.route('/api/books', methods=['GET'])
def get_books():
    genre  = request.args.get('genre', '')
    search = request.args.get('search', '')
    query  = """SELECT b.*, u.username, u.location, u.rating AS owner_rating
                FROM books b JOIN users u ON b.owner_id = u.user_id
                WHERE b.is_available = 1"""
    params = []
    if genre:
        query += " AND b.genre = ?"; params.append(genre)
    if search:
        query += " AND (b.title LIKE ? OR b.author LIKE ?)";
        params += [f'%{search}%', f'%{search}%']
    query += " ORDER BY b.listed_at DESC"
    with get_db() as conn:
        books = conn.execute(query, params).fetchall()
    return jsonify([dict(b) for b in books])

@app.route('/api/books', methods=['POST'])
@login_required
def add_book():
    data = request.json
    if not data.get('title') or not data.get('author'):
        return jsonify({'error': 'Title and Author required'}), 400
    with get_db() as conn:
        conn.execute(
            """INSERT INTO books (owner_id, title, author, genre, condition, description)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (session['user_id'], data['title'], data['author'],
             data.get('genre',''), data.get('condition','Good'), data.get('description',''))
        )
    return jsonify({'message': 'Book listed successfully!'}), 201

@app.route('/api/books/mine', methods=['GET'])
@login_required
def my_books():
    with get_db() as conn:
        books = conn.execute(
            "SELECT * FROM books WHERE owner_id=? ORDER BY listed_at DESC",
            (session['user_id'],)
        ).fetchall()
    return jsonify([dict(b) for b in books])

@app.route('/api/books/<int:book_id>', methods=['DELETE'])
@login_required
def delete_book(book_id):
    with get_db() as conn:
        conn.execute(
            "DELETE FROM books WHERE book_id=? AND owner_id=?",
            (book_id, session['user_id'])
        )
    return jsonify({'message': 'Book removed'})

# ─────────────────────────────────────────────
#  BARTER REQUEST ROUTES
# ─────────────────────────────────────────────
@app.route('/api/barter', methods=['POST'])
@login_required
def create_barter():
    data = request.json
    with get_db() as conn:
        # Ensure offered book belongs to requester
        mine = conn.execute(
            "SELECT book_id FROM books WHERE book_id=? AND owner_id=?",
            (data.get('book_offered_id'), session['user_id'])
        ).fetchone()
        if not mine:
            return jsonify({'error': 'Offered book must be yours'}), 400

        # Prevent duplicate pending request
        dup = conn.execute(
            """SELECT request_id FROM barter_requests
               WHERE requester_id=? AND book_requested_id=? AND status='Pending'""",
            (session['user_id'], data.get('book_requested_id'))
        ).fetchone()
        if dup:
            return jsonify({'error': 'You already have a pending request for this book'}), 409

        conn.execute(
            """INSERT INTO barter_requests
               (requester_id, book_offered_id, book_requested_id, message)
               VALUES (?, ?, ?, ?)""",
            (session['user_id'], data['book_offered_id'],
             data['book_requested_id'], data.get('message',''))
        )
    return jsonify({'message': 'Barter request sent!'}), 201

@app.route('/api/barter/incoming', methods=['GET'])
@login_required
def incoming_requests():
    with get_db() as conn:
        rows = conn.execute(
            """SELECT br.*, u.username AS requester_name,
                      bo.title AS offered_title, bo.author AS offered_author, bo.condition AS offered_condition,
                      bw.title AS wanted_title,  bw.author AS wanted_author
               FROM barter_requests br
               JOIN users u  ON br.requester_id      = u.user_id
               JOIN books bo ON br.book_offered_id   = bo.book_id
               JOIN books bw ON br.book_requested_id = bw.book_id
               WHERE bw.owner_id = ? ORDER BY br.created_at DESC""",
            (session['user_id'],)
        ).fetchall()
    return jsonify([dict(r) for r in rows])

@app.route('/api/barter/outgoing', methods=['GET'])
@login_required
def outgoing_requests():
    with get_db() as conn:
        rows = conn.execute(
            """SELECT br.*, u.username AS owner_name,
                      bo.title AS offered_title, bw.title AS wanted_title
               FROM barter_requests br
               JOIN books bw ON br.book_requested_id = bw.book_id
               JOIN users u  ON bw.owner_id          = u.user_id
               JOIN books bo ON br.book_offered_id   = bo.book_id
               WHERE br.requester_id = ? ORDER BY br.created_at DESC""",
            (session['user_id'],)
        ).fetchall()
    return jsonify([dict(r) for r in rows])

@app.route('/api/barter/<int:req_id>/status', methods=['PUT'])
@login_required
def update_barter(req_id):
    status = request.json.get('status')
    if status not in ('Accepted', 'Rejected', 'Completed'):
        return jsonify({'error': 'Invalid status'}), 400

    with get_db() as conn:
        # Verify ownership
        row = conn.execute(
            """SELECT br.*, bw.owner_id FROM barter_requests br
               JOIN books bw ON br.book_requested_id = bw.book_id
               WHERE br.request_id = ?""", (req_id,)
        ).fetchone()
        if not row or row['owner_id'] != session['user_id']:
            return jsonify({'error': 'Not authorized'}), 403

        conn.execute(
            "UPDATE barter_requests SET status=?, updated_at=? WHERE request_id=?",
            (status, datetime.now(), req_id)
        )
        if status == 'Accepted':
            conn.execute("UPDATE books SET is_available=0 WHERE book_id=?", (row['book_offered_id'],))
            conn.execute("UPDATE books SET is_available=0 WHERE book_id=?", (row['book_requested_id'],))
    return jsonify({'message': f'Request {status}'})

# ─────────────────────────────────────────────
#  REVIEWS
# ─────────────────────────────────────────────
@app.route('/api/reviews', methods=['POST'])
@login_required
def post_review():
    data = request.json
    with get_db() as conn:
        conn.execute(
            "INSERT INTO reviews (reviewer_id, reviewed_id, request_id, rating, comment) VALUES (?,?,?,?,?)",
            (session['user_id'], data['reviewed_id'], data['request_id'],
             data['rating'], data.get('comment',''))
        )
        # Update avg rating
        avg = conn.execute(
            "SELECT AVG(rating) AS avg FROM reviews WHERE reviewed_id=?",
            (data['reviewed_id'],)
        ).fetchone()['avg']
        conn.execute("UPDATE users SET rating=? WHERE user_id=?", (round(avg,1), data['reviewed_id']))
    return jsonify({'message': 'Review posted!'}), 201

@app.route('/api/reviews/<int:user_id>', methods=['GET'])
def get_reviews(user_id):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT r.*, u.username AS reviewer_name
               FROM reviews r JOIN users u ON r.reviewer_id = u.user_id
               WHERE r.reviewed_id=? ORDER BY r.created_at DESC""",
            (user_id,)
        ).fetchall()
    return jsonify([dict(r) for r in rows])

# ─────────────────────────────────────────────
#  WISHLIST
# ─────────────────────────────────────────────
@app.route('/api/wishlist', methods=['GET'])
@login_required
def get_wishlist():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM wishlist WHERE user_id=? ORDER BY added_at DESC",
            (session['user_id'],)
        ).fetchall()
    return jsonify([dict(r) for r in rows])

@app.route('/api/wishlist', methods=['POST'])
@login_required
def add_wishlist():
    data = request.json
    if not data.get('book_title'):
        return jsonify({'error': 'Book title required'}), 400
    with get_db() as conn:
        conn.execute(
            "INSERT INTO wishlist (user_id, book_title, author, genre) VALUES (?,?,?,?)",
            (session['user_id'], data['book_title'], data.get('author',''), data.get('genre',''))
        )
    return jsonify({'message': 'Added to wishlist!'}), 201

@app.route('/api/wishlist/<int:wish_id>', methods=['DELETE'])
@login_required
def del_wishlist(wish_id):
    with get_db() as conn:
        conn.execute("DELETE FROM wishlist WHERE wish_id=? AND user_id=?",
                     (wish_id, session['user_id']))
    return jsonify({'message': 'Removed'})

# ─────────────────────────────────────────────
#  STATS  (for dashboard)
# ─────────────────────────────────────────────
@app.route('/api/stats', methods=['GET'])
def stats():
    with get_db() as conn:
        total_books    = conn.execute("SELECT COUNT(*) FROM books WHERE is_available=1").fetchone()[0]
        total_users    = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        total_barters  = conn.execute("SELECT COUNT(*) FROM barter_requests WHERE status='Completed'").fetchone()[0]
        genres         = conn.execute(
            "SELECT genre, COUNT(*) AS cnt FROM books GROUP BY genre ORDER BY cnt DESC"
        ).fetchall()
    return jsonify({
        'total_books':   total_books,
        'total_users':   total_users,
        'total_barters': total_barters,
        'genres':        [dict(g) for g in genres]
    })

# ─────────────────────────────────────────────
#  MAIN
# ─────────────────────────────────────────────
if __name__ == '__main__':
    init_db()
    print("🚀  Book Barter running at http://127.0.0.1:5000")
    app.run(debug=True, port=5000)

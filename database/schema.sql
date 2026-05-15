-- ============================================================
--   PEER-TO-PEER BOOK EXCHANGE BARTER SYSTEM
--   Database Schema & Sample Queries
--   DBMS Mini Project
-- ============================================================

-- 1. USERS TABLE
CREATE TABLE IF NOT EXISTS users (
    user_id     INTEGER PRIMARY KEY AUTOINCREMENT,
    username    TEXT NOT NULL UNIQUE,
    email       TEXT NOT NULL UNIQUE,
    password    TEXT NOT NULL,
    full_name   TEXT NOT NULL,
    phone       TEXT,
    location    TEXT,
    bio         TEXT,
    rating      REAL DEFAULT 0.0,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. BOOKS TABLE
CREATE TABLE IF NOT EXISTS books (
    book_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id     INTEGER NOT NULL,
    title        TEXT NOT NULL,
    author       TEXT NOT NULL,
    genre        TEXT,
    condition    TEXT CHECK(condition IN ('New','Good','Fair','Poor')) DEFAULT 'Good',
    description  TEXT,
    is_available INTEGER DEFAULT 1,   -- 1 = available, 0 = in exchange
    listed_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- 3. BARTER REQUESTS TABLE
CREATE TABLE IF NOT EXISTS barter_requests (
    request_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    requester_id      INTEGER NOT NULL,
    book_offered_id   INTEGER NOT NULL,   -- book requester offers
    book_requested_id INTEGER NOT NULL,   -- book requester wants
    status            TEXT CHECK(status IN ('Pending','Accepted','Rejected','Completed'))
                      DEFAULT 'Pending',
    message           TEXT,
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (requester_id)      REFERENCES users(user_id)  ON DELETE CASCADE,
    FOREIGN KEY (book_offered_id)   REFERENCES books(book_id)  ON DELETE CASCADE,
    FOREIGN KEY (book_requested_id) REFERENCES books(book_id)  ON DELETE CASCADE
);

-- 4. REVIEWS TABLE
CREATE TABLE IF NOT EXISTS reviews (
    review_id    INTEGER PRIMARY KEY AUTOINCREMENT,
    reviewer_id  INTEGER NOT NULL,
    reviewed_id  INTEGER NOT NULL,
    request_id   INTEGER NOT NULL,
    rating       INTEGER CHECK(rating BETWEEN 1 AND 5),
    comment      TEXT,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (reviewer_id) REFERENCES users(user_id)           ON DELETE CASCADE,
    FOREIGN KEY (reviewed_id) REFERENCES users(user_id)           ON DELETE CASCADE,
    FOREIGN KEY (request_id)  REFERENCES barter_requests(request_id) ON DELETE CASCADE
);

-- 5. WISHLIST TABLE
CREATE TABLE IF NOT EXISTS wishlist (
    wish_id     INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    book_title  TEXT NOT NULL,
    author      TEXT,
    genre       TEXT,
    added_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- ============================================================
--   INDEXES for performance
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_books_owner      ON books(owner_id);
CREATE INDEX IF NOT EXISTS idx_books_available  ON books(is_available);
CREATE INDEX IF NOT EXISTS idx_barter_requester ON barter_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_barter_status    ON barter_requests(status);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewed ON reviews(reviewed_id);

-- ============================================================
--   SAMPLE DATA
-- ============================================================
INSERT OR IGNORE INTO users (username, email, password, full_name, phone, location) VALUES
('alice',   'alice@mail.com',  'hashed_pw1', 'Alice Sharma',  '9876543210', 'Mumbai'),
('bob',     'bob@mail.com',    'hashed_pw2', 'Bob Verma',     '9123456780', 'Delhi'),
('charlie', 'charlie@mail.com','hashed_pw3', 'Charlie Rao',   '9988776655', 'Bangalore');

INSERT OR IGNORE INTO books (owner_id, title, author, genre, condition, description) VALUES
(1, 'The Alchemist',        'Paulo Coelho',       'Fiction',  'Good', 'Classic novel, minor wear'),
(1, 'Clean Code',           'Robert C. Martin',   'Tech',     'Good', 'Programming best practices'),
(2, 'Atomic Habits',        'James Clear',        'Self-Help','New',  'Brand new, gift copy'),
(2, 'Harry Potter Book 1',  'J.K. Rowling',       'Fantasy',  'Fair', 'Well read, all pages intact'),
(3, 'Deep Work',            'Cal Newport',        'Self-Help','Good', 'Very insightful book'),
(3, 'Data Structures',      'Narasimha Karumanchi','Tech',    'Poor', 'Highlighted, still useful');

INSERT OR IGNORE INTO barter_requests (requester_id, book_offered_id, book_requested_id, status, message) VALUES
(1, 2, 3, 'Pending',   'Hi Bob! Would love to swap my Clean Code for your Atomic Habits.'),
(2, 4, 5, 'Accepted',  'Interested in Deep Work. Offering Harry Potter.'),
(3, 5, 1, 'Completed', 'Great exchange! Thank you Alice.');

INSERT OR IGNORE INTO reviews (reviewer_id, reviewed_id, request_id, rating, comment) VALUES
(3, 1, 3, 5, 'Alice was very cooperative and book condition was as described!'),
(1, 3, 3, 4, 'Good exchange, Charlie responded quickly.');

INSERT OR IGNORE INTO wishlist (user_id, book_title, author, genre) VALUES
(1, '1984',                  'George Orwell',    'Dystopia'),
(2, 'The Great Gatsby',      'F. Scott Fitzgerald','Classic'),
(3, 'Introduction to Algorithms','CLRS',         'Tech');

-- ============================================================
--   IMPORTANT QUERIES (for DBMS viva / report)
-- ============================================================

-- Q1: View all available books with owner info
-- SELECT b.book_id, b.title, b.author, b.genre, b.condition,
--        u.username, u.location
-- FROM books b JOIN users u ON b.owner_id = u.user_id
-- WHERE b.is_available = 1;

-- Q2: All pending barter requests for a user (as book owner)
-- SELECT br.request_id, u.username AS requester,
--        bo.title AS offered_book, br.title AS wanted_book,
--        br.status, br.created_at
-- FROM barter_requests br
-- JOIN users u ON br.requester_id = u.user_id
-- JOIN books bo ON br.book_offered_id = bo.book_id
-- JOIN books bw ON br.book_requested_id = bw.book_id
-- WHERE bw.owner_id = :user_id AND br.status = 'Pending';

-- Q3: Average rating of a user
-- SELECT u.username, AVG(r.rating) AS avg_rating, COUNT(*) AS total_reviews
-- FROM reviews r JOIN users u ON r.reviewed_id = u.user_id
-- WHERE r.reviewed_id = :user_id
-- GROUP BY u.user_id;

-- Q4: Books by genre count
-- SELECT genre, COUNT(*) AS total FROM books GROUP BY genre ORDER BY total DESC;

-- Q5: Most active users (most books listed)
-- SELECT u.username, COUNT(b.book_id) AS books_listed
-- FROM users u LEFT JOIN books b ON u.user_id = b.owner_id
-- GROUP BY u.user_id ORDER BY books_listed DESC LIMIT 5;

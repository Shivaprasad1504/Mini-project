/* ═══════════════════════════════════════════════
   BOOKBARTER — Frontend JS
   All API calls go to Flask backend on port 5000
═══════════════════════════════════════════════ */

const API = 'http://127.0.0.1:5000/api';
let currentUser   = null;
let allBooks      = [];
let selectedBookId = null;

/* ─── INIT ─── */
window.addEventListener('DOMContentLoaded', () => {
  loadStats();
  checkSession();
});

/* ─── SESSION ─── */
async function checkSession() {
  try {
    const res  = await fetch(`${API}/me`, { credentials: 'include' });
    if (res.ok) {
      currentUser = await res.json();
      onLogin(currentUser);
    }
  } catch (_) {}
}

function onLogin(user) {
  currentUser = user;
  document.getElementById('guestBtns').style.display  = 'none';
  document.getElementById('userBtns').style.display   = 'flex';
  document.getElementById('dashLink').style.display   = 'inline';
  document.getElementById('wishLink').style.display   = 'inline';
  document.getElementById('welcomeMsg').textContent   = `Hi, ${user.username} ⭐ ${user.rating||0}`;
  document.querySelectorAll('#addBookBtn').forEach(b => b.style.display = 'inline-block');
}

/* ─── AUTH ─── */
async function login() {
  const username = val('loginUser'), password = val('loginPass');
  const res  = await fetch(`${API}/login`, post({ username, password }));
  const data = await res.json();
  if (!res.ok) { document.getElementById('loginErr').textContent = data.error; return; }
  closeModal('loginModal');
  onLogin(data.user);
  toast('Welcome back, ' + data.user.username + '!');
  loadBooks();
}

async function register() {
  const body = {
    full_name: val('regName'), username: val('regUser'),
    email: val('regEmail'),   phone: val('regPhone'),
    location: val('regLocation'), password: val('regPass')
  };
  const res  = await fetch(`${API}/register`, post(body));
  const data = await res.json();
  if (!res.ok) { document.getElementById('regErr').textContent = data.error; return; }
  closeModal('registerModal');
  toast('Registered! Please login.');
  showModal('loginModal');
}

async function logout() {
  await fetch(`${API}/logout`, { method: 'POST', credentials: 'include' });
  currentUser = null;
  document.getElementById('guestBtns').style.display = 'flex';
  document.getElementById('userBtns').style.display  = 'none';
  document.getElementById('dashLink').style.display  = 'none';
  document.getElementById('wishLink').style.display  = 'none';
  document.querySelectorAll('#addBookBtn').forEach(b => b.style.display = 'none');
  showSection('browse');
  toast('Logged out.');
}

/* ─── STATS ─── */
async function loadStats() {
  const res  = await fetch(`${API}/stats`);
  const data = await res.json();
  document.getElementById('sBooks').textContent   = data.total_books;
  document.getElementById('sUsers').textContent   = data.total_users;
  document.getElementById('sBarters').textContent = data.total_barters;
}

/* ─── BOOKS ─── */
async function loadBooks() {
  const res  = await fetch(`${API}/books`);
  allBooks   = await res.json();
  renderBooks(allBooks);
}

function filterBooks() {
  const q  = val('searchInput').toLowerCase();
  const g  = val('genreFilter');
  const filtered = allBooks.filter(b =>
    (!q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)) &&
    (!g || b.genre === g)
  );
  renderBooks(filtered);
}

function renderBooks(books) {
  const grid = document.getElementById('bookGrid');
  if (!books.length) { grid.innerHTML = '<p class="loading-msg">No books found.</p>'; return; }
  grid.innerHTML = books.map(b => `
    <div class="book-card">
      <div class="book-spine"></div>
      <div class="book-title">${esc(b.title)}</div>
      <div class="book-author">by ${esc(b.author)}</div>
      <div class="book-meta">
        ${b.genre    ? `<span class="tag">${esc(b.genre)}</span>` : ''}
        <span class="tag cond-${b.condition}">${b.condition}</span>
      </div>
      ${b.description ? `<small style="color:var(--ink2);font-size:.82rem">${esc(b.description)}</small>` : ''}
      <div class="book-owner">📍 ${esc(b.location||'Unknown')} · ${esc(b.username)} ⭐${b.owner_rating||0}</div>
      ${currentUser && currentUser.user_id !== b.owner_id
        ? `<button class="btn-primary" onclick="openBarter(${b.book_id},'${esc(b.title)}')">Request Swap</button>`
        : currentUser && currentUser.user_id === b.owner_id
          ? `<span class="tag" style="text-align:center">Your Book</span>`
          : `<button class="btn-primary" onclick="showModal('loginModal')">Login to Swap</button>`
      }
    </div>`).join('');
}

async function addBook() {
  const body = {
    title: val('bTitle'), author: val('bAuthor'),
    genre: val('bGenre'), condition: val('bCondition'),
    description: val('bDesc')
  };
  const res  = await fetch(`${API}/books`, post(body));
  const data = await res.json();
  if (!res.ok) { document.getElementById('bookErr').textContent = data.error; return; }
  closeModal('addBookModal');
  toast('Book listed!');
  loadBooks();
  loadMyBooks();
}

async function loadMyBooks() {
  const res   = await fetch(`${API}/books/mine`, { credentials: 'include' });
  const books = await res.json();
  const grid  = document.getElementById('myBookGrid');
  grid.innerHTML = books.length ? books.map(b => `
    <div class="book-card">
      <div class="book-spine"></div>
      <div class="book-title">${esc(b.title)}</div>
      <div class="book-author">by ${esc(b.author)}</div>
      <div class="book-meta">
        ${b.genre ? `<span class="tag">${esc(b.genre)}</span>` : ''}
        <span class="tag cond-${b.condition}">${b.condition}</span>
        ${b.is_available ? '<span class="tag" style="background:#d5f5e3;color:#1e8449">Available</span>'
                         : '<span class="tag" style="background:#fdedec;color:#922b21">In Exchange</span>'}
      </div>
      <button class="btn-reject" style="margin-top:.5rem" onclick="deleteBook(${b.book_id})">Remove</button>
    </div>`).join('')
    : '<p class="empty-msg">You haven\'t listed any books yet.</p>';
}

async function deleteBook(id) {
  if (!confirm('Remove this book?')) return;
  await fetch(`${API}/books/${id}`, { method: 'DELETE', credentials: 'include' });
  toast('Book removed.');
  loadMyBooks();
}

/* ─── BARTER ─── */
async function openBarter(bookId, bookTitle) {
  if (!currentUser) { showModal('loginModal'); return; }
  selectedBookId = bookId;
  document.getElementById('barterTarget').textContent = `Requesting: "${bookTitle}"`;
  document.getElementById('barterErr').textContent = '';

  // Load user's available books for offer dropdown
  const res   = await fetch(`${API}/books/mine`, { credentials: 'include' });
  const mine  = await res.json();
  const avail = mine.filter(b => b.is_available);
  const sel   = document.getElementById('offerSelect');
  sel.innerHTML = avail.length
    ? avail.map(b => `<option value="${b.book_id}">${esc(b.title)} (${b.condition})</option>`).join('')
    : '<option value="">No available books to offer</option>';
  showModal('barterModal');
}

async function sendBarter() {
  const offerId = val('offerSelect');
  if (!offerId) { document.getElementById('barterErr').textContent = 'No book to offer.'; return; }
  const body = {
    book_offered_id: parseInt(offerId),
    book_requested_id: selectedBookId,
    message: val('barterMsg')
  };
  const res  = await fetch(`${API}/barter`, post(body));
  const data = await res.json();
  if (!res.ok) { document.getElementById('barterErr').textContent = data.error; return; }
  closeModal('barterModal');
  toast('Barter request sent!');
}

async function loadIncoming() {
  const res  = await fetch(`${API}/barter/incoming`, { credentials: 'include' });
  const rows = await res.json();
  const el   = document.getElementById('incomingList');
  el.innerHTML = rows.length ? rows.map(r => `
    <div class="req-card">
      <h4>${esc(r.requester_name)} wants your <strong>${esc(r.wanted_title)}</strong>
        <span class="status-badge status-${r.status}">${r.status}</span>
      </h4>
      <p>Offering: <strong>${esc(r.offered_title)}</strong> (${r.offered_condition})</p>
      ${r.message ? `<p>💬 "${esc(r.message)}"</p>` : ''}
      <p style="font-size:.78rem;color:#999">${new Date(r.created_at).toLocaleDateString()}</p>
      ${r.status === 'Pending' ? `
        <div class="req-actions">
          <button class="btn-accept"   onclick="updateBarter(${r.request_id},'Accepted')">✔ Accept</button>
          <button class="btn-reject"   onclick="updateBarter(${r.request_id},'Rejected')">✘ Reject</button>
        </div>` : ''}
      ${r.status === 'Accepted' ? `
        <div class="req-actions">
          <button class="btn-complete" onclick="updateBarter(${r.request_id},'Completed')">Mark Completed</button>
        </div>` : ''}
    </div>`).join('')
    : '<p class="empty-msg">No incoming requests.</p>';
}

async function loadOutgoing() {
  const res  = await fetch(`${API}/barter/outgoing`, { credentials: 'include' });
  const rows = await res.json();
  const el   = document.getElementById('outgoingList');
  el.innerHTML = rows.length ? rows.map(r => `
    <div class="req-card">
      <h4>You want <strong>${esc(r.wanted_title)}</strong> from ${esc(r.owner_name)}
        <span class="status-badge status-${r.status}">${r.status}</span>
      </h4>
      <p>You offered: <strong>${esc(r.offered_title)}</strong></p>
      <p style="font-size:.78rem;color:#999">${new Date(r.created_at).toLocaleDateString()}</p>
    </div>`).join('')
    : '<p class="empty-msg">No outgoing requests.</p>';
}

async function updateBarter(id, status) {
  const res = await fetch(`${API}/barter/${id}/status`,
    { method: 'PUT', credentials: 'include', headers: {'Content-Type':'application/json'}, body: JSON.stringify({status}) });
  const data = await res.json();
  toast(data.message || data.error);
  loadIncoming();
  loadStats();
}

/* ─── WISHLIST ─── */
async function loadWishlist() {
  const res  = await fetch(`${API}/wishlist`, { credentials: 'include' });
  const rows = await res.json();
  const el   = document.getElementById('wishlistGrid');
  el.innerHTML = rows.length ? rows.map(w => `
    <div class="wish-card">
      <div>
        <h4>${esc(w.book_title)}</h4>
        <p>${w.author ? 'by '+esc(w.author) : ''} ${w.genre ? '· '+esc(w.genre) : ''}</p>
      </div>
      <button class="btn-del" onclick="delWish(${w.wish_id})" title="Remove">🗑</button>
    </div>`).join('')
    : '<p class="empty-msg">Your wishlist is empty.</p>';
}

async function addWish() {
  const body = { book_title: val('wTitle'), author: val('wAuthor'), genre: val('wGenre') };
  const res  = await fetch(`${API}/wishlist`, post(body));
  const data = await res.json();
  if (!res.ok) { toast(data.error); return; }
  closeModal('wishModal');
  toast('Added to wishlist!');
  loadWishlist();
}

async function delWish(id) {
  await fetch(`${API}/wishlist/${id}`, { method: 'DELETE', credentials: 'include' });
  toast('Removed from wishlist.');
  loadWishlist();
}

/* ─── NAVIGATION ─── */
function showSection(name) {
  ['hero','browse','dashboard','wishlist'].forEach(s => {
    const el = document.getElementById(s+'Section');
    if (el) el.style.display = 'none';
  });
  document.getElementById(name+'Section').style.display = 'block';
  if (name === 'browse')    loadBooks();
  if (name === 'dashboard') { loadMyBooks(); loadIncoming(); loadOutgoing(); }
  if (name === 'wishlist')  loadWishlist();
}

function switchTab(tab) {
  ['myBooks','incoming','outgoing'].forEach(t => {
    document.getElementById(t).style.display = t === tab ? 'block' : 'none';
  });
  document.querySelectorAll('.tab').forEach((btn,i) => {
    btn.classList.toggle('active', ['myBooks','incoming','outgoing'][i] === tab);
  });
}

function showAddBookModal() {
  if (!currentUser) { showModal('loginModal'); return; }
  showModal('addBookModal');
}

/* ─── MODAL HELPERS ─── */
function showModal(id)  { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
function switchModal(a, b) { closeModal(a); showModal(b); }

/* Close modal on backdrop click */
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal')) e.target.classList.remove('open');
});

/* ─── TOAST ─── */
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3000);
}

/* ─── UTILS ─── */
function val(id) { return (document.getElementById(id)?.value || '').trim(); }
function esc(s)  { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function post(body) {
  return { method:'POST', credentials:'include',
           headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) };
}

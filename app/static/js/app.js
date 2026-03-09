/* ==========================================================
   POS SYSTEM — Shared API Client & Utilities
   app/static/js/app.js
   ========================================================== */

const API_BASE = '/api';
const TOKEN_KEY = 'pos_access';
const REFRESH_KEY = 'pos_refresh';
const USER_KEY = 'pos_user';

/* ── Storage helpers ──────────────────────────────────────── */
const Storage = {
  getToken:   ()       => localStorage.getItem(TOKEN_KEY),
  setToken:   (t)      => localStorage.setItem(TOKEN_KEY, t),
  getRefresh: ()       => localStorage.getItem(REFRESH_KEY),
  setRefresh: (t)      => localStorage.setItem(REFRESH_KEY, t),
  getUser:    ()       => { try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; } },
  setUser:    (u)      => localStorage.setItem(USER_KEY, JSON.stringify(u)),
  clear:      ()       => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(REFRESH_KEY); localStorage.removeItem(USER_KEY); },
};

/* ── API Fetch wrapper ────────────────────────────────────── */
async function apiFetch(path, options = {}) {
  const url = API_BASE + path;
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = Storage.getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let response = await fetch(url, { ...options, headers });

  // Try token refresh once
  if (response.status === 401) {
    const refreshToken = Storage.getRefresh();
    if (refreshToken) {
      try {
        const r = await fetch(`${API_BASE}/auth/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh: refreshToken }),
        });
        if (r.ok) {
          const data = await r.json();
          if (data.data?.access) {
            Storage.setToken(data.data.access);
            headers['Authorization'] = `Bearer ${data.data.access}`;
            response = await fetch(url, { ...options, headers });
          }
        } else {
          logout();
          return null;
        }
      } catch {
        logout();
        return null;
      }
    } else {
      logout();
      return null;
    }
  }

  return response;
}

const api = {
  get:    (path, params = {}) => {
    const qs = Object.keys(params).length ? '?' + new URLSearchParams(params) : '';
    return apiFetch(path + qs, { method: 'GET' });
  },
  post:   (path, body)  => apiFetch(path, { method: 'POST',   body: JSON.stringify(body) }),
  put:    (path, body)  => apiFetch(path, { method: 'PUT',    body: JSON.stringify(body) }),
  delete: (path)        => apiFetch(path, { method: 'DELETE' }),
};

/* ── Auth helpers ─────────────────────────────────────────── */
async function login(username, password) {
  const r = await api.post('/auth/login/', { username, password });
  const data = await r.json();
  if (data.success) {
    Storage.setToken(data.data.access);
    Storage.setRefresh(data.data.refresh);
    Storage.setUser(data.data.user);
    return { ok: true, user: data.data.user };
  }
  return { ok: false, message: data.message || 'Login gagal' };
}

function logout() {
  const refresh = Storage.getRefresh();
  if (refresh) api.post('/auth/logout/', { refresh }).catch(() => {});
  Storage.clear();
  window.location.href = '/';
}

function requireAuth(role) {
  const user = Storage.getUser();
  if (!user) { window.location.href = '/'; return null; }
  if (role && user.role !== role) {
    window.location.href = user.role === 'owner' ? '/owner/' : '/kasir/';
    return null;
  }
  return user;
}

/* ── Toast Notifications ──────────────────────────────────── */
function initToast() {
  if (!document.getElementById('toastContainer')) {
    const el = document.createElement('div');
    el.id = 'toastContainer';
    el.className = 'toast-container';
    document.body.appendChild(el);
  }
}

function showToast(message, type = 'info', duration = 3000) {
  initToast();
  const icons = {
    success: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`,
    error:   `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
    warning: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ca8a04" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    info:    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type]}</span><span>${message}</span>`;
  document.getElementById('toastContainer').appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastOut .28s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

/* ── Modal helpers ────────────────────────────────────────── */
function openModal(id) {
  const el = document.getElementById(id);
  if (el) { el.classList.add('show'); el.querySelector('.modal')?.focus(); }
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('show');
}

/* ── Formatters ───────────────────────────────────────────── */
const fmt = {
  currency: (n) => 'Rp ' + Number(n).toLocaleString('id-ID'),
  number:   (n) => Number(n).toLocaleString('id-ID'),
  date:     (d) => new Date(d).toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' }),
  datetime: (d) => new Date(d).toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }),
  time:     ()  => new Date().toLocaleTimeString('id-ID'),
};

/* ── Confirm dialog ───────────────────────────────────────── */
function confirmDelete(name, onConfirm) {
  if (window.confirm(`Hapus "${name}"? Tindakan ini tidak dapat dibatalkan.`)) {
    onConfirm();
  }
}

/* ── Date helpers ─────────────────────────────────────────── */
function today() { return new Date().toISOString().split('T')[0]; }
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().split('T')[0];
}

/* ── Login Page init ──────────────────────────────────────── */
if (document.getElementById('loginForm')) {
  // If already logged in, redirect
  const existingUser = Storage.getUser();
  const existingToken = Storage.getToken();
  if (existingUser && existingToken) {
    window.location.href = existingUser.role === 'owner' ? '/owner/' : '/kasir/';
  }

  const toggleBtn = document.getElementById('togglePassword');
  const pwInput = document.getElementById('password');
  if (toggleBtn && pwInput) {
    toggleBtn.addEventListener('click', () => {
      pwInput.type = pwInput.type === 'password' ? 'text' : 'password';
    });
  }

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const errorEl = document.getElementById('loginError');
    const btn = document.getElementById('btnLogin');

    if (!username || !password) {
      errorEl.textContent = 'Username dan password harus diisi.';
      errorEl.style.display = 'block';
      return;
    }

    btn.disabled = true;
    btn.querySelector('.btn-text').textContent = 'Masuk...';
    errorEl.style.display = 'none';

    const result = await login(username, password);
    if (result.ok) {
      showToast('Login berhasil! Mengarahkan...', 'success');
      setTimeout(() => {
        window.location.href = result.user.role === 'owner' ? '/owner/' : '/kasir/';
      }, 600);
    } else {
      errorEl.textContent = result.message;
      errorEl.style.display = 'block';
      btn.disabled = false;
      btn.querySelector('.btn-text').textContent = 'Masuk';
    }
  });
}

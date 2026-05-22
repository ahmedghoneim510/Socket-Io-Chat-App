// ── State ────────────────────────────────────────────────────
const state = {
  token: null,
  me: null,             // { userId, name }
  currentChat: 'general',
  onlineUsers: [],
  messages: { general: [] },
  unread: {},
};

// ── Socket ───────────────────────────────────────────────────
const socket = io({ autoConnect: false });

socket.on('authenticated', (user) => {
  state.me = user;
  enterChat();
});

socket.on('auth_error', (msg) => {
  localStorage.removeItem('nodechat_token');
  state.token = null;
  showAuthError(msg);
});

socket.on('users_update', (users) => {
  state.onlineUsers = users;
  renderSidebar();
});

socket.on('general_history', (msgs) => {
  state.messages.general = msgs;
  if (state.currentChat === 'general') renderMessages();
});

socket.on('general_message', (msg) => {
  state.messages.general.push(msg);
  if (state.currentChat === 'general') {
    appendMessage(msg);
    scrollBottom();
  }
});

socket.on('private_message', (msg) => {
  const peer = msg.fromId === state.me.userId ? msg.toId : msg.fromId;
  if (!state.messages[peer]) state.messages[peer] = [];
  state.messages[peer].push(msg);

  if (state.currentChat === peer) {
    appendMessage(msg);
    scrollBottom();
  } else if (msg.fromId !== state.me.userId) {
    state.unread[peer] = (state.unread[peer] || 0) + 1;
    renderSidebar();
  }
});

// ── Auth helpers ─────────────────────────────────────────────
function switchTab(tab) {
  document.getElementById('login-form').style.display    = tab === 'login'    ? '' : 'none';
  document.getElementById('register-form').style.display = tab === 'register' ? '' : 'none';
  document.getElementById('tab-login').classList.toggle('active',    tab === 'login');
  document.getElementById('tab-register').classList.toggle('active', tab === 'register');
  hideAuthError();
}

function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  el.textContent = msg;
  el.style.display = 'block';
}
function hideAuthError() {
  document.getElementById('auth-error').style.display = 'none';
}

async function handleLogin(e) {
  e.preventDefault();
  hideAuthError();
  const email    = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  try {
    const res  = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) { showAuthError(data.message || 'Login failed'); return; }
    saveToken(data.token);
    connectSocket(data.token);
  } catch { showAuthError('Network error'); }
}

async function handleRegister(e) {
  e.preventDefault();
  hideAuthError();
  const name     = document.getElementById('reg-name').value;
  const email    = document.getElementById('reg-email').value;
  const password = document.getElementById('reg-password').value;
  try {
    const res  = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    if (!res.ok) { showAuthError(data.message || 'Registration failed'); return; }
    saveToken(data.token);
    connectSocket(data.token);
  } catch { showAuthError('Network error'); }
}

function saveToken(token) {
  state.token = token;
  localStorage.setItem('nodechat_token', token);
}

function connectSocket(token) {
  if (socket.connected) {
    socket.emit('authenticate', token);
  } else {
    socket.once('connect', () => socket.emit('authenticate', token));
    socket.connect();
  }
}

function logout() {
  localStorage.removeItem('nodechat_token');
  socket.disconnect();
  Object.assign(state, {
    token: null, me: null, currentChat: 'general',
    onlineUsers: [], messages: { general: [] }, unread: {},
  });
  document.getElementById('chat-screen').classList.remove('visible');
  document.getElementById('auth-screen').style.display = 'flex';
}

// ── Chat helpers ─────────────────────────────────────────────
function enterChat() {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('chat-screen').classList.add('visible');
  document.getElementById('footer-name').textContent   = state.me.name;
  document.getElementById('footer-avatar').textContent = state.me.name.charAt(0).toUpperCase();
}

function selectChat(key) {
  state.currentChat = key;
  state.unread[key] = 0;

  document.getElementById('nav-general').classList.toggle('active', key === 'general');
  document.querySelectorAll('.user-item').forEach(el =>
    el.classList.toggle('active', el.dataset.uid === key)
  );

  const prefix = document.getElementById('chat-prefix');
  const title  = document.getElementById('chat-title');
  const input  = document.getElementById('msg-input');

  if (key === 'general') {
    prefix.textContent = '#';
    title.textContent  = 'general';
    input.placeholder  = 'Message #general';
  } else {
    const user = state.onlineUsers.find(u => u.userId === key);
    const name = user ? user.name : 'User';
    prefix.textContent = '@';
    title.textContent  = name;
    input.placeholder  = `Message ${name}`;
  }

  renderMessages();
  renderSidebar();
}

function renderSidebar() {
  const myId   = state.me?.userId;
  const others  = state.onlineUsers.filter(u => u.userId !== myId);
  document.getElementById('online-label').textContent = `Online — ${others.length}`;

  const list = document.getElementById('users-list');
  list.innerHTML = '';
  others.forEach(u => {
    const unread  = state.unread[u.userId] || 0;
    const isActive = state.currentChat === u.userId;
    const el = document.createElement('div');
    el.className = 'user-item' + (isActive ? ' active' : '');
    el.dataset.uid = u.userId;
    el.innerHTML = `
      <span class="status-dot"></span>
      <span>${esc(u.name)}</span>
      <span class="unread-badge ${unread ? 'show' : ''}">${unread}</span>
    `;
    el.onclick = () => selectChat(u.userId);
    list.appendChild(el);
  });
}

function renderMessages() {
  const msgs = state.messages[state.currentChat] || [];
  const box  = document.getElementById('messages');
  box.innerHTML = '';

  if (!msgs.length) {
    box.innerHTML = `<div class="empty-state"><span class="icon">💬</span><span>No messages yet. Say hello!</span></div>`;
    return;
  }
  msgs.forEach(m => appendMessage(m, false));
  scrollBottom();
}

function appendMessage(msg, doScroll = true) {
  const box = document.getElementById('messages');
  const empty = box.querySelector('.empty-state');
  if (empty) empty.remove();

  const isSelf = msg.fromId === state.me?.userId;
  const time   = new Date(msg.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const el = document.createElement('div');
  el.className = 'msg-group';
  el.innerHTML = `
    <div class="msg-group-header">
      <span class="msg-author ${isSelf ? 'self' : ''}">${esc(msg.from)}</span>
      <span class="msg-time">${time}</span>
    </div>
    <div class="msg-text">${esc(msg.text)}</div>
  `;
  box.appendChild(el);
  if (doScroll) scrollBottom();
}

function scrollBottom() {
  const box = document.getElementById('messages');
  box.scrollTop = box.scrollHeight;
}

function sendMessage(e) {
  e.preventDefault();
  const input = document.getElementById('msg-input');
  const text  = input.value.trim();
  if (!text) return;
  input.value = '';

  if (state.currentChat === 'general') {
    socket.emit('general_message', text);
  } else {
    socket.emit('private_message', { toUserId: state.currentChat, text });
  }
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Boot ─────────────────────────────────────────────────────
(function init() {
  const token = localStorage.getItem('nodechat_token');
  if (token) {
    state.token = token;
      socket.once('connect', () => socket.emit('authenticate', token));
    socket.connect();
  }
})();

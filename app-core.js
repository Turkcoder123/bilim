// ============================================================
// BILIM Education Center — app.js
// İşlevsel sürüm: yerel hesaplar, oturum, kalıcı ilerleme (XP),
// giriş kapısı (gating), modal tabanlı kurs / otağ / oýun ekranları.
// ============================================================

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
/* <select> bahasy: brauzerde .value, beýleki gurşawda saýlanan/ilkinji option */
const selectVal = el => {
  if (!el) return '';
  if (typeof el.value === 'string' && el.value) return el.value;
  const opt = el.querySelector('option[selected]') || el.querySelector('option');
  return opt ? (opt.getAttribute('value') || opt.textContent || '') : '';
};
const raf = fn => (typeof window.requestAnimationFrame === 'function'
  ? window.requestAnimationFrame(fn)
  : setTimeout(fn, 0));

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------
   Depo: kullanıcılar, oturum, kişi başına veri
   ------------------------------------------------------------ */
const K_USERS = 'bilim-users';
const K_SESSION = 'bilim-session';
const K_DATA = 'bilim-data:';
const K_TOKEN = 'bilim-token';
const K_USER = 'bilim-user';

/* Merkezi sunucu köprüsü: sunucu varsa 'server', yoksa 'local' moda düşer. */
const apiState = { mode: 'local', token: localStorage.getItem(K_TOKEN) || '' };
const remote = {
  user: null, data: null,
  courses: [], events: [], rooms: [],
  ranking: null,
  summary: { students: 0, teachers: 0, total: 0 }
};
let pushTimer = null;
const canServer = () => typeof fetch === 'function' &&
  typeof location !== 'undefined' && /^https?:$/.test(location.protocol || '');

/* Iň soňky üstünlikli `/api/me` jogaby (tor çökende ulanyjy sessiýada galýar).
   Diňe `bilim-user` açar bilen saklanýar; çykyşda / 401-de pozulýar. */
function cachedUser() {
  try {
    const raw = localStorage.getItem(K_USER);
    const u = raw ? JSON.parse(raw) : null;
    return (u && u.email) ? u : null;
  } catch (e) { return null; }
}
function storeUser(u) {
  try {
    if (u && u.email) localStorage.setItem(K_USER, JSON.stringify(u));
    else localStorage.removeItem(K_USER);
  } catch (e) { /* saklanmady */ }
}

async function api(path, opts = {}) {
  const headers = { 'Accept': 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (apiState.token) headers['Authorization'] = 'Bearer ' + apiState.token;
  const ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
  const ms = Number(opts.timeout) > 0 ? Number(opts.timeout) : 20000;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) { /* yok */ } }, ms) : null;
  try {
    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl ? ctrl.signal : undefined
    });
    const raw = await res.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch (e) { data = null; }
    if (!res.ok) {
      const err = new Error((data && data.error) || ('HTTP ' + res.status));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data || {};
  } catch (e) {
    if (e && typeof e.status === 'number') throw e;
    /* Tor / wagt gutardy — HTTP jogaby ýok */
    const err = new Error('Serwere birikip bolmady');
    err.network = true;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function refreshRemote() { return api('/api/data').then(d => { remote.data = d; }).catch(() => {}); }

let pushBusy = false, pushAgain = false;

function schedulePush() {
  if (apiState.mode !== 'server' || !remote.user) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(pushNow, 400);
}

function pushNow() {
  pushTimer = null;
  if (apiState.mode !== 'server' || !remote.user) return;
  if (pushBusy) { pushAgain = true; return; }     // öňki sorag gutarýança garaşýarys
  pushBusy = true;
  const body = getData();
  const rev = remote.data ? remote.data.rev : undefined;
  api('/api/data', { method: 'PUT', body: Object.assign({}, body, { rev }) })
    .then(res => {
      if (!remote.data || !res) return;
      if (typeof res.rev === 'number') remote.data.rev = res.rev;
      if (typeof res.xp === 'number' && res.xp !== remote.data.xp) {
        remote.data.xp = res.xp;          // XP — diňe serwerden
        if (typeof renderHome === 'function') renderHome();
        if (typeof renderAccount === 'function') renderAccount();
      }
    })
    .catch(err => {
      if (err && err.status === 409 && err.data && err.data.data) {
        /* Başga enjamda täzelendi — server nusgasy kabul edilýär (maglumat ýitmez) */
        remote.data = err.data.data;
        toast('Başga enjamda täzelendi — maglumat täzelendi');
        if (typeof renderAll === 'function') renderAll();
      }
    })
    .then(() => {
      pushBusy = false;
      if (pushAgain) { pushAgain = false; pushNow(); }
    });
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch (e) { return false; }
}
/* Basit yerel özet (ash). Demo içindir; gerçek güvenlik için sunucu gerekir. */
function hashPass(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

const getUsers = () => readJSON(K_USERS, {});
const sessionEmail = () => localStorage.getItem(K_SESSION) || '';
function isLoggedIn() {
  if (apiState.mode === 'server') return !!remote.user;
  const email = sessionEmail();
  return !!(email && getUsers()[email]);
}
function currentUser() {
  if (apiState.mode === 'server') {
    return remote.user
      ? { id: remote.user.id, email: remote.user.email, name: remote.user.name, role: remote.user.role || 'student', code: remote.user.code || '', perms: remote.user.perms || null }
      : null;
  }
  const email = sessionEmail();
  const u = getUsers()[email];
  return u ? { email, name: u.name, role: u.role || 'student', code: u.code || '' } : null;
}
/* Ýerli demo ID-si: okuwçy 2026xxxxxx · personel xxxxxx */
function localUserId(users, role) {
  const taken = new Set(Object.values(users).map(u => String(u.code || '')));
  for (let i = 0; i < 200; i++) {
    const n = String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
    const code = role === 'student' ? ('2026' + n) : n;
    if (!taken.has(code)) return code;
  }
  return '';
}
function accountCounts() {
  if (apiState.mode === 'server') {
    const sm = remote.summary || {};
    return { students: sm.students || 0, teachers: sm.teachers || 0, admins: sm.admins || 0, owners: sm.owners || 0, total: sm.total || 0 };
  }
  const list = Object.values(getUsers());
  return {
    students: list.filter(u => (u.role || 'student') === 'student').length,
    teachers: list.filter(u => u.role === 'teacher').length,
    admins: list.filter(u => u.role === 'admin').length,
    owners: list.filter(u => u.role === 'owner').length,
    total: list.length
  };
}
const roleName = role => (role === 'owner' ? 'Baş ýönetim' : role === 'teacher' ? 'Mugallym' : role === 'admin' ? 'Ýönetim' : 'Okuwçy');
/* Mugallym, Ýönetim we Baş ýönetim: panel, ýoklama we synag kody */
const isStaff = () => {
  const u = currentUser();
  return !!u && (u.role === 'teacher' || u.role === 'admin' || u.role === 'owner');
};
const isStudent = () => { const u = currentUser(); return !!u && u.role === 'student'; };
const STUDENT_ONLY_VIEWS = ['courses', 'course', 'exams', 'exam', 'games', 'videos'];

function syncRoleNavigation() {
  const staff = isStaff();
  navItems.forEach(a => {
    if (STUDENT_ONLY_VIEWS.includes(a.dataset.view)) a.hidden = staff;
    if (a.dataset.view === 'teacher') a.hidden = !staff;
  });
  const gamesView = $('#view-games');
  if (gamesView) gamesView.hidden = staff;
  document.querySelectorAll('[data-student-only]').forEach(el => { el.hidden = staff; });
  document.querySelectorAll('[data-staff-only]').forEach(el => { el.hidden = !staff; });
}
const isManager = () => {
  const u = currentUser();
  return !!u && (u.role === 'admin' || u.role === 'owner');
};

/* ------------------------------------------------------------
   Izinler: serverden `user.perms` gelýär; local režimde rol
   deslapkysy ulanylýar (serverdäki ROLE_PERMS bilen deň).
   ------------------------------------------------------------ */
const PERM_CATALOG_FALLBACK = [
  { id: 'content.course', label: 'Kurslar', group: 'Mazmun' },
  { id: 'content.lesson', label: 'Wideo sapaklar', group: 'Mazmun' },
  { id: 'content.exam', label: 'Synaglar', group: 'Mazmun' },
  { id: 'content.book', label: 'Kitaplar', group: 'Mazmun' },
  { id: 'content.event', label: 'Çäreler', group: 'Mazmun' },
  { id: 'content.game', label: 'Kiçi oýunlar', group: 'Mazmun' },
  { id: 'content.room', label: 'Çat otaglar', group: 'Mazmun' },
  { id: 'content.share', label: 'Mazmuny paýlaşmak (ortak erişim)', group: 'Mazmun' },
  { id: 'attendance.manage', label: 'Ýoklamany elle bellemek', group: 'Ýoklama' },
  { id: 'attendance.session', label: 'Canly ýoklama sessiýasy (QR/kod)', group: 'Ýoklama' },
  { id: 'exam.codes', label: 'Synag kodlaryny görmek', group: 'Synag' },
  { id: 'codes.manage', label: 'Access code döretmek', group: 'Dolandyryş' },
  { id: 'codes.admin', label: 'Admin kody döretmek (diňe Baş ýönetim)', group: 'Dolandyryş' },
  { id: 'users.view', label: 'Ulanyjylary görmek', group: 'Dolandyryş' },
  { id: 'users.role', label: 'Rol bellemek', group: 'Dolandyryş' },
  { id: 'users.perms', label: 'Izin bellemek', group: 'Dolandyryş' },
  { id: 'enrollments.manage', label: 'Kurs ýazylmalaryny dolandyrmak', group: 'Dolandyryş' },
  { id: 'logs.view', label: 'Hereket loglaryny görmek', group: 'Loglar' },
  { id: 'logs.all', label: 'Ähli ulanyjylaryň loglaryny görmek', group: 'Loglar' }
];
const ALL_PERM_IDS = PERM_CATALOG_FALLBACK.map(p => p.id);
const ROLE_PERMS_CLIENT = {
  owner: ALL_PERM_IDS.slice(),
  admin: ALL_PERM_IDS.filter(p => p !== 'codes.admin'),
  teacher: ['content.course', 'content.lesson', 'content.exam', 'content.book', 'content.event',
    'content.game', 'content.share', 'attendance.manage', 'attendance.session', 'exam.codes'],
  student: []
};
let permCatalog = PERM_CATALOG_FALLBACK.slice();
const rolePermsClient = role => ROLE_PERMS_CLIENT[role] || [];
function myPerms() {
  const u = currentUser() || {};
  if (Array.isArray(u.perms)) return u.perms;
  return rolePermsClient(u.role || 'student');
}
const can = p => myPerms().includes(p);
const canAny = (...ps) => { const mine = myPerms(); return ps.some(p => mine.includes(p)); };
function permLabel(id) {
  const p = permCatalog.find(x => x.id === id);
  return p ? p.label : id;
}

const defaultData = () => ({
  xp: 0,
  courses: {},        // ders kimliği -> tamamlanan modül indeksleri
  enroll: {},         // ders kimliği -> { teacher, cls, time, room, at }
  collection: [],     // kolleksiýa goşlan kitaplar
  quiz: { best: 0, last: 0, plays: 0 },
  exams: {},          // synag id -> { best, last, plays, at }
  video: {},          // sapak id -> { pos, done }
  videoCurrent: '',
  rooms: [],          // katılınan otağ adları
  chats: {},          // otağ -> [{ who, text, ts }]
  events: [],         // katılınan çareler
  notifRead: [],      // okalan bildirişleriň id-leri
  ai: [],             // sohbet geçmişi
  memory: { best: null },
  math: { best: 0 },
  attendance: []      // ýoklama ýazgylary (ýerli mod; serverde aýratyn tablisa)
});

function getData() {
  if (apiState.mode === 'server') {
    if (!remote.data) remote.data = defaultData();
    return remote.data;
  }
  const email = sessionEmail();
  if (!email) return defaultData();
  return Object.assign(defaultData(), readJSON(K_DATA + email, null) || {});
}
function saveData(d) {
  if (apiState.mode === 'server') {
    remote.data = d;
    schedulePush();
    return true;
  }
  const email = sessionEmail();
  if (!email) return false;
  return writeJSON(K_DATA + email, d);
}

const XP = { enroll: 5, module: 15, quizPer: 10, collect: 10, video: 25, room: 5, event: 10, memory: 30, math: 5 };

/* ---------- Serwer taraply XP hadysalary ----------------------------------
   XP diňe serwerde hasaplanýar: hereket `/api/progress/start` bilen açylýar,
   `/api/progress/complete` bilen tassyk edilýär; ösüş dokumany (`/api/data`)
   XP bermeýär. Ýerli (server ýok) režimde köne usul — diňe demo. */
const xpSessions = { course: '', courseId: '', lesson: '', lessonId: '', memory: '', memoryChallenge: null, math: '', mathChallenge: null };

async function xpStart(kind, id) {
  if (kind === 'math') xpSessions.mathChallenge = null;
  if (kind === 'memory') xpSessions.memoryChallenge = null;
  if (apiState.mode !== 'server' || !apiState.token) return '';
  try {
    const res = await api('/api/progress/start', { method: 'POST', body: { kind, id: id || '' } });
    if (kind === 'math') xpSessions.mathChallenge = (res && Array.isArray(res.challenge)) ? res.challenge : null;
    if (kind === 'memory') xpSessions.memoryChallenge = (res && res.challenge && Array.isArray(res.challenge.cards))
      ? res.challenge : null;
    return (res && res.sid) ? res.sid : '';
  } catch (e) { return ''; }
}

async function xpComplete(body) {
  if (apiState.mode !== 'server' || !apiState.token) return null;
  try {
    const res = await api('/api/progress/complete', { method: 'POST', body });
    if (res && typeof res.xp === 'number') {
      const d = getData();
      d.xp = res.xp;
      if (typeof renderHome === 'function') renderHome();
      if (typeof renderAccount === 'function') renderAccount();
    }
    return res || {};
  } catch (err) { return (err && err.data) ? err.data : null; }
}

async function xpCourseSession(id) {
  if (xpSessions.courseId === id && xpSessions.course) return xpSessions.course;
  const sid = await xpStart('course', id);
  if (sid) { xpSessions.course = sid; xpSessions.courseId = id; }
  return sid;
}

/* Kullanıcı verisini değiştirir, kaydeder ve ilgili ekranları tazeler. */
function mutate(fn, refresh = true) {
  if (!isLoggedIn()) { toast('Ilki bilen giriş ediň'); return null; }
  const data = getData();
  const out = fn(data);
  saveData(data);
  if (refresh) { renderHome(); renderMyCourses(); renderCourses(); renderBooks(); }
  return out;
}

/* ------------------------------------------------------------
   Yardımcılar
   ------------------------------------------------------------ */
const toastEl = $('#toast');
let toastTimer;
function toast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

/* ------------------------------------------------------------
   Yönlendirme (giriş kapısı ile)
   ------------------------------------------------------------ */
const VIEW_TITLES = {
  login: 'Giriş',
  welcome: 'Hoş geldiňiz',
  home: 'Baş sahypa',
  teacher: 'Dolandyryş paneli',
  courses: 'Kurslar',
  course: 'Kurs',
  library: 'Kitaphana',
  book: 'Kitap',
  exams: 'Synaglar',
  exam: 'Synag',
  attendance: 'Gatnaşyk',
  videos: 'Wideo sapaklar',
  ai: 'AI Kömekçi',
  chats: 'Çat otagları',
  room: 'Çat otagy',
  notifications: 'Bildirişler',
  map: 'Okuw merkeziniň kartasy',
  games: 'Kiçi oýunlar',
  events: 'Çäreler',
  event: 'Çäre',
  search: 'Gözleg'
};
/* Girişsiz diňe bu ekranlar açylýar: giriş edilmezden öň ulanyjy welcome-de galýar */
const PUBLIC_VIEWS = ['welcome', 'login'];
/* Mobil kabuk: aşakdaky sekme çubugy şu ekranlarda görünýär
   (çubuň içi: Baş sahypa · Çat · Kitaphana · Menýu; beýlekiler Menýu sheetinden) */
const TAB_VIEWS = ['home', 'courses', 'library', 'exams', 'attendance', 'chats', 'ai', 'events',
  'videos', 'map', 'games', 'notifications', 'teacher', 'search', 'login'];
let pendingView = '';

const views = $$('.view');
const navItems = $$('.nav-item');
const side = $('#side');
const menuBtn = $('#menu-btn');
const sweep = $('.view-sweep');

function closeSide() {
  if (side) side.classList.remove('open');
  if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
}

function runSweep() {
  if (!sweep || prefersReducedMotion()) return;
  sweep.classList.remove('run');
  void sweep.offsetWidth;
  sweep.classList.add('run');
}

function revealInView(name) {
  const view = $('#view-' + name);
  if (!view) return;
  const items = $$('[data-draw]', view);
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    items.forEach(el => el.classList.add('in'));
    return;
  }
  items.forEach(el => {
    el.classList.remove('in');
    setTimeout(() => el.classList.add('in'), 60);
  });
}

function showView(name, fromLocation) {
  /* Nädogry / boş ekran ady — hiç hili geçiş etme (öň welcome/home-a zyňýardy) */
  if (!VIEW_TITLES[name]) return;
  let redirected = false;
  if (!isLoggedIn() && !PUBLIC_VIEWS.includes(name)) {
    pendingView = name;
    toast('Ilki bilen giriş ediň');
    name = 'welcome';
    redirected = true;
  } else if (name === 'teacher' && !isStaff()) {
    toast('Bu bölüm mugallymlar we ýönetim üçin');
    name = 'home';
    redirected = true;
  } else if (isStaff() && STUDENT_ONLY_VIEWS.includes(name)) {
    toast('Bu bölüm diňe okuwçylar üçin');
    name = 'teacher';
    redirected = true;
  }
  /* Auth-only HTML files contain only their own view; cross-page navigation must load that file. */
  if (!$('#view-' + name)) {
    location.href = (PAGE_FILES[name] || 'index.html') + (location.search || '');
    return;
  }
  closeModal();
  if (name !== 'room') closeRoom();
  if (name !== 'videos' && playerOpen) closeLesson();
  views.forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  syncRoleNavigation();
  navItems.forEach(a => {
    const active = a.dataset.view === name;
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.documentElement.classList.toggle('is-auth', name === 'login' || name === 'welcome');
  document.documentElement.classList.toggle('is-room', name === 'room');
  document.documentElement.classList.toggle('is-tabview', TAB_VIEWS.includes(name));
  $$('.mobi-tab').forEach(a => {
    const active = a.dataset.view === name;
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const mobiTitleEl = $('#mobi-title');
  if (mobiTitleEl) mobiTitleEl.textContent = name === 'home' ? 'BILIM' : VIEW_TITLES[name];
  document.title = VIEW_TITLES[name] + ' — BILIM Education Center';
  const pageFile = PAGE_FILES[name] || 'index.html';
  const nextUrl = pageFile + (location.search || '');
  if (location.pathname.split('/').pop() !== pageFile) {
    if (fromLocation || redirected) history.replaceState(null, '', nextUrl);
    else history.pushState({ view: name }, '', nextUrl);
  }
  runSweep();
  revealInView(name);
  if (name === 'chats' && apiState.mode === 'server') {
    api('/api/rooms').then(res => { remote.rooms = res.rooms || []; renderRooms(); }).catch(() => {});
  }
  if (name === 'attendance') { syncAttendance(); if (typeof syncAttLive === 'function') syncAttLive(); }
  if (name === 'teacher') {
    if (typeof loadAdminData === 'function') loadAdminData();
    renderTeacher();
    if (typeof panelTab !== 'undefined' && panelTab === 'attendance' && typeof loadAttSessions === 'function') loadAttSessions();
  }
  closeSide();
  if (typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
}

/* Tüm [data-view] ve [data-goto] bağlantıları tek yerden */
document.addEventListener('click', e => {
  const viewEl = e.target.closest('[data-view]');
  if (viewEl) { e.preventDefault(); showView(viewEl.dataset.view); return; }
  const gotoEl = e.target.closest('[data-goto]');
  if (gotoEl) { e.preventDefault(); showView(gotoEl.dataset.goto); }
});

/* Mobil: app bar ☰ we aşakdaky «Menýu» sekmesi «Ähli bölümler» sheet-ini açýar */
if (menuBtn) {
  menuBtn.addEventListener('click', () => openMobileMenu());
}
const mobiMenuTab = $('#mobi-tab-menu');
if (mobiMenuTab) mobiMenuTab.addEventListener('click', () => openMobileMenu());

/* Çekmeje menýu: daşyna baslanda ýapylýar (✕ düwmesi ýok) */
document.addEventListener('click', e => {
  if (!side || !side.classList.contains('open')) return;
  if (side.contains(e.target)) return;
  if (menuBtn && menuBtn.contains(e.target)) return;
  closeSide();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (document.documentElement.classList.contains('is-room')) { showView('chats'); return; }
  closeSide();
  closeModal();
});

/* Dosya tabanlı yönlendirme: URL'de hash kullanılmaz. */
const PAGE_FILES = {
  login: 'login.html', welcome: 'welcome.html', home: 'home.html',
  teacher: 'teacher.html', courses: 'courses.html', course: 'course.html',
  library: 'library.html', book: 'book.html', exams: 'exams.html',
  exam: 'exam.html', attendance: 'attendance.html', videos: 'videos.html',
  ai: 'ai.html', chats: 'chats.html', room: 'room.html',
  notifications: 'notifications.html', map: 'map.html', games: 'games.html',
  events: 'events.html', event: 'event.html', search: 'search.html'
};
const FILE_VIEWS = Object.fromEntries(Object.entries(PAGE_FILES).map(([view, file]) => [file, view]));
let pendingAttCode = '';
function pageViewAndCode() {
  const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const view = FILE_VIEWS[file] || (file === 'index.html' ? 'home' : '');
  const code = new URLSearchParams(location.search).get('code') || '';
  return { view, code: String(code).toUpperCase() };
}
window.addEventListener('popstate', () => {
  const route = pageViewAndCode();
  if (route.view && VIEW_TITLES[route.view]) showView(route.view, true);
  if (route.code && route.view === 'attendance') {
    pendingAttCode = route.code;
    if (typeof renderAttLive === 'function') renderAttLive();
  }
  if (route.code && route.view === 'login' && !isLoggedIn() &&
      typeof applyScannedCode === 'function') applyScannedCode(route.code);
});

/* ------------------------------------------------------------
   Tema
   ------------------------------------------------------------ */
const root = document.documentElement;
const themeBtn = $('#theme-toggle');
const themeColorMeta = document.querySelector('meta[name="theme-color"]');

function applyTheme(theme) {
  const dark = theme === 'dark';
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  if (themeColorMeta) themeColorMeta.setAttribute('content', dark ? '#111111' : '#ffffff');
  $$('.theme-btn').forEach(b => b.setAttribute('aria-checked', String(dark)));
}
applyTheme(localStorage.getItem('bilim-theme') || 'light');
$$('.theme-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    localStorage.setItem('bilim-theme', next);
    toast(next === 'dark' ? 'Garaňky tema açyldy' : 'Ýagty tema açyldy');
  });
});

const bellBtn = $('#bell-btn');
if (bellBtn) bellBtn.addEventListener('click', () => showView('notifications'));

/* ------------------------------------------------------------
   Modal
   ------------------------------------------------------------ */
const modal = $('#modal');
const modalTitle = $('#modal-title');
const modalBody = $('#modal-body');
const modalClose = $('#modal-close');

function openModal(title, html) {
  if (!modal) return;
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modal.hidden = false;
}
function closeModal() {
  if (!modal || modal.hidden) return;
  if (typeof stopQrScan === 'function') stopQrScan();
  modal.hidden = true;
  modalBody.innerHTML = '';
  const menuTab = $('#mobi-tab-menu');
  if (menuTab) menuTab.classList.remove('active');
}
if (modalClose) modalClose.addEventListener('click', closeModal);
if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

/* ------------------------------------------------------------
   Mobil kabuk: «Ähli bölümler» sheet-i (aşakdan açylýar)
   ------------------------------------------------------------ */
const MOBI_ICONS = {
  home: '<path d="M3 9.8 12 3l9 6.8V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/>',
  courses: '<path d="M12 6c-2-1.6-4.5-2.2-8-2v14c3.5-.2 6 .4 8 2 2-1.6 4.5-2.2 8-2V4c-3.5-.2-6 .4-8 2z"/><path d="M12 6v14"/>',
  library: '<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="m15.5 5 3.5-1 3.7 15-3.5 1z"/>',
  exams: '<rect x="6" y="4.5" width="12" height="16.5" rx="2.5"/><path d="M9.5 3h5v3.5h-5zM9.5 11.5h5M9.5 15.5h3.5"/>',
  attendance: '<rect x="5" y="4.5" width="14" height="16.5" rx="2.5"/><path d="M9.5 3h5v3.5h-5z"/><path d="m9.2 13 2.1 2.1 4-4.4"/>',
  chats: '<path d="M4 5.5h16a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1H9.5L4.5 20V6.5a1 1 0 0 1 1-1z"/><path d="M8 9.5h8M8 12.5h5"/>',
  ai: '<rect x="5" y="8" width="14" height="11" rx="3.5"/><path d="M12 4.5V8M9 13h.01M15 13h.01M9.5 16.2h5M2.5 12.5V15M21.5 12.5V15"/>',
  events: '<rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  videos: '<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="m10.2 9 5 3-5 3z"/>',
  map: '<path d="M12 21c4.5-4 7-7.6 7-11a7 7 0 1 0-14 0c0 3.4 2.5 7 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  games: '<rect x="2.5" y="7.5" width="19" height="10" rx="5"/><path d="M7 10.5v4M5 12.5h4M15.5 11h.01M18 13.5h.01"/>',
  notifications: '<path d="M6 10a6 6 0 0 1 12 0c0 4 1.5 5.5 2 6.5H4c.5-1 2-2.5 2-6.5z"/><path d="M10 19.5a2 2 0 0 0 4 0"/>',
  teacher: '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M7 9h7M7 12h4M12 16v4M8 20h8"/>',
  login: '<path d="M12 12.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/><path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"/>'
};


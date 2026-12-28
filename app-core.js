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
const xpSessions = { course: '', courseId: '', lesson: '', lessonId: '', memory: '', math: '' };

async function xpStart(kind, id) {
  if (apiState.mode !== 'server' || !apiState.token) return '';
  try {
    const res = await api('/api/progress/start', { method: 'POST', body: { kind, id: id || '' } });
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

function showView(name, fromHash) {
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
  if (!fromHash || redirected) history.replaceState(null, '', '#' + name);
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

/* Dizaýn varyantlary: #home1 … #home9 -> index1.html … index9.html; #dizayn -> galereýa */
function designTarget(hash) {
  const h = String(hash || '').replace('#', '');
  if (/^home[1-9]$/.test(h)) return 'index' + h.slice(4) + '.html';
  if (h === 'dizayn') return 'dizayn.html';
  return '';
}
function goDesign(hash) {
  const target = designTarget(hash);
  if (!target) return false;
  if (typeof location.replace === 'function') location.replace(target);
  else location.href = target;
  return true;
}

/* '#panel' → Dolandyryş paneli (köne '#teacher' hem işleýär) */
const HASH_ALIAS = { panel: 'teacher', att: 'attendance' };
let pendingAttCode = '';
function hashViewAndCode() {
  const raw = String(location.hash || '').replace(/^#/, '');
  const parts = raw.split('?');
  const view = HASH_ALIAS[parts[0]] || parts[0];
  const query = parts[1] || '';
  const m = query.match(/(?:^|&)code=([^&]+)/i);
  return { view: view, code: m ? decodeURIComponent(m[1]).toUpperCase() : '' };
}
window.addEventListener('hashchange', () => {
  if (goDesign(location.hash)) return;
  const hv = hashViewAndCode();
  /* #att?code=XXXXXX — ýoklama QR/salgysy (synpda okalýar) */
  if (hv.view === 'attendance' && hv.code) {
    pendingAttCode = hv.code;
    showView('attendance');
    if (typeof renderAttLive === 'function') renderAttLive();
    return;
  }
  /* Access code salgysy (#login?code=…) — eýýäm giren ulanyjy giriş ekranyna zyňylmaýar */
  if (hv.code && hv.view === 'login' && isLoggedIn()) { showView('home'); return; }
  if (VIEW_TITLES[hv.view]) showView(hv.view, true);
  if (hv.code && !isLoggedIn()) { showView('login'); if (typeof applyScannedCode === 'function') applyScannedCode(hv.code); }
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

/* [view, label, diňe işgärler?] */
const MOBI_SHEET = [
  ['home', 'Baş sahypa'],
  ['courses', 'Kurslar'],
  ['library', 'Kitaphana'],
  ['exams', 'Synaglar'],
  ['attendance', 'Gatnaşyk'],
  ['chats', 'Çat otagları'],
  ['ai', 'AI kömekçi'],
  ['events', 'Çäreler'],
  ['videos', 'Wideo sapaklar'],
  ['map', 'Okuw merkeziniň kartasy'],
  ['games', 'Kiçi oýunlar'],
  ['notifications', 'Bildirişler'],
  ['teacher', 'Dolandyryş paneli', true],
  ['login', 'Hasabym']
];

function openMobileMenu() {
  const staff = isStaff();
  const activeView = (views.find(v => v.classList.contains('active')) || { id: 'view-home' }).id.replace('view-', '');
  const items = MOBI_SHEET.filter(it => (!it[2] || staff) && (!staff || !STUDENT_ONLY_VIEWS.includes(it[0])));
  const html = `
    <label class="search sheet-search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16.2 16.2 4.3 4.3"/></svg>
      <input id="sheet-search" type="search" autocomplete="off" placeholder="Gözleg: kurs, kitap, sapak…" aria-label="Gözleg">
    </label>
    <div class="sheet-grid">
      ${items.map(it => `<button class="sheet-item ${it[0] === activeView ? 'active' : ''}" type="button" data-view="${it[0]}">
        <svg viewBox="0 0 24 24" aria-hidden="true">${MOBI_ICONS[it[0]] || ''}</svg>
        <span>${esc(it[1])}</span>
      </button>`).join('')}
    </div>`;
  openModal('Ähli bölümler', html);
  const menuTabBtn = $('#mobi-tab-menu');
  if (menuTabBtn) menuTabBtn.classList.add('active');
  const input = $('#sheet-search');
  if (input) {
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const q = input.value.trim();
      closeModal();
      if (q) runSearch(q, true);
    });
  }
}

/* ------------------------------------------------------------
   Çizilmiş figürler
   ------------------------------------------------------------ */
const FIGS = {
  book: '<svg viewBox="0 0 120 60" fill="none"><path d="M60 16c-8-6-18-8-30-7v30c12-1 22 1 30 7 8-6 18-8 30-7V9c-12-1-22 1-30 7z"/><path d="M60 16v30"/></svg>',
  chat: '<svg viewBox="0 0 120 60" fill="none"><rect x="12" y="10" width="48" height="26" rx="9"/><path d="M26 36v9l9-9"/><rect x="62" y="20" width="44" height="24" rx="9"/><path d="M92 44v8l-8-8"/></svg>',
  bridge: '<svg viewBox="0 0 120 60" fill="none"><path d="M10 46h100"/><path d="M20 46V28M100 46V28"/><path d="M20 31c20-15 60-15 80 0"/><path d="M40 46V23M60 46V20M80 46V23"/></svg>',
  columns: '<svg viewBox="0 0 120 60" fill="none"><path d="M18 50h84"/><path d="M26 50V24l34-13 34 13v26"/><path d="M40 50V29M53 50V29M66 50V29M80 50V29"/></svg>',
  dome: '<svg viewBox="0 0 120 60" fill="none"><path d="M16 50h88"/><path d="M28 50V32a32 18 0 0 1 64 0v18"/><path d="M48 50V38a12 9 9 0 0 1 24 0v12"/><path d="M60 14v-4"/></svg>',
  calc: '<svg viewBox="0 0 120 60" fill="none"><rect x="40" y="6" width="40" height="48" rx="9"/><rect x="49" y="14" width="22" height="10" rx="3"/><path d="M51 34h6M63 34h6M51 44h6M63 44h6"/></svg>'
};

const MOTIFS = {
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9 6.7 19.7l1.1-5.9L3.5 9.7l5.9-.8z"/>',
  bolt: '<path d="M13.4 2.6 6 13.4h4.6L10 21.4l7.4-11H12.6z"/>',
  leaf: '<path d="M20 4c-9 0-14 4-14 10a6 6 0 0 0 6 6c6 0 8-7 8-16z"/><path d="M6 20c2-5 6-8 11-10"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17-3-3-3-14 0-17z"/>',
  stripes: '<path d="M6 7c4 2 8 2 12 0M6 12c4 2 8 2 12 0M6 17c4 2 8 2 12 0"/>',
  bar: '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M12 6v12M4 12h16"/>',
  dolphin: '<path d="M3 13c4-1 6-5 10-5 3 0 5 2 5 5s-2 5-5 5-6-2-10-5z"/><path d="m18 8 3-2-1 4"/>',
  rocket: '<path d="M12 3c3 2 4 6 4 10l-4 3-4-3c0-4 1-8 4-10z"/><path d="m8 16-2 5 4-2M16 16l2 5-4-2"/><circle cx="12" cy="10" r="1.6"/>',
  fish: '<path d="M3 12c4-5 9-5 13 0-4 5-9 5-13 0z"/><path d="m16 12 5-3v6z"/><circle cx="7" cy="11" r="1"/>',
  rose: '<circle cx="12" cy="10" r="4"/><path d="M12 14v7M9 18c1.5-1 4.5-1 6 0"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.4A4 4 0 0 1 12 8a4 4 0 0 1 7 2.6C19 15.6 12 20 12 20z"/>',
  robot: '<rect x="5" y="8" width="14" height="11" rx="3.5"/><path d="M12 4.5V8M9 13h.01M15 13h.01M9.5 16.2h5"/>',
  eye: '<path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/>',
  crown: '<path d="M4 18h16M4 18 6 8l4 4 2-6 2 6 4-4 2 10"/>',
  urn: '<path d="M8 5h8M9 5c0 4-2 5-2 9a5 5 0 0 0 10 0c0-4-2-5-2-9"/><path d="M9 21h6"/>',
  telescope: '<path d="m4 15 12-7 3 6-12 6z"/><path d="m15 8 4-2 1 3-4 2"/><path d="m9 18-2 4M12 17l2 4"/>'
};
const motifSvg = key => `<svg viewBox="0 0 24 24" fill="none">${MOTIFS[key] || MOTIFS.star}</svg>`;

/* ------------------------------------------------------------
   Kurslar
   Katalog courses.js-de: COURSES, COURSE_CATS, COURSE_LEVELS,
   CLASS_OPTIONS, COURSE_TEACHERS. Mugallymyň döreden kurslary goşulýar.
   ------------------------------------------------------------ */
const K_COURSES = 'bilim-courses';
const K_EVENTS = 'bilim-events';
const customCourses = () => (apiState.mode === 'server' ? remote.courses : readJSON(K_COURSES, []));
const customEvents = () => (apiState.mode === 'server' ? remote.events : readJSON(K_EVENTS, []));

/* Sahiplik: sunucuda `_owner.id` (ýa-da köne `authorId`), ýerli režimde e-poçta. */
function mineCourses() {
  if (apiState.mode === 'server') {
    const id = remote.user ? Number(remote.user.id) : -1;
    return customCourses().filter(c => (c._owner && Number(c._owner.id) === id) ||
      Number(c.authorId) === id || (Array.isArray(c.teacherIds) && c.teacherIds.map(Number).includes(id)));
  }
  return customCourses().filter(c => c.by === sessionEmail());
}
function mineEvents() {
  if (apiState.mode === 'server') {
    const id = remote.user ? remote.user.id : -1;
    return customEvents().filter(e => (e._owner && e._owner.id === id) || e.authorId === id);
  }
  return customEvents().filter(e => e.by === sessionEmail());
}
/* ------------------------------------------------------------
   Mazmun (DB): /api/content → kataloglar. Serverdäki mazmun bar bolsa,
   galityrylan JS sanawlary boşadylyp, DB sanawlary ulanylýar.
   ------------------------------------------------------------ */
function applyContent(c) {
  if (!c || typeof c !== 'object') return;
  if (Array.isArray(c.courses) && c.courses.length) { COURSES = []; remote.courses = c.courses; }
  if (Array.isArray(c.events) && c.events.length) { EVENTS = []; remote.events = c.events; }
  if (Array.isArray(c.lessons) && c.lessons.length) {
    LESSONS = c.lessons.map(l => ({ id: l.id || ('l' + l._id), title: l.title, sub: l.sub || '', webm: l.webm || '', mp4: l.mp4 || '' }));
  }
  if (Array.isArray(c.exams) && c.exams.length) {
    EXAMS = c.exams.map(e => Object.assign({}, e));
    const banks = {};
    EXAMS.forEach(e => { banks[e.bank || e.id] = e.questions || []; });
    EXAM_BANKS = banks;
  }
  if (Array.isArray(c.books) && c.books.length) {
    const byLevel = {}, info = {};
    c.books.forEach(b => {
      const level = b.level || 'Elementary';
      (byLevel[level] = byLevel[level] || []).push({ title: b.title, author: b.author || '', cover: b.cover || b.title, motif: b.motif || 'star' });
      if (b.info) info[b.title] = Object.assign({ pdf: '' }, b.info);
    });
    BOOKS = byLevel;
    BOOK_INFO = Object.assign({}, BOOK_INFO || {}, info);
  }
  if (Array.isArray(c.games) && c.games.length) {
    GAMES = c.games.map(g => ({ name: g.name || g.title, play: g.play || null, svg: g.svg || '' }));
  }
}

const allCourses = () => COURSES.concat(customCourses());
const allEvents = () => EVENTS.concat(customEvents());
const courseById = id => allCourses().find(c => c.id === id);

/* ------------------------------------------------------------
   Kullanıcı arayüzü
   ------------------------------------------------------------ */
const accountName = $('#account-name');
const accountSub = $('#account-sub');
const avatar = $('#avatar');
const mobiAvatar = $('#mobi-avatar');
const mobiAccountLabel = $('#mobi-account-label');
const navLoginLabel = $('#nav-login-label');
const loginGrid = $('#login-grid');
const loginDone = $('#login-done');
const loginHello = $('#login-hello');
const loginAvatar = $('#login-avatar');
const welcomePill = $('#welcome-pill');
const welcomeH1 = $('#welcome-h1');
const welcomeLede = $('#welcome-lede');
const welcomeEnter = $('#welcome-enter');

/* Hoş geldiňiz ekrany: girişli (hasap döredildi) ýa-da myhman (giriş talap edilýär) */
const WELCOME_LEDE_LOGGED = 'BILIM Education Center — bir portalda öwreniş: kurslar, kitaphanadaky özetler we PDF-ler, wideo sapaklar, synaglar, AI kömekçi we bilelikdäki çat otaglary. Aşakda ähli bölümler gysgaça görkezilen. «Giriş» düwmesi bilen baş sahypa geçiň.';
const WELCOME_LEDE_GUEST = 'BILIM Education Center portalyna hoş geldiňiz: kurslar, kitaphanadaky özetler we PDF-ler, wideo sapaklar, synaglar, gatnaşyk (ýoklama) we AI kömekçi bir ýerde. Başlamak üçin «Giriş / Hasap döret» düwmesine basyň — giriş edilmezden beýleki bölümler açylmaýar.';

function renderWelcome() {
  const user = currentUser();
  const logged = !!user;
  if (welcomePill) welcomePill.textContent = logged ? 'Hasabyňyz döredildi' : 'Giriş talap edilýär';
  if (welcomeH1) {
    welcomeH1.innerHTML = logged
      ? 'Hoş geldiňiz, <span id="welcome-name">' + esc(user.name) + '</span>!'
      : 'Hoş geldiňiz!';
  }
  if (welcomeLede) welcomeLede.textContent = logged ? WELCOME_LEDE_LOGGED : WELCOME_LEDE_GUEST;
  if (welcomeEnter) welcomeEnter.textContent = logged ? 'Giriş' : 'Giriş / Hasap döret';
}

function initialsOf(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
}
function titleOf(email) {
  const local = String(email || '').split('@')[0] || 'Okuwçy';
  return local.charAt(0).toUpperCase() + local.slice(1);
}

function renderUser() {
  const user = currentUser();
  const logged = !!user;
  const name = logged ? user.name : 'Myhman';
  const ini = logged ? initialsOf(name) : '?';

  if (accountName) accountName.textContent = name;
  if (accountSub) accountSub.textContent = logged ? user.email + ' · ' + roleName(user.role) : 'Giriş ediň';
  const navTeacher = $('#nav-teacher');
  if (navTeacher) navTeacher.hidden = !(logged && (user.role === 'teacher' || user.role === 'admin' || user.role === 'owner'));
  const roleLabel = $('#role-label');
  if (roleLabel) roleLabel.textContent = logged ? roleName(user.role) : 'Okuwçy';
  if (avatar) { avatar.textContent = ini; avatar.classList.toggle('logged', logged); }
  if (mobiAvatar) { mobiAvatar.textContent = ini; mobiAvatar.classList.toggle('logged', logged); }
  if (navLoginLabel) navLoginLabel.textContent = logged ? 'Hasabym' : 'Giriş';
  if (mobiAccountLabel) mobiAccountLabel.textContent = logged ? name : 'Giriş';
  renderWelcome();

  if (loginGrid && loginDone) {
    loginGrid.hidden = logged;
    loginDone.hidden = !logged;
    if (logged) {
      if (loginHello) loginHello.textContent = 'Hoş geldiňiz, ' + name + '!';
      if (loginAvatar) { loginAvatar.textContent = ini; loginAvatar.classList.add('logged'); }
      renderAccount();
    }
  }
}

/* ------------------------------------------------------------
   Hasabym (öwrenme paneli): profil, sanlar, kurslar, kolleksiýa
   ------------------------------------------------------------ */
function renderAccount() {
  const user = currentUser();
  if (!user) return;
  const data = getData();
  const s = statsFor(data);
  const doneLessons = LESSONS.filter(l => ((((data.video || {})[l.id]) || {}).done)).length;
  const enrolled = Object.keys(data.courses || {});
  const collection = data.collection || [];

  const mailEl = $('#acc-mail');
  if (mailEl) mailEl.textContent = user.email;
  const accCode = user.code || '';
  const codeTop = $('#acc-code-top');
  if (codeTop) codeTop.textContent = accCode || '—';
  const codeBox = $('#acc-code');
  if (codeBox) codeBox.textContent = accCode || '—';
  const codeCopy = $('#acc-code-copy');
  if (codeCopy) codeCopy.disabled = !accCode;

  const createdEl = $('#acc-created');
  if (createdEl) {
    const u = getUsers()[user.email];
    const ts = (u && u.created) || (remote.user && remote.user.created) || 0;
    createdEl.textContent = ts ? 'Hasap döredilen: ' + new Date(ts).toLocaleDateString('tk-TM') : '';
  }

  const statsEl = $('#acc-stats');
  if (statsEl) {
    const memBest = (data.memory || {}).best;
    const tiles = [
      ['XP', s.xp],
      ['Reýting', '#' + s.place],
      ['Gutaran modul', s.doneUnits],
      ['Wideo sapak', doneLessons + ' / ' + LESSONS.length],
      ['Ýazylan kurs', enrolled.length],
      ['Kollekciýa', collection.length],
      ['Synag (iň gowy)', ((data.quiz || {}).best || 0) + ' / ' + (EXAM_BANKS.english || []).length],
      ['Hafiza oýny', (memBest === null || memBest === undefined) ? '—' : memBest]
    ];
    statsEl.innerHTML = tiles.map(t =>
      `<div class="acc-stat"><span>${esc(t[0])}</span><strong>${esc(String(t[1]))}</strong></div>`).join('');
  }

  const coursesEl = $('#acc-courses');
  if (coursesEl) {
    coursesEl.innerHTML = enrolled.length
      ? enrolled.map(id => {
          const c = courseById(id);
          if (!c) return '';
          const done = (data.courses[id] || []).length;
          const pct = Math.round(done / c.modules * 100);
          const enr = (data.enroll || {})[id];
          return `<article class="my-course">
            <div class="my-course-head"><b>${esc(c.title)} ${esc(c.sub)}</b><small>${done} / ${c.modules} modul</small></div>
            ${enr ? `<small class="enrolled-note">Mugallym: ${esc(enr.teacher)} · ${esc(enr.cls)} · ${esc(enr.time)}</small>` : ''}
            <div class="row">
              <div class="progress"><span style="width:${pct}%"></span></div>
              <button class="btn ghost sm" type="button" data-open-course="${esc(c.id)}">Aç</button>
            </div>
          </article>`;
        }).join('')
      : '<p class="empty-hint">Heniz kursa ýazylmandyňyz. «Kurslar» ekranyndan saýlaň.</p>';
  }

  const booksEl = $('#acc-books');
  if (booksEl) {
    booksEl.innerHTML = collection.length
      ? `<div class="acc-books-list">${collection.map(t =>
          `<button class="chip" type="button" data-open-book="${esc(t)}">${esc(t)}</button>`).join('')}</div>`
      : '<p class="empty-hint">Kollekciýaňyz boş. Kitaphanadan «Kolleksiýa» düwmesi bilen goşuň.</p>';
  }

  const nameInput = $('#acc-name');
  if (nameInput && (typeof document.activeElement === 'undefined' || document.activeElement !== nameInput)) {
    nameInput.value = user.name;
  }
}

/* Ady üýtgetmek */
const nameForm = $('#name-form');
if (nameForm) {
  nameForm.addEventListener('submit', async e => {
    e.preventDefault();
    const input = $('#acc-name');
    const errEl = $('#err-acc-name');
    const name = (input ? input.value : '').trim();
    if (name.length < 2) {
      if (errEl) errEl.textContent = 'At azyndan 2 nyşan bolmaly.';
      if (input) input.setAttribute('aria-invalid', 'true');
      return;
    }
    if (errEl) errEl.textContent = '';
    if (input) input.removeAttribute('aria-invalid');

    if (apiState.mode === 'server') {
      try {
        const res = await api('/api/profile', { method: 'POST', body: { name } });
        remote.user = res.user || remote.user;
      } catch (err) { toast('Adyňyz üýtgedilmedi'); return; }
    } else {
      const users = getUsers();
      const email = sessionEmail();
      if (!users[email]) return;
      users[email].name = name;
      writeJSON(K_USERS, users);
    }
    renderAll();
    toast('Adyňyz täzelendi: ' + name);
  });
}

/* Google / Microsoft girişi (häzirlikçe diňe duýduryş) */
$$('[data-oauth]').forEach(btn => btn.addEventListener('click', () => {
  const who = btn.dataset.oauth === 'google' ? 'Google' : 'Microsoft';
  toast(who + ' bilen giriş tiz ýakynda elýeterli bolar');
}));

/* ------------------------------------------------------------
   QR kod bilen girmek: kameradan access code okap, kod
   meýdançasyna ýazýar (soň e-poçta + parol bilen dowam edilýär).
   Brauzer BarcodeDetector API-sini goldasa işleýär (Chrome Android).
   ------------------------------------------------------------ */
let qrStream = null, qrTimer = null;

function stopQrScan() {
  if (qrTimer) { clearInterval(qrTimer); qrTimer = null; }
  if (qrStream) {
    try { qrStream.getTracks().forEach(t => t.stop()); } catch (e) { /* yok */ }
    qrStream = null;
  }
}

function accessCodeFromQr(text) {
  const m = String(text || '').match(/BILIM[\s\-_:]*([A-Za-z0-9]{4})[\s\-_:]*([A-Za-z0-9]{4})/i);
  return m ? ('BILIM-' + m[1].toUpperCase() + '-' + m[2].toUpperCase()) : '';
}

async function qrLoginStart() {
  const el = $('#qr-video');
  if (!(typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) {
    setAccessCode('');
    toast('Kamera elýeterli däl — kody elle giriziň');
    if (loginAccessInput && loginAccessInput.focus) loginAccessInput.focus();
    return;
  }
  openModal('QR kod okamak', `
    <div class="qr-scan">
      <video class="qr-video" id="qr-video" playsinline muted></video>
      <p class="login-note" id="qr-scan-note">Access code-yň QR koduny kameranyň öňünde tutuň…</p>
    </div>`);
  const video = $('#qr-video');
  try {
    qrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch (e) {
    toast('Kamera rugsady berilmedi — kody elle giriziň');
    closeModal();
    return;
  }
  if (video) {
    video.srcObject = qrStream;
    try { await video.play(); } catch (e) { /* yok */ }
  }
  if (typeof window.BarcodeDetector !== 'function') {
    const note = $('#qr-scan-note');
    if (note) note.textContent = 'Bu brauzer QR okamagy goldamaýar — kody elle giriziň.';
    return;
  }
  let detector = null;
  try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; }
  if (!detector) return;
  qrTimer = setInterval(async () => {
    if (!qrStream) return;
    try {
      const found = await detector.detect(video);
      const raw = found && found.length ? found[0].rawValue : '';
      if (!raw) return;
      const code = accessCodeFromQr(raw);
      if (!code) return;
      closeModal();
      await applyScannedCode(code);
    } catch (e) { /* okaldy */ }
  }, 350);
}

async function applyScannedCode(code) {
  setAccessCode(code);
  try {
    const res = await api('/api/auth/access', { method: 'POST', body: { code } });
    const radio = $$('#login-form input[name="role"]').find(r => r.value === res.role);
    if (radio) { radio.checked = true; syncAccessField(); }
    toast('Kod kabul edildi: ' + roleName(res.role) + ' · ' + res.minutesLeft + ' minut · ' + res.usesLeft + ' ulanyş');
  } catch (err) {
    const errEl = $('#err-login-access');
    if (errEl) errEl.textContent = err.message || 'Kod nädogry';
    toast(err.message || 'Kod nädogry');
  }
  const ident = $('#login-mail');
  if (ident && ident.focus) ident.focus();
}

const qrLoginBtn = $('#qr-login-btn');
if (qrLoginBtn) qrLoginBtn.addEventListener('click', qrLoginStart);

/* ------------------------------------------------------------
   Giriş / hasap döretmek / çykyş
   ------------------------------------------------------------ */
const LOGIN_FIELDS = [
  { id: 'login-mail', err: 'err-login-mail', test: v => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || /^\d{6,10}$/.test(v.trim())), msg: 'Dogry e-poçta ýa-da ID (2026xxxxxx) ýazyň.' },
  { id: 'login-pass', err: 'err-login-pass', test: v => v.length >= 4, msg: 'Parol azyndan 8 nyşan bolmaly (köne hasaplarda 4 nyşan hem bolýar).' }
];

function setLoginError(field, message) {
  const input = document.getElementById(field.id);
  const errEl = document.getElementById(field.err);
  if (errEl) errEl.textContent = message || '';
  if (input) {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

const loginForm = $('#login-form');
const loginAccessField = $('#login-access-field');
const loginAccessInput = $('#login-access');
const loginAccessToggle = $('#login-access-toggle');
let accessRevealed = false;

function pickedLoginRole() {
  const r = $$('#login-form input[name="role"]').find(x => x.checked);
  return r ? r.value : 'student';
}

/* Access code diňe täze mugallym/ýönetim hasaby döredilende gerek; bar bolan hasap girişinde meýletin. */
function syncAccessField() {
  if (!loginForm) return;
  // Kod meýdany girişde öňünden görkezilmeýär; täze staff hasaby üçin
  // serwer kody talap etse meýdança ýalňyşlyk arkaly açylýar.
  if (loginAccessField) loginAccessField.hidden = !accessRevealed;
  const rolePick = $('#login-role-pick');
  if (rolePick) rolePick.hidden = !accessRevealed;
  if (loginAccessToggle) loginAccessToggle.hidden = accessRevealed;
}

function setAccessCode(value) {
  if (!loginAccessInput) return;
  loginAccessInput.value = String(value || '').toUpperCase();
  accessRevealed = true;
  syncAccessField();
  const errEl = $('#err-login-access');
  if (errEl) errEl.textContent = '';
  loginAccessInput.removeAttribute('aria-invalid');
}

if (loginForm) {
  LOGIN_FIELDS.forEach(field => {
    const input = document.getElementById(field.id);
    if (!input) return;
    input.addEventListener('input', () => {
      const errEl = document.getElementById(field.err);
      if (errEl && errEl.textContent) setLoginError(field, field.test(input.value) ? '' : field.msg);
    });
  });
  $$('#login-form input[name="role"]').forEach(r => r.addEventListener('change', syncAccessField));
  if (loginAccessToggle) loginAccessToggle.addEventListener('click', () => {
    accessRevealed = true;
    syncAccessField();
    if (loginAccessInput && loginAccessInput.focus) loginAccessInput.focus();
  });
  if (loginAccessInput) loginAccessInput.addEventListener('input', () => {
    const errEl = $('#err-login-access');
    if (errEl && errEl.textContent) errEl.textContent = '';
    loginAccessInput.removeAttribute('aria-invalid');
  });
  syncAccessField();

  loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    let firstBad = null;
    LOGIN_FIELDS.forEach(field => {
      const input = document.getElementById(field.id);
      const ok = field.test(input ? input.value : '');
      setLoginError(field, ok ? '' : field.msg);
      if (!ok && !firstBad) firstBad = input;
    });
    if (firstBad) {
      toast('Maglumatlary dolduryň');
      if (firstBad.focus) firstBad.focus();
      return;
    }

    const ident = $('#login-mail').value.trim();
    const pass = $('#login-pass').value;
    const pickedRole = pickedLoginRole();
    const accessCode = loginAccessInput ? loginAccessInput.value.trim().toUpperCase() : '';
    let made = false; /* täze hasap döredildimi? */

    if (apiState.mode === 'server') {
      const submitBtn = loginForm.querySelector('[type="submit"]');
      const submitLabel = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Giriş edilýär…'; }
      try {
        const res = await api('/api/auth', {
          method: 'POST', body: { identifier: ident, password: pass, role: pickedRole, accessCode }
        });
        /* E-poçta tassyklaýyş kody zerur bolsa — 2-nji ädime geç */
        if (res.needCode) {
          showLoginCode(res.email || ident, res.dev ? res.devCode : '');
          return;
        }
        await applyServerSession(res);
      } catch (err) {
        const msg = err.message || '';
        if (err.status === 401) {
          setLoginError(LOGIN_FIELDS[1], 'Parol nädogry. Täzeden synanyşyň.');
          toast('Parol nädogry');
        } else if (/code/i.test(msg)) {
          if (loginAccessInput) {
            loginAccessInput.setAttribute('aria-invalid', 'true');
            accessRevealed = true;
            loginAccessField && (loginAccessField.hidden = false);
          }
          const errEl = $('#err-login-access');
          if (errEl) errEl.textContent = msg;
          toast(msg);
        } else if (err.status === 403 || err.status === 400 || err.status === 404) {
          /* Parol syýasaty baradaky hatany parol meýdanynyň ýanynda görkez */
          setLoginError(/parol/i.test(msg) ? LOGIN_FIELDS[1] : LOGIN_FIELDS[0], msg);
          toast(msg || 'Maglumatlar nädogry');
        } else if (err.status === 502) {
          toast(msg || 'Hat iberilmedi');
        } else {
          toast('Serwere baglanyp bolmady');
        }
        return;
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = submitLabel; }
      }
      if (typeof loginForm.reset === 'function') loginForm.reset();
      LOGIN_FIELDS.forEach(f => setLoginError(f, ''));
      accessRevealed = false;
      syncAccessField();
      return;
    }

    /* Ýerli (server ýok) tertip: diňe demo */
    const users = getUsers();
    const email = ident.toLowerCase();

    if (users[email]) {
      if (users[email].pass !== hashPass(pass)) {
        setLoginError(LOGIN_FIELDS[1], 'Parol nädogry. Täzeden synanyşyň.');
        toast('Parol nädogry');
        return;
      }
      localStorage.setItem(K_SESSION, email);
      toast('Hoş geldiňiz, ' + users[email].name + ' · ' + roleName(users[email].role || 'student'));
    } else {
      /* Ýerli (server ýok) demo: diňe täze hasapda saýlanan rol ulanylýar. */
      users[email] = { name: titleOf(email), pass: hashPass(pass), role: pickedRole, created: Date.now(), code: localUserId(users, pickedRole) };
      writeJSON(K_USERS, users);
      localStorage.setItem(K_SESSION, email);
      made = true;
      toast('Täze hasap döredildi · ' + roleName(pickedRole));
    }

    if (typeof loginForm.reset === 'function') loginForm.reset();
    LOGIN_FIELDS.forEach(f => setLoginError(f, ''));
    /* Täze hasap döredilende: öň baş sahypa däl, hoş geldiňiz ekrany */
    const target = made ? 'welcome' : (pendingView || 'home');
    if (!made) pendingView = '';
    renderAll();
    showView(target);
  });
}

/* ------------------------------------------------------------
   Server oturumy + e-poçta tassyklaýyş kody (2-nji ädim)
   ------------------------------------------------------------ */
async function applyServerSession(res) {
  const made = !!res.created;
  apiState.token = res.token;
  localStorage.setItem(K_TOKEN, res.token);
  localStorage.setItem(K_SESSION, res.user.email);
  remote.user = res.user;
  remote.data = res.data;
  storeUser(res.user);
  if (typeof sessionRetryCount === 'number') sessionRetryCount = 0;
  if (typeof loadPermCatalog === 'function') await loadPermCatalog();
  try {
    const c = await api('/api/content');
    applyContent(c);
  } catch (e2) {
    try { remote.courses = (await api('/api/courses')).courses || []; } catch (e3) { /* yok */ }
    try { remote.events = (await api('/api/events')).events || []; } catch (e3) { /* yok */ }
  }
  try { remote.rooms = (await api('/api/rooms')).rooms || []; } catch (e2) { /* yok */ }
  try { remote.summary = await api('/api/users/summary'); } catch (e2) { /* yok */ }
  try { remote.ranking = await api('/api/ranking'); } catch (e2) { /* yok */ }
  toast((made ? 'Täze hasap döredildi · ' : 'Hoş geldiňiz, ') + res.user.name + ' · ' + roleName(res.user.role));
  /* Täze hasap döredilende: öň baş sahypa däl, hoş geldiňiz ekrany */
  const target = made ? 'welcome' : (pendingView || 'home');
  if (!made) pendingView = '';
  renderAll();
  showView(target);
}

const loginCodeStep = $('#login-code-step');
const loginCodeForm = $('#login-code-form');
const loginCodeInput = $('#login-code');
const loginCodeHint = $('#login-code-hint');
let loginPendingEmail = '';

function showLoginCode(email, devCode) {
  loginPendingEmail = email;
  const mailEl = $('#login-code-mail');
  if (mailEl) mailEl.textContent = email;
  if (loginCodeStep) loginCodeStep.hidden = false;
  if (loginForm) loginForm.hidden = true;
  const oauth = $('.login-card .oauth');
  if (oauth) oauth.hidden = true;
  const hint = $('#login-hint');
  if (hint) hint.hidden = true;
  const errEl = $('#err-login-code');
  if (errEl) errEl.textContent = '';
  if (loginCodeInput) {
    loginCodeInput.value = '';
    loginCodeInput.removeAttribute('aria-invalid');
    if (loginCodeInput.focus) loginCodeInput.focus();
  }
  /* BILIM_MAIL_DEV=1 bolsa kod jogapda gelýär — synag üçin görkezilýär */
  if (loginCodeHint) loginCodeHint.textContent = devCode ? 'Öňünden görkezilen kod: ' + devCode : '';
  toast('Tassyklaýyş kody iberildi: ' + email);
}

function hideLoginCode() {
  loginPendingEmail = '';
  if (loginCodeStep) loginCodeStep.hidden = true;
  if (loginForm) loginForm.hidden = false;
  const oauth = $('.login-card .oauth');
  if (oauth) oauth.hidden = false;
  const hint = $('#login-hint');
  if (hint) hint.hidden = false;
  const errEl = $('#err-login-code');
  if (errEl) errEl.textContent = '';
  if (loginCodeInput) loginCodeInput.value = '';
  if (loginCodeHint) loginCodeHint.textContent = '';
}

if (loginCodeForm) {
  loginCodeForm.addEventListener('submit', async e => {
    e.preventDefault();
    const errEl = $('#err-login-code');
    const code = (loginCodeInput ? loginCodeInput.value : '').replace(/\D+/g, '');
    if (code.length < 4) {
      if (errEl) errEl.textContent = '6 sanly kody giriziň.';
      if (loginCodeInput) loginCodeInput.setAttribute('aria-invalid', 'true');
      return;
    }
    try {
      const res = await api('/api/auth/verify', { method: 'POST', body: { email: loginPendingEmail, code } });
      hideLoginCode();
      if (typeof loginForm.reset === 'function') loginForm.reset();
      LOGIN_FIELDS.forEach(f => setLoginError(f, ''));
      await applyServerSession(res);
    } catch (err) {
      if (errEl) errEl.textContent = err.message || 'Kod nädogry';
      if (loginCodeInput) {
        loginCodeInput.value = '';
        loginCodeInput.setAttribute('aria-invalid', 'true');
        if (loginCodeInput.focus) loginCodeInput.focus();
      }
      const msg = err.message || '';
      /* möhlet gutardy / köp synanyşyk / kod tapylmady -> yzyna dolan */
      if (err.status === 429 || msg.includes('gutardy') || msg.includes('tapylmady')) {
        hideLoginCode();
        toast(msg || 'Täzeden giriş ediň');
      }
    }
  });

  const resendBtn = $('#login-code-resend');
  if (resendBtn) resendBtn.addEventListener('click', async () => {
    if (!loginPendingEmail) return;
    try {
      const res = await api('/api/auth/code', { method: 'POST', body: { email: loginPendingEmail } });
      if (loginCodeHint) loginCodeHint.textContent = res.devCode ? 'Öňünden görkezilen kod: ' + res.devCode : '';
      toast(res.devCode ? 'Kod täzelendi' : 'Kod täzeden iberildi');
    } catch (err) {
      toast(err.message || 'Kod iberilmedi');
    }
  });

  const backBtn = $('#login-code-back');
  if (backBtn) backBtn.addEventListener('click', () => hideLoginCode());
}

const accCodeCopy = $('#acc-code-copy');
if (accCodeCopy) accCodeCopy.addEventListener('click', async () => {
  const u = currentUser();
  const val = u && u.code ? u.code : '';
  if (!val) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(val);
    toast('ID kopiýa edildi: ' + val);
  } catch (e) { toast('ID: ' + val); }
});

const logoutBtn = $('#logout-btn');
if (logoutBtn) logoutBtn.addEventListener('click', async () => {
  if (apiState.mode === 'server') {
    try { await api('/api/logout', { method: 'POST', body: {} }); } catch (e) { /* yok */ }
    apiState.token = '';
    localStorage.removeItem(K_TOKEN);
    remote.user = null;
    remote.data = null;
    storeUser(null);
    try { remote.rooms = (await api('/api/rooms')).rooms || []; } catch (e) { /* yok */ }
  }
  localStorage.removeItem(K_SESSION);
  pendingView = '';
  closeModal();
  hideLoginCode();
  renderAll();
  showView('welcome');
  toast('Hasabyňyzdan çykdyňyz');
});

/* Hoş geldiňiz ekranyndaky baş düwme: girişsiz -> Giriş ekrany, girişli -> esas sahypa */
if (welcomeEnter) welcomeEnter.addEventListener('click', () => {
  if (!isLoggedIn()) { showView('login'); return; }
  const target = pendingView || 'home';
  pendingView = '';
  showView(target);
});

/* ------------------------------------------------------------
   Ana sayfa: gerçek veriden türetilen özet
   ------------------------------------------------------------ */
function statsFor(data) {
  const ids = Object.keys(data.courses || {});
  let totalUnits = 0, doneUnits = 0;
  ids.forEach(id => {
    const c = courseById(id);
    if (!c) return;
    totalUnits += c.modules;
    doneUnits += (data.courses[id] || []).length;
  });
  const xp = data.xp || 0;
  return {
    enrolled: ids,
    totalUnits,
    doneUnits,
    pct: totalUnits ? Math.round(doneUnits / totalUnits * 100) : 0,
    xp,
    place: (apiState.mode === 'server' && remote.ranking && remote.ranking.place)
      ? remote.ranking.place
      : Math.max(1, 12 - Math.floor(xp / 40))
  };
}

function nextCourse(data) {
  const ids = Object.keys(data.courses || {});
  for (const id of ids) {
    const c = courseById(id);
    if (!c) continue;
    const done = (data.courses[id] || []).length;
    if (done < c.modules) return { course: c, done };
  }
  return null;
}

function setCounter(el, value) {
  if (!el) return;
  const target = Number(value) || 0;
  const from = Number(el.dataset.value || 0);
  el.dataset.value = String(target);
  if (prefersReducedMotion() || typeof window.requestAnimationFrame !== 'function' || from === target) {
    el.textContent = String(target);
    return;
  }
  const start = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const dur = 500;
  const step = now => {
    const p = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = String(Math.round(from + (target - from) * eased));
    if (p < 1) window.requestAnimationFrame(step);
  };
  window.requestAnimationFrame(step);
}

function renderHome() {
  const logged = isLoggedIn();
  $$('.auth-only').forEach(el => { el.hidden = !logged; });
  if (!logged) return;

  const data = getData();
  const teacher = isStaff();
  const ringFill = $('#ring-fill');
  const ringNum = $('#ring-num');
  const titleEl = $('#continue-title');
  const subEl = $('#continue-sub');

  const lLessons = $('#stat-label-lessons');
  const lXp = $('#stat-label-xp');
  const lPlace = $('#stat-label-place');

  if (teacher) {
    const mine = mineCourses();
    const myEvents = mineEvents();
    const students = accountCounts().students;
    const total = allCourses().length;
    const pct = total ? Math.round(mine.length / total * 100) : 0;

    if (lLessons) lLessons.textContent = isManager() ? 'Dolandyrylýan kurs' : 'Döredilen kurs';
    if (lXp) lXp.textContent = isManager() ? 'Dolandyrylýan çäre' : 'Döredilen çäre';
    if (lPlace) lPlace.textContent = 'Okuwçy';
    setCounter($('[data-stat="lessons"]'), mine.length);
    setCounter($('[data-stat="xp"]'), myEvents.length);
    const placeEl = $('[data-stat="place"]');
    if (placeEl) placeEl.textContent = String(students);

    if (ringNum) ringNum.textContent = pct + '%';
    if (ringFill) {
      ringFill.classList.add('in');
      ringFill.style.strokeDashoffset = String(1 - Math.min(1, pct / 100));
    }
    if (titleEl && subEl) {
      titleEl.textContent = 'Dolandyryş paneli';
      subEl.textContent = isManager()
        ? 'Mazmun, canly ýoklama, kodlar, ulanyjylar we loglar — panelden dolandyryň.'
        : 'Täze kurs ýa-da çäre dörediň; okuwçylar görsün.';
    }
    return;
  }

  const s = statsFor(data);
  if (lLessons) lLessons.textContent = 'Tamamlanan sapak';
  if (lXp) lXp.textContent = 'Toplanan XP';
  if (lPlace) lPlace.textContent = 'Reýtingde';

  setCounter($('[data-stat="lessons"]'), s.doneUnits);
  setCounter($('[data-stat="xp"]'), s.xp);
  const placeEl = $('[data-stat="place"]');
  if (placeEl) placeEl.textContent = '#' + s.place;

  if (ringNum) ringNum.textContent = s.pct + '%';
  if (ringFill) {
    ringFill.classList.add('in');
    ringFill.style.strokeDashoffset = String(1 - Math.min(1, s.pct / 100));
  }

  const next = nextCourse(data);
  if (titleEl && subEl) {
    if (next) {
      titleEl.textContent = 'Dowam et: ' + next.course.title;
      subEl.textContent = next.done + ' / ' + next.course.modules + ' modul · ' + next.course.level;
    } else if (s.enrolled.length) {
      titleEl.textContent = 'Ähli modul tamamlandy';
      subEl.textContent = 'Täze kurs saýlap bilersiňiz.';
    } else {
      titleEl.textContent = 'Kurs saýla';
      subEl.textContent = 'Kurslara ýazyl we ilkinji modulyňy tamamla.';
    }
  }
}

function renderMyCourses() {
  const box = $('#my-courses');
  if (!box) return;
  if (!isLoggedIn()) { box.innerHTML = ''; return; }
  const titleEl = $('#my-courses-title');
  const subEl = $('#my-courses-sub');

  if (isStaff()) {
    if (titleEl) titleEl.textContent = isManager() ? 'Kurslar (dolandyryş)' : 'Mugallymyň kurslary';
    if (subEl) subEl.textContent = isManager()
      ? 'Panelden ähli kurslary dolandyryp bilersiňiz.'
      : 'Döreden kurslaryňyz; modullary «Dolandyryş paneli»nden dolandyryň.';
    const mine = mineCourses();
    if (!mine.length) {
      box.innerHTML = '<p class="empty-hint">Heniz kurs döretmediňiz. <button class="btn ghost sm" type="button" data-goto="teacher">Dolandyryş paneline git</button></p>';
      return;
    }
    box.innerHTML = mine.map(c => `
      <article class="my-course">
        <div class="my-course-head">
          <b translate="no">${esc(c.title)}</b>
          <small>${c.modules} modul · ${esc(c.level)}</small>
        </div>
        <div class="row">
          <button class="btn ghost sm" type="button" data-goto="teacher">Panelde dolandyrmak</button>
        </div>
      </article>`).join('');
    return;
  }

  if (titleEl) titleEl.textContent = 'Mening kurslarym';
  if (subEl) subEl.textContent = 'Ýazyldyň kurslar we modullaryňyzyň ösüşi.';
  const data = getData();
  const ids = Object.keys(data.courses || {});

  if (!ids.length) {
    box.innerHTML = '<p class="empty-hint">Heniz kurs saýlamadyňyz. <button class="btn ghost sm" type="button" data-goto="courses">Kurslara git</button></p>';
    return;
  }

  box.innerHTML = ids.map(id => {
    const c = courseById(id);
    if (!c) return '';
    const done = (data.courses[id] || []).length;
    const pct = Math.round(done / c.modules * 100);
    const enr = (data.enroll || {})[id];
    return `
      <article class="my-course">
        <div class="my-course-head">
          <b translate="no">${esc(c.title)} ${esc(c.sub)}</b>
          <small>${done} / ${c.modules} modul · ${pct}%</small>
        </div>
        ${enr ? `<small class="enrolled-note">Mugallym: ${esc(enr.teacher)} · ${esc(enr.cls)} · ${esc(enr.time)}</small>` : ''}
        <div class="row">
          <div class="progress" role="progressbar" aria-label="${esc(c.title)} " aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
          <button class="btn ghost sm" type="button" data-open-course="${id}">Modullary aç</button>
        </div>
      </article>`;
  }).join('');
}

/* ------------------------------------------------------------
   Kurslar + modül modalı
   ------------------------------------------------------------ */
const courseGrid = $('#course-grid');
const courseSearch = $('#course-search');
const courseLevel = $('#course-level');
const courseCats = $('#course-cats');
const courseCount = $('#course-count');
let courseCat = 'all';


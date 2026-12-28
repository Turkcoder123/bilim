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

/* Mugallymyň döreden kurslary aýratyn kategoriýa hökmünde görkezilýär */
const courseCatOf = c => (c.cat && COURSE_CATS.some(x => x.id === c.cat)) ? c.cat : 'own';

function renderCourseCats() {
  if (!courseCats) return;
  const all = allCourses();
  const tabs = [{ id: 'all', name: 'Ähli kategoriýa', n: all.length }]
    .concat(COURSE_CATS.map(cat => ({
      id: cat.id, name: cat.name, n: all.filter(c => courseCatOf(c) === cat.id).length
    })))
    .concat(all.some(c => courseCatOf(c) === 'own')
      ? [{ id: 'own', name: 'Mugallym döreden', n: all.filter(c => courseCatOf(c) === 'own').length }]
      : []);

  courseCats.innerHTML = tabs.map(t => {
    const active = t.id === courseCat;
    return `<button class="tab ${active ? 'active' : ''}" type="button" role="tab" aria-selected="${active}" data-cat="${esc(t.id)}">${esc(t.name)} <span class="cat-n">${t.n}</span></button>`;
  }).join('');
}

function renderCourses() {
  if (!courseGrid) return;
  renderCourseCats();
  const tokens = tokensOf((courseSearch && courseSearch.value) || '');
  const lvl = (courseLevel && courseLevel.value) || 'all';
  const data = isLoggedIn() ? getData() : defaultData();
  const enroll = data.enroll || {};

  const list = allCourses().filter(c => {
    const text = norm([c.title, c.sub, c.band, c.level, c.catName, c.code, c.lead, c.byName]
      .filter(Boolean).join(' '));
    const okQ = !tokens.length || tokens.every(t => text.includes(t));
    const okL = lvl === 'all' || (c.level || '') === lvl;
    const okC = courseCat === 'all' || courseCatOf(c) === courseCat;
    return okQ && okL && okC;
  });

  if (courseCount) {
    const catName = courseCat === 'all'
      ? 'ähli kategoriýa'
      : (COURSE_CATS.find(x => x.id === courseCat) || { name: 'Mugallym döreden' }).name;
    courseCount.textContent = list.length + ' kurs · ' + catName;
  }

  if (!list.length) {
    courseGrid.innerHTML = '<p class="empty">Kurs tapylmady. Başga söz ýa-da kategoriýa synanyşyň.</p>';
    return;
  }

  courseGrid.innerHTML = list.map((c, i) => {
    const done = (data.courses[c.id] || []).length;
    const enrolled = !!data.courses[c.id];
    const pct = Math.round(done / c.modules * 100);
    const enr = enroll[c.id];
    return `
      <article class="course-card" style="animation-delay:${i * 45}ms">
        <div class="course-cover">
          <span class="cover-fig" aria-hidden="true">${FIGS[c.fig] || FIGS.book}</span>
          <span class="code" translate="no">${esc(c.code || codeOf(c.title))}</span>
        </div>
        <div class="course-body">
          <h3>${esc(c.title)} <span>${esc(c.sub)}</span></h3>
          <p class="level">${esc(c.catName || 'Mugallym kursy')} · ${esc(c.level)}${c.byName ? ' · Döreden: ' + esc(c.byName) : ''}</p>
          ${c.startAt || c.startDate || c.endAt || c.endDate ? `<p class="course-dates">${(c.startAt || c.startDate) ? 'Başlangyç: ' + esc(c.startAt || c.startDate) : ''}${c.durationMonths ? ' · ' + c.durationMonths + ' aý' : ''}${(c.endAt || c.endDate) ? ' · Bitiş: ' + esc(c.endAt || c.endDate) : ''}</p>` : ''}
          ${enr ? `<p class="enrolled-note">${esc(enr.teacher)} · ${esc(enr.cls)}</p>` : ''}
          <p class="modules">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>
            ${done} / ${c.modules} modul
          </p>
          ${enrolled ? `<div class="progress"><span style="width:${pct}%"></span></div>` : ''}
          <button class="btn ${enrolled ? 'ghost' : 'primary'} sm join-course ${enrolled ? 'joined' : ''}" type="button" data-course="${c.id}">
            ${enrolled ? 'Dowam et' : 'Özet we ýazylmak'}
          </button>
        </div>
      </article>`;
  }).join('');
}

/* ---------- Kursyň özeti (kitap özeti ýaly) ---------- */
const coursePage = $('#course-page');
const courseTitleEl = $('#course-title');
const courseSubEl = $('#course-sub');
const courseTools = $('#course-tools');
let currentCourse = '';

function courseModulesHtml(c, done, enabled) {
  return Array.from({ length: c.modules }, (_, i) => {
    const ok = done.includes(i);
    return `
      <label class="module ${ok ? 'done' : ''}">
        <input type="checkbox" data-module="${i}" ${ok ? 'checked' : ''} ${enabled ? '' : 'disabled'}>
        <span class="module-num">${String(i + 1).padStart(2, '0')}</span>
        Modul ${i + 1}
      </label>`;
  }).join('');
}

function openCourse(id) {
  const c = courseById(id);
  if (!c) return;
  currentCourse = id;
  const data = isLoggedIn() ? getData() : defaultData();
  const done = data.courses[id] || [];
  const enrolled = !!data.courses[id];
  const enr = (data.enroll || {})[id];
  const pct = Math.round(done.length / c.modules * 100);

  if (courseTitleEl) courseTitleEl.textContent = c.title + ' ' + c.sub;
  if (courseSubEl) {
    courseSubEl.textContent = [c.catName || 'Mugallym kursy', c.level, c.modules + ' modul',
      c.byName ? 'Mugallym: ' + c.byName : ''].filter(Boolean).join(' · ');
  }
  if (courseTools) {
    if (isStaff()) {
      courseTools.innerHTML = can('content.course')
        ? `<button class="btn ghost sm" type="button" data-goto="teacher">Panelde dolandyrmak</button>`
        : `<span class="pill">${pct}% gutardy</span>`;
    } else {
      courseTools.innerHTML = enrolled
        ? `<span class="pill">${pct}% gutardy</span>`
        : `<button class="btn primary sm" type="button" data-enroll="${esc(id)}">Ýazylmak</button>`;
    }
  }

  if (coursePage) {
    const teachers = (c.teachers && c.teachers.length) ? c.teachers : [];
    coursePage.innerHTML = `
      <aside class="book-side">
        <div class="course-cover course-cover-lg" aria-hidden="true">
          <span class="cover-fig">${FIGS[c.fig] || FIGS.book}</span>
          <span class="code" translate="no">${esc(c.code || codeOf(c.title))}</span>
        </div>
        <dl class="book-meta">
          <div><dt>Kategoriýa</dt><dd>${esc(c.catName || 'Mugallym kursy')}</dd></div>
          <div><dt>Dereje</dt><dd>${esc(c.level)}</dd></div>
          ${c.band ? `<div><dt>Basgançak</dt><dd>${esc(c.band)}</dd></div>` : ''}
          <div><dt>Modul</dt><dd>${c.modules}</dd></div>
          ${c.startAt || c.startDate ? `<div><dt>Başlangyç</dt><dd>${esc(c.startAt || c.startDate)}</dd></div>` : ''}
          ${c.durationMonths ? `<div><dt>Dowamlylyk</dt><dd>${c.durationMonths} aý</dd></div>` : ''}
          ${c.endAt || c.endDate ? `<div><dt>Bitiş</dt><dd>${esc(c.endAt || c.endDate)}</dd></div>` : ''}
          ${teachers.length ? `<div><dt>Mugallymlar</dt><dd>${esc(teachers.join(', '))}</dd></div>` : ''}
        </dl>
        ${isStaff()
          ? `<div class="card enroll-card">
               <h3>${esc(roleName((currentUser() || {}).role))}</h3>
               <p>${mineCourses().some(x => x.id === id) ? 'Bu siziň döreden kursyňyz — panelden dolandyryň.' : 'Kursy mugallym ýa-da ýönetim dolandyrýar; okuwçy bolup ýazylmak gerek däl.'}</p>
               <button class="btn ghost sm" type="button" data-goto="teacher">Panelde dolandyrmak</button>
             </div>`
          : enrolled
            ? `<div class="card enroll-card">
               <h3>Synpda</h3>
               <p><b>${esc(enr ? enr.teacher : (c.byName || 'Mugallym'))}</b><br>${esc(enr ? enr.cls : 'Synp görkezilmedi')}${enr ? ' · ' + esc(enr.time) + ' · ' + esc(enr.room) : ''}</p>
               <div class="progress"><span style="width:${pct}%"></span></div>
               <small>${done.length} / ${c.modules} modul gutardy</small>
             </div>`
            : `<div class="card enroll-card">
               <h3>Kursa ýazylmak</h3>
               <p>Ýazylmak üçin <b>mugallymy</b> we <b>synpy</b> saýlaň.</p>
               <button class="btn primary sm" type="button" data-enroll="${esc(id)}">Ýazylmak</button>
             </div>`}
      </aside>
      <div class="book-main">
        <p class="book-lead">${esc(c.lead || '')}</p>
        <section class="book-block">
          <h2>Kurs barada</h2>
          ${(c.summary || []).map(p => `<p>${esc(p)}</p>`).join('')}
        </section>
        <section class="book-block">
          <h2>Nämeleri öwrenersiňiz</h2>
          <ul class="book-points">${(c.what || []).map(w => `<li>${esc(w)}</li>`).join('')}</ul>
        </section>
        <section class="book-block">
          <h2>Modullar</h2>
          ${enrolled
            ? `<div class="module-list">${courseModulesHtml(c, done, true)}</div>`
            : `<p class="empty-hint">Modullary açmak üçin kursa ýazylyň: mugallym we synp saýlaň.</p>
               <div class="module-list">${courseModulesHtml(c, done, false)}</div>`}
        </section>
      </div>`;
  }
  /* Modul belgileri: diňe ýazylan kursda işjeň */
  $$('[data-module]', coursePage).forEach(cb => {
    if (cb.disabled) return;
    cb.addEventListener('change', async () => {
      const idx = Number(cb.dataset.module);
      const local = apiState.mode !== 'server';
      mutate(d => {
        const set = new Set(d.courses[id] || []);
        if (cb.checked) { set.add(idx); if (local) d.xp += XP.module; }
        else { set.delete(idx); if (local) d.xp = Math.max(0, d.xp - XP.module); }
        d.courses[id] = [...set].sort((a, b) => a - b);
      });
      openCourse(id);
      if (!cb.checked) return;
      if (local) { toast('Modul tamamlandy · +' + XP.module + ' XP'); return; }
      const sid = await xpCourseSession(id);
      const res = await xpComplete({ kind: 'module', id, index: idx, sid });
      if (res && res.awarded) toast('Modul tamamlandy · +' + res.awarded + ' XP');
      else if (res && res.error) toast(res.error);
    });
  });
  showView('course');
}

/* ENROLL-BLOCK */

/* ---------- Ýazylmak: mugallym + synp saýlamak ---------- */
function openEnroll(id) {
  const c = courseById(id);
  if (!c) return;
  if (!isLoggedIn()) { showView('login'); return; }
  /* Mugallym/ýönetim okuwçy bolup ýazylmaýar — panelde dolandyrýar */
  if (isStaff()) { toast('Mugallym/ýönetim okuwçy bolup ýazylmaýar — panelde dolandyrýar'); showView('teacher'); return; }
  const teachers = (c.teachers && c.teachers.length) ? c.teachers : ['Mugallym'];
  openModal('Kursa ýazylmak — ' + c.title + ' ' + c.sub, `
    <p>${esc(c.catName || 'Mugallym kursy')} · ${esc(c.level)} · ${c.modules} modul</p>
    <form id="enroll-form" class="t-form" novalidate>
      <div class="field">
        <label for="enroll-teacher">Mugallym saýlaň</label>
        <select id="enroll-teacher">
          ${teachers.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="enroll-class">Synp saýlaň</label>
        <select id="enroll-class">
          ${CLASS_OPTIONS.map(cl => `<option value="${esc(cl.id)}">${esc(cl.name)} · ${esc(cl.time)} · ${esc(cl.room)}</option>`).join('')}
        </select>
      </div>
      <p class="err" id="err-enroll" aria-live="polite"></p>
      <div class="form-foot">
        <button class="btn primary" type="submit">Ýazyl</button>
        <button class="btn ghost" type="button" id="enroll-cancel">Ýap</button>
      </div>
    </form>`);

  const form = $('#enroll-form');
  const cancel = $('#enroll-cancel');
  if (cancel) cancel.addEventListener('click', closeModal);
  if (!form) return;
  form.addEventListener('submit', e => {
    e.preventDefault();
    const teacher = selectVal($('#enroll-teacher'));
    const clsId = selectVal($('#enroll-class'));
    const cls = CLASS_OPTIONS.find(x => x.id === clsId) || CLASS_OPTIONS[0];
    if (!teacher) { const err = $('#err-enroll'); if (err) err.textContent = 'Mugallymy saýlaň.'; return; }
    if (!cls) { const err = $('#err-enroll'); if (err) err.textContent = 'Synpy saýlaň.'; return; }
    mutate(d => {
      d.enroll = d.enroll || {};
      if (!d.courses[id]) { d.courses[id] = []; d.xp += XP.enroll; }
      d.enroll[id] = { teacher, cls: cls.name, clsId: cls.id, time: cls.time, room: cls.room, at: Date.now() };
    }, false);
    closeModal();
    renderCourses(); renderHome(); renderMyCourses();
    openCourse(id);
    toast('Ýazyldyňyz · Mugallym: ' + teacher + ' · ' + cls.name + ' · +' + XP.enroll + ' XP');
  });
}

if (courseGrid) {
  courseGrid.addEventListener('click', e => {
    const btn = e.target.closest('[data-course]');
    if (!btn) return;
    const id = btn.dataset.course;
    if (!courseById(id)) return;
    if (!isLoggedIn()) { showView('courses'); return; }
    openCourse(id);
  });
}

if (courseCats) {
  courseCats.addEventListener('click', e => {
    const tab = e.target.closest('[data-cat]');
    if (!tab) return;
    courseCat = tab.dataset.cat;
    renderCourses();
  });
}

if (courseSearch) courseSearch.addEventListener('input', renderCourses);
if (courseLevel) courseLevel.addEventListener('change', renderCourses);

document.addEventListener('click', e => {
  const openBtn = e.target.closest('[data-open-course]');
  if (openBtn) openCourse(openBtn.dataset.openCourse);
  const enrollBtn = e.target.closest('[data-enroll]');
  if (enrollBtn) openEnroll(enrollBtn.dataset.enroll);
});

/* ------------------------------------------------------------
   Kitaphana
   ------------------------------------------------------------ */
let BOOKS = {
  'Elementary': [
    { title: 'The Little Prince', author: 'Antoine de Saint-Exupéry', cover: 'The Little Prince', motif: 'star' },
    { title: 'Harry Potter', author: 'J.K. Rowling', cover: 'Harry Potter', motif: 'bolt' },
    { title: 'Animal World', author: 'DK', cover: 'Animal World', motif: 'leaf' },
    { title: 'Science Today', author: 'National Geographic', cover: 'Science Today', motif: 'globe' }
  ],
  'Pre-Intermediate': [
    { title: 'The Jungle Book', author: 'Rudyard Kipling', cover: 'The Jungle Book', motif: 'stripes' },
    { title: 'Charlie and the Chocolate Factory', author: 'Roald Dahl', cover: 'Charlie & Chocolate', motif: 'bar' },
    { title: 'Ocean Life', author: 'DK', cover: 'Ocean Life', motif: 'dolphin' },
    { title: 'Space Today', author: 'National Geographic', cover: 'Space Today', motif: 'rocket' }
  ],
  'Intermediate': [
    { title: 'The Old Man and the Sea', author: 'Ernest Hemingway', cover: 'The Old Man and the Sea', motif: 'fish' },
    { title: 'Pride and Prejudice', author: 'Jane Austen', cover: 'Pride & Prejudice', motif: 'rose' },
    { title: 'Human Body', author: 'DK', cover: 'Human Body', motif: 'heart' },
    { title: 'Technology Today', author: 'National Geographic', cover: 'Tech Today', motif: 'robot' }
  ],
  'Advanced': [
    { title: '1984', author: 'George Orwell', cover: '1984', motif: 'eye' },
    { title: 'Hamlet', author: 'William Shakespeare', cover: 'Hamlet', motif: 'crown' },
    { title: 'Ancient Civilizations', author: 'DK', cover: 'Ancient Worlds', motif: 'urn' },
    { title: 'Universe Today', author: 'National Geographic', cover: 'Universe Today', motif: 'telescope' }
  ]
};

const bookGrid = $('#book-grid');
const libTabs = $('#lib-tabs');
const libProgress = $('#lib-progress');
let libLevel = 'Elementary';

const ALL_BOOKS = () => Object.values(BOOKS).flat();

function renderBooks() {
  if (!bookGrid) return;
  const data = isLoggedIn() ? getData() : defaultData();
  const collected = data.collection || [];
  const inCollection = b => collected.includes(b.title);

  const list = libLevel === 'collection'
    ? ALL_BOOKS().filter(inCollection)
    : (BOOKS[libLevel] || []);

  if (libLevel === 'collection' && !list.length) {
    bookGrid.innerHTML = '<p class="empty-hint">Kolleksiýaňyz boş. Islän kitabyňyzy «Kolleksiýa goş» bilen goşuň.</p>';
  } else {
    bookGrid.innerHTML = list.map((b, i) => {
      const has = inCollection(b);
      const info = bookInfo(b.title);
      return `
        <article class="book-card ${has ? 'in-collection' : ''}" style="animation-delay:${i * 45}ms">
          <div class="book-cover">
            <span class="book-cover-title">${esc(b.cover)}</span>
            <span class="book-cover-art" aria-hidden="true">${motifSvg(b.motif)}</span>
          </div>
          <h3>${esc(b.title)}</h3>
          <p class="author">${esc(b.author)}${info ? ' · ' + info.pages + ' sah. PDF' : ''}</p>
          <div class="book-actions">
            <button class="btn primary sm" type="button" data-open-book="${esc(b.title)}">Özet</button>
            <button class="btn ghost sm join-book ${has ? 'joined' : ''}" type="button" data-collect="${esc(b.title)}">
              ${has ? 'Kolleksiýada' : 'Kolleksiýa'}
            </button>
          </div>
        </article>`;
    }).join('');
  }

  const tab = libTabs ? $('.tab[data-level="collection"]', libTabs) : null;
  if (tab) tab.textContent = 'Meniň kolleksiýam' + (collected.length ? ' (' + collected.length + ')' : '');

  if (libProgress) {
    if (!isLoggedIn()) {
      libProgress.textContent = 'Kolleksiýa goşmak üçin giriş ediň.';
    } else if (libLevel === 'collection') {
      libProgress.textContent = collected.length + ' kitap kolleksiýada';
    } else {
      const levelList = BOOKS[libLevel] || [];
      const n = levelList.filter(inCollection).length;
      libProgress.textContent = n + ' / ' + levelList.length + ' kolleksiýada · jemi ' + collected.length;
    }
  }
}

if (libTabs) {
  libTabs.addEventListener('click', e => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    libLevel = tab.dataset.level;
    $$('.tab', libTabs).forEach(t => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    renderBooks();
  });
}

/* ---------- Kitabyň özeti (books.js maglumatlary + PDF) ---------- */
const bookPage = $('#book-page');
const bookTitleEl = $('#book-title');
const bookAuthorEl = $('#book-author');
const bookTools = $('#book-tools');
let currentBook = '';

function bookInfo(title) {
  return (typeof BOOK_INFO !== 'undefined' && BOOK_INFO[title]) || null;
}

function bookLevelOf(title) {
  return Object.keys(BOOKS).find(lvl => BOOKS[lvl].some(b => b.title === title)) || '';
}

function openBook(title) {
  const info = bookInfo(title);
  const meta = ALL_BOOKS().find(b => b.title === title);
  if (!info || !meta) { showView('library'); return; }
  currentBook = title;
  const level = bookLevelOf(title);
  const data = isLoggedIn() ? getData() : defaultData();
  const has = (data.collection || []).includes(title);

  if (bookTitleEl) bookTitleEl.textContent = title;
  if (bookAuthorEl) bookAuthorEl.textContent = meta.author + ' · ' + level;
  if (bookTools) bookTools.innerHTML = `
    <a class="btn primary sm" href="${esc(info.pdf)}" target="_blank" rel="noopener">PDF aç</a>
    <button class="btn ghost sm join-book ${has ? 'joined' : ''}" type="button" data-collect="${esc(title)}">
      ${has ? 'Kolleksiýada' : 'Kolleksiýa goş'}
    </button>`;

  if (bookPage) bookPage.innerHTML = `
    <div class="book-side">
      <div class="book-cover book-cover-lg" aria-hidden="true">
        <span class="book-cover-title">${esc(meta.cover)}</span>
        <span class="book-cover-art">${motifSvg(meta.motif)}</span>
      </div>
      <dl class="book-meta">
        <div><dt>Dereje</dt><dd>${esc(level)}</dd></div>
        <div><dt>Awtor</dt><dd>${esc(meta.author)}</dd></div>
        <div><dt>PDF</dt><dd>${info.pages} sahypa</dd></div>
      </dl>
    </div>
    <div class="book-main">
      <p class="book-lead">${esc(info.lead)}</p>
      <section class="book-block">
        <h2>Mazmuny</h2>
        ${info.summary.map(p => `<p>${esc(p)}</p>`).join('')}
      </section>
      <section class="book-block">
        <h2>Esasy pikirler</h2>
        <ul class="book-points">${info.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
      </section>
      <section class="book-block">
        <h2>${esc(info.castLabel)}</h2>
        <ul class="book-points">${info.cast.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      </section>
      <section class="book-block">
        <h2>Peýdaly sözler</h2>
        <table class="book-words">
          <thead><tr><th scope="col">Iňlisçe</th><th scope="col">Türkmençe</th></tr></thead>
          <tbody>${info.words.map(w => `<tr><td>${esc(w.en)}</td><td>${esc(w.tk)}</td></tr>`).join('')}</tbody>
        </table>
      </section>
      <section class="book-block">
        <h2>Soraglar</h2>
        <ol class="book-asks">${info.ask.map(q => `<li>${esc(q)}</li>`).join('')}</ol>
      </section>
      <section class="book-block">
        <h2>PDF gollanma</h2>
        <p>${esc(title)} boýunça ${info.pages} sahypalyk okuw gollanmasy: mazmuny, esasy pikirler, söz baýlygy we soraglar.</p>
        <div class="form-foot">
          <a class="btn primary" href="${esc(info.pdf)}" target="_blank" rel="noopener">PDF aç</a>
        </div>
      </section>
    </div>`;

  showView('book');
}

/* «Özet» düwmesi: kitap karty, gözleg netijeleri we kitap sahypasy üçin umumy */
document.addEventListener('click', e => {
  const openBtn = e.target.closest('[data-open-book]');
  if (openBtn) openBook(openBtn.dataset.openBook);
});

/* Kolleksiýa: kartda-da, özet sahypasynda-da işleýär */
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-collect]');
  if (!btn) return;
  if (!isLoggedIn()) { showView('library'); return; }
  const title = btn.dataset.collect;
  let added = false;
  const local = apiState.mode !== 'server';
  mutate(d => {
    d.collection = d.collection || [];
    const i = d.collection.indexOf(title);
    if (i >= 0) { d.collection.splice(i, 1); if (local) d.xp = Math.max(0, d.xp - XP.collect); }
    else { d.collection.push(title); if (local) d.xp += XP.collect; added = true; }
  });
  renderBooks();
  if (currentBook && $('#view-book') && $('#view-book').classList.contains('active')) openBook(currentBook);
  if (!added) { toast('«' + title + '» kolleksiýadan aýryldy'); return; }
  if (local) { toast('«' + title + '» kolleksiýa goşuldy · +' + XP.collect + ' XP'); return; }
  xpComplete({ kind: 'collect', id: title }).then(res => {
    if (res && res.awarded) toast('«' + title + '» kolleksiýa goşuldy · +' + res.awarded + ' XP');
    else toast('«' + title + '» kolleksiýa goşuldy');
  });
});

/* ------------------------------------------------------------
   Synaglar — ýakynlaşýan synag tertibi, güvenlik kody bilen.
   Her synag öz sorag bankyndan 10 sorag alýar.
   ------------------------------------------------------------ */
let EXAM_BANKS = {
  english: [
    { q: 'Which word is the article?', options: ['a', 'the', 'is', 'are'], correct: 1 },
    { q: 'Choose the correct sentence.', options: ['I am a student.', 'I is a student.', 'I are a student.', 'I be a student.'], correct: 0 },
    { q: 'What is the plural of "child"?', options: ['childs', 'children', 'childes', 'childrens'], correct: 1 },
    { q: 'She ___ to school every day.', options: ['go', 'goes', 'going', 'gone'], correct: 1 },
    { q: 'Which word is a preposition?', options: ['quickly', 'in', 'and', 'she'], correct: 1 },
    { q: 'What is the past tense of "go"?', options: ['goed', 'gone', 'went', 'going'], correct: 2 },
    { q: 'We use "an" before…', options: ['a consonant sound', 'a vowel sound', 'a number', 'a plural noun'], correct: 1 },
    { q: 'Choose the correct question.', options: ['Where you live?', 'Where do you live?', 'Where you do live?', 'You live where?'], correct: 1 },
    { q: 'They ___ playing football now.', options: ['am', 'is', 'are', 'be'], correct: 2 },
    { q: 'A synonym of "happy" is…', options: ['sad', 'angry', 'glad', 'tired'], correct: 2 }
  ],
  math: [
    { q: '7 + 8 = ?', options: ['15', '14', '16', '17'], correct: 0 },
    { q: '12 × 4 = ?', options: ['44', '46', '48', '52'], correct: 2 },
    { q: '81 ÷ 9 = ?', options: ['7', '8', '9', '11'], correct: 2 },
    { q: '25 − 9 = ?', options: ['14', '16', '15', '18'], correct: 1 },
    { q: 'Haýsy san jübüt (even)?', options: ['17', '23', '34', '45'], correct: 2 },
    { q: 'Bir sagatda näçe minut bar?', options: ['45', '60', '30', '90'], correct: 1 },
    { q: '3² + 4 = ?', options: ['10', '12', '13', '14'], correct: 2 },
    { q: '80-iň 50 %-i näçe?', options: ['30', '35', '40', '45'], correct: 2 },
    { q: '4, 8, 12, 16, … nobatdaky san?', options: ['18', '20', '22', '24'], correct: 1 },
    { q: 'Üçburçlugyň burçlarynyň jemi näçe gradus?', options: ['180', '90', '270', '360'], correct: 0 }
  ],
  web: [
    { q: 'HTML-de sahypanyň ady haýsy elementde ýazylýar?', options: ['<title>', '<head>', '<h1>', '<meta>'], correct: 0 },
    { q: 'CSS-de zemin reňkini haýsy häsiýet berýär?', options: ['color', 'background-color', 'font-color', 'fill'], correct: 1 },
    { q: 'Haýsy teg sahypada sözbaşy döredýär?', options: ['<div>', '<span>', '<h1>', '<br>'], correct: 2 },
    { q: 'Baglanyşygy täze penjiredäki açýan häsiýet haýsy?', options: ['target="_blank"', 'rel="noopener"', 'href="#new"', 'open="new"'], correct: 0 },
    { q: 'Flex konteýneri haýsy häsiýet bilen döredilýär?', options: ['display: grid', 'display: flex', 'position: flex', 'align: flex'], correct: 1 },
    { q: 'Haýsy ýazgy dogry CSS-ä?', options: ['p { color: red; }', 'p = { color: red }', 'p(color: red)', 'p: color(red)'], correct: 0 },
    { q: 'JavaScript-de üýtgemez baha haýsy söz bilen yglan edilýär?', options: ['let', 'var', 'const', 'define'], correct: 2 },
    { q: 'Sahypanyň esasy mazmunynyň konteýneri haýsy teg bolýar?', options: ['<main>', '<body>', '<section>', '<article>'], correct: 0 },
    { q: 'Tekstiň ölçegini haýsy häsiýet belleýär?', options: ['text-width', 'font-size', 'text-size', 'size'], correct: 1 },
    { q: 'Elementiň içindäki boşlugy haýsy häsiýet artdyrýar?', options: ['margin', 'padding', 'border', 'outline'], correct: 1 }
  ],
  python: [
    { q: 'Ekrana çykarmak üçin haýsy funksiýa ulanylýar?', options: ['echo()', 'print()', 'console.log()', 'write()'], correct: 1 },
    { q: 'Bitin sanlaryň tipi haýsy?', options: ['int', 'num', 'integer', 'digit'], correct: 0 },
    { q: 'len("BILIM") näçe gaýtarýar?', options: ['4', '5', '6', '7'], correct: 1 },
    { q: 'Sanawyň (list) nähili ýazylýar?', options: ['(1, 2, 3)', '{1, 2, 3}', '[1, 2, 3]', '<1, 2, 3>'], correct: 2 },
    { q: 'Şertiň (if) dogry ýazgysy haýsy?', options: ['if x > 5:', 'if (x > 5) {', 'if x > 5 then', 'if x > 5 {'], correct: 0 },
    { q: 'Teswir (comment) haýsy nyşan bilen başlaýar?', options: ['//', '#', '/*', '--'], correct: 1 },
    { q: '"bilim".upper() näme gaýtarýar?', options: ['BILIM', 'bilim', 'Bilim', 'bILIM'], correct: 0 },
    { q: 'Haýsy söz Python-da açar söz däl?', options: ['def', 'class', 'fun', 'while'], correct: 2 },
    { q: '2 ** 3 näçe bolar?', options: ['6', '8', '9', '16'], correct: 1 },
    { q: 'Sanawyň elementleriniň sanyny haýsy funksiýa berýär?', options: ['size()', 'count()', 'len()', 'length()'], correct: 2 }
  ]
};

/* Ýakynlaşýan synaglar: her biriniň öz güvenlik kody bar (mugallym berýär) */
const EXAM_CATS = [
  { id: 'en', name: 'Iňlis dili' },
  { id: 'math', name: 'Matematika' },
  { id: 'web', name: 'Web design' },
  { id: 'py', name: 'Python' }
];

let EXAMS = [
  {
    id: 'ex-en-basic', cat: 'en', bank: 'english', code: '4821', motif: 'globe',
    title: 'English — Başlangyç synag', sub: 'Headway Beginner · modul 1–5',
    date: '5 Ýanwar, 2027', time: '10:00 – 10:30', room: 'Room 1', minutes: 20,
    lead: 'Başlangyç derejäniň esas grammatikasy: artikllar, işlik zamanlary we söz tertibi.',
    what: ['10 sorag · her soragda 4 jogapdan biri dogry', 'Dowamlylygy: 20 minut', 'Her dogry jogap: +10 XP']
  },
  {
    id: 'ex-math-mental', cat: 'math', bank: 'math', code: '7315', motif: 'bolt',
    title: 'Matematika — Mental hasap', sub: 'Arifmetik türgenleşik · 1-nji tapgyr',
    date: '7 Ýanwar, 2027', time: '11:00 – 11:20', room: 'Room 2', minutes: 15,
    lead: 'Goşmak, aýyrmak, köpeltmek we göterim hasaplary boýunça çalt pikir synagy.',
    what: ['10 sorag · san hasaplary', 'Dowamlylygy: 15 minut', 'Her dogry jogap: +10 XP']
  },
  {
    id: 'ex-web-basics', cat: 'web', bank: 'web', code: '2468', motif: 'bar',
    title: 'Web design — Esaslar', sub: 'HTML we CSS sintaksisi',
    date: '9 Ýanwar, 2027', time: '14:00 – 14:25', room: 'Room 3', minutes: 25,
    lead: 'HTML tegmekleri, CSS häsiýetleri we sahypa gurluşy boýunça esasy soraglar.',
    what: ['10 sorag · HTML/CSS', 'Dowamlylygy: 25 minut', 'Her dogry jogap: +10 XP']
  },
  {
    id: 'ex-py-start', cat: 'py', bank: 'python', code: '9034', motif: 'robot',
    title: 'Python — Başlangyç', sub: 'Sintaksis we esas düşünjeler',
    date: '12 Ýanwar, 2027', time: '09:30 – 09:55', room: 'Room 1', minutes: 25,
    lead: 'Python sintaksisi, üýtgeýänler, sanawlar we ýönekeý funksiýalar.',
    what: ['10 sorag · Python esaslary', 'Dowamlylygy: 25 minut', 'Her dogry jogap: +10 XP']
  }
];
const examById = id => EXAMS.find(e => e.id === id) || null;
const examBank = exam => (EXAM_BANKS[exam.bank] || []);
/* Sorag sany: server modunda dogry jogaplar gelmeýär — diňe `questionCount` bolýar */
const examCount = ex => {
  if (!ex) return 0;
  if (typeof ex.questionCount === 'number') return ex.questionCount;
  if (Array.isArray(ex.questions) && ex.questions.length) return ex.questions.length;
  return examBank(ex).length;
};
const examResults = () => (isLoggedIn() ? (getData().exams || {}) : {});

let quizBank = [];
let quizExamId = '';
let quizIndex = 0;
let quizScore = 0;
let quizLocked = false;
/* Server modundaky synag sessiýasy: {id, questions, ends, total} */
let quizAttempt = null;

function renderQuiz() {
  const card = $('#quiz-card');
  if (!card) return;
  quizLocked = false;
  const item = quizBank[quizIndex];
  if (!item) return;
  card.innerHTML = `
    <div class="quiz-progress">${quizIndex + 1} / ${quizBank.length}</div>
    <div class="quiz-bar"><span style="width:${Math.round(quizIndex / quizBank.length * 100)}%"></span></div>
    <h3>${esc(item.q)}</h3>
    <div class="quiz-options">
      ${item.options.map((opt, i) => `
        <button class="quiz-opt" type="button" data-index="${i}" style="animation-delay:${i * 50}ms">
          <span class="radio" aria-hidden="true"></span>${esc(opt)}
        </button>`).join('')}
    </div>
    <div class="quiz-foot">
      <span id="quiz-feedback" aria-live="polite"></span>
      <button class="btn primary" id="quiz-next" type="button">Dowam et</button>
    </div>
  `;
  const bar = card.querySelector('.quiz-bar span');
  if (bar) raf(() => { bar.style.width = Math.round((quizIndex + 1) / quizBank.length * 100) + '%'; });
}

async function renderQuizResult() {
  const card = $('#quiz-card');
  if (!card) return;
  const exam = examById(quizExamId);
  let total = quizBank.length;
  let score = quizScore;
  let gained = score * XP.quizPer;
  let best = 0;
  let serverMode = false;
  let review = null;

  if (apiState.mode === 'server' && quizAttempt) {
    /* Server mody: netije we XP diňe serwerden (dogaplar serwerde barlanýar) */
    serverMode = true;
    try {
      const fin = await api('/api/exams/attempt/' + quizAttempt.id + '/finish', { method: 'POST', body: {} });
      score = Number(fin.score || 0);
      total = Number(fin.total || total);
      gained = Number(fin.xp || 0);
      best = Number(fin.best || score);
      review = Array.isArray(fin.review) ? fin.review : null;
      if (remote.data) {
        remote.data.exams = remote.data.exams || {};
        remote.data.exams[quizExamId] = {
          best: best, last: score, plays: Number(fin.plays || 1), at: Date.now()
        };
        if (typeof fin.xpTotal === 'number') remote.data.xp = fin.xpTotal;
        remote.data.quiz = remote.data.quiz || { best: 0, last: 0, plays: 0 };
        remote.data.quiz.plays = (remote.data.quiz.plays || 0) + 1;
        remote.data.quiz.last = score;
        remote.data.quiz.best = Math.max(remote.data.quiz.best || 0, score);
      }
    } catch (err) {
      if (k_fb(card)) k_fb(card).textContent = (err && err.message) || '';
    }
    quizAttempt = null;
  } else {
    mutate(d => {
      d.exams = d.exams || {};
      const prev = d.exams[quizExamId] || { best: 0, last: 0, plays: 0 };
      d.exams[quizExamId] = {
        best: Math.max(prev.best || 0, score), last: score,
        plays: (prev.plays || 0) + 1, at: Date.now()
      };
      d.quiz = d.quiz || { best: 0, last: 0, plays: 0 };
      d.quiz.plays += 1;
      d.quiz.last = score;
      d.quiz.best = Math.max(d.quiz.best || 0, score);
      d.xp += gained;
      best = d.exams[quizExamId].best;
    });
  }

  const note = score >= 8
    ? 'Ajaýyp! Siz hakyky bilimdar!'
    : score >= 5
      ? 'Gowy! Has öňe gitmek üçin ýene synanyşyň.'
      : 'Başlangyç üçin gowy! Täzeden türgenleşiň.';

  card.innerHTML = `
    <div class="quiz-result">
      <span class="quiz-progress">Netije · ${esc(exam ? exam.title : 'Synag')}</span>
      <div class="score">${score} / ${total}</div>
      <p>${esc(note)}</p>
      <p>Iň gowy netije: ${best} / ${total} · +${gained} XP</p>
      ${review ? `<p class="quiz-review">${review.map(r => `<span class="${r.correct ? 'ok' : 'no'}">${r.i + 1}${r.correct ? ' ✓' : (r.answered ? ' ✗' : ' —')}</span>`).join(' ')}</p>` : ''}
      <div class="form-foot">
        <button class="btn primary" id="quiz-restart" type="button">Täzeden başla</button>
        <button class="btn ghost" type="button" data-goto="exams">Synaglar</button>
      </div>
    </div>
  `;

  const restart = $('#quiz-restart', card);
  if (restart) restart.addEventListener('click', () => {
    quizIndex = 0;
    quizScore = 0;
    if (serverMode) { quizAttempt = null; gateExam(quizExamId); return; }  // täze synag sessiýasy (kod bilen)
    renderQuiz();
  });
  if (serverMode && typeof renderHome === 'function') renderHome();
  renderExams();
}

function k_fb(card) {
  return card ? card.querySelector('#quiz-feedback') : null;
}

/* Synag soraglaryndaky basyşlar: jogap saýlamak we indiki sorag */
document.addEventListener('click', async e => {
  const opt = e.target.closest('#quiz-card .quiz-opt');
  const nextBtn = e.target.closest('#quiz-card #quiz-next');
  if (!opt && !nextBtn) return;

  if (opt && !quizLocked) {
    quizLocked = true;
    const item = quizBank[quizIndex];
    if (!item) return;
    const picked = Number(opt.dataset.index);
    const opts = $$('#quiz-card .quiz-opt');
    opts.forEach(o => o.classList.add('disabled'));
    const fb = $('#quiz-feedback');

    if (apiState.mode === 'server' && quizAttempt) {
      /* Server mody: jogap serwerde barlanýar (dogry indeks jogapdan soň gelýär) */
      try {
        const res = await api('/api/exams/attempt/' + quizAttempt.id + '/answer', {
          method: 'POST', body: { index: (item.i !== undefined ? item.i : quizIndex), option: picked }
        });
        if (res && res.saved) {
          /* Resmi synag: dogry jogap synag gutarýança görkezilmeýär */
          opt.classList.add('selected');
          if (fb) fb.textContent = 'Jogap ýazga alyndy';
          return;
        }
        const right = Number(res.correctIndex);
        if (opts[right]) opts[right].classList.add('correct');
        if (res.correct) {
          quizScore++;
          if (fb) fb.textContent = 'Dogry!';
        } else {
          opt.classList.add('wrong');
          if (fb) fb.textContent = 'Ýalňyş. Dogry jogap: ' + (item.options[right] || '');
        }
      } catch (err) {
        if (fb) fb.textContent = (err && err.message) || 'Jogap iberilmedi';
        opts.forEach(o => o.classList.remove('disabled'));
        opt.classList.remove('wrong');
        quizLocked = false;
      }
      return;
    }

    if (!item.correct && item.correct !== 0) return;
    opts[item.correct].classList.add('correct');
    if (picked === item.correct) {
      quizScore++;
      if (fb) fb.textContent = 'Dogry!';
    } else {
      opt.classList.add('wrong');
      if (fb) fb.textContent = 'Ýalňyş. Dogry jogap: ' + item.options[item.correct];
    }
    return;
  }

  if (nextBtn) {
    if (!quizLocked) { toast('Ilki bilen jogap saýlaň'); return; }
    quizIndex++;
    if (quizIndex >= quizBank.length) renderQuizResult();
    else renderQuiz();
  }
});

/* ---------- Synag sanawy (kitaphana ýaly: sekmeler + kartlar) ---------- */
const examTabs = $('#exam-tabs');
const examCards = $('#exam-cards');
const examProgress = $('#exam-progress');
const examPage = $('#exam-page');
const examTitleEl = $('#exam-title');
const examSubEl = $('#exam-sub');
const examTools = $('#exam-tools');
let examCat = 'all';
let currentExamId = '';

function renderExamTabs() {
  if (!examTabs) return;
  const res = examResults();
  const done = Object.keys(res).length;
  const rows = [{ id: 'all', label: 'Ähli', n: EXAMS.length }]
    .concat(EXAM_CATS.map(c => ({ id: c.id, label: c.name, n: EXAMS.filter(x => x.cat === c.id).length })))
    .concat([{ id: 'results', label: 'Netijelerim' + (done ? ' (' + done + ')' : ''), n: 0 }]);
  examTabs.innerHTML = rows.map(t => `
    <button class="tab ${t.id === examCat ? 'active' : ''}" type="button" role="tab"
      aria-selected="${t.id === examCat}" data-exam-cat="${esc(t.id)}">
      ${esc(t.label)}${t.n ? ` <span class="cat-n">${t.n}</span>` : ''}
    </button>`).join('');
}

function renderExams() {
  if (!examCards) return;
  renderExamTabs();
  const res = examResults();
  const list = examCat === 'results'
    ? EXAMS.filter(ex => res[ex.id])
    : (examCat === 'all' ? EXAMS : EXAMS.filter(ex => ex.cat === examCat));

  if (!list.length) {
    examCards.innerHTML = `<p class="empty-hint">${examCat === 'results'
      ? 'Heniz synag tabşyrylmady. Islän synagyňyzy saýlap başlaň.'
      : 'Bu bölümde ýakynlaşýan synag ýok.'}</p>`;
  } else {
    examCards.innerHTML = list.map((ex, i) => {
      const r = res[ex.id];
      const cat = EXAM_CATS.find(c => c.id === ex.cat);
      const total = examCount(ex);
      return `
        <article class="exam-card${r ? ' passed' : ''}" data-exam-card="${esc(ex.id)}" style="animation-delay:${i * 45}ms">
          <div class="exam-cover">
            <span class="exam-cover-art" aria-hidden="true">${motifSvg(ex.motif)}</span>
            <span class="exam-cover-date">${esc(ex.date)}</span>
          </div>
          <span class="exam-cat">${esc(cat ? cat.name : '')}</span>
          <h3>${esc(ex.title)}</h3>
          <p class="author">${esc(ex.sub)}</p>
          <p class="exam-meta">${esc(ex.time)} · ${esc(ex.room)} · ${total} sorag</p>
          ${r ? `<p class="exam-best">Iň gowy: ${r.best} / ${total} · ${r.plays} synanyşyk</p>` : ''}
          <div class="exam-actions">
            <button class="btn primary sm" type="button" data-exam-start="${esc(ex.id)}">Başla</button>
            <button class="btn ghost sm" type="button" data-open-exam="${esc(ex.id)}">Maglumat</button>
          </div>
        </article>`;
    }).join('');
  }

  if (examProgress) {
    const done = Object.keys(res).length;
    examProgress.textContent = done
      ? done + ' / ' + EXAMS.length + ' synag tabşyryldy · netijeler «Netijelerim» sekmesinde'
      : EXAMS.length + ' ýakynlaşýan synag · güvenlik kody mugallymdan alynýar';
  }
}

if (examTabs) {
  examTabs.addEventListener('click', e => {
    const tab = e.target.closest('[data-exam-cat]');
    if (!tab) return;
    examCat = tab.dataset.examCat;
    renderExams();
  });
}

/* ---------- Güvenlik kody derwezesi + synag sahypasy ---------- */
const examGate = { id: '', fails: 0, until: 0 };

function examCodeOk(exam, value) {
  const digits = String(value || '').replace(/\D+/g, '');
  return !!exam && digits === exam.code;
}

function gateExam(id) {
  const ex = examById(id);
  if (!ex) return;
  if (!isLoggedIn()) { showView('login'); return; }
  if (Date.now() < examGate.until) {
    toast('Köp synanyşyk boldy. ' + Math.ceil((examGate.until - Date.now()) / 1000) + ' sekuntdan soň synanyşyň');
    return;
  }
  examGate.id = id;
  openModal('Güvenlik kody — ' + ex.title, `
    <p>«${esc(ex.title)}» synagyna girmek üçin güvenlik koduny giriziň. Kod diňe mugallymdan alynýar — şeýdip diňe hakly okuwçylar synaga girýär.</p>
    <form id="exam-code-form" novalidate>
      <div class="field">
        <label for="exam-code">Güvenlik kody</label>
        <input id="exam-code" type="text" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="4 sanly kod" aria-describedby="err-exam-code">
        <p class="err" id="err-exam-code" aria-live="polite"></p>
      </div>
      <div class="form-foot">
        <button class="btn primary" type="submit">Barla we başla</button>
        <button class="btn ghost" type="button" id="exam-code-cancel">Ýatyr</button>
      </div>
    </form>`);
  const input = $('#exam-code');
  if (input && input.focus) input.focus();
}

function examCodeFail(errEl, input, msg) {
  examGate.fails += 1;
  if (examGate.fails >= 3) {
    examGate.fails = 0;
    examGate.until = Date.now() + 30000;
    closeModal();
    toast('Kod 3 gezek nädogry. 30 sekuntdan soň synanyşyň');
    return;
  }
  if (errEl) errEl.textContent = msg;
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.value = '';
    if (input.focus) input.focus();
  }
}

async function checkExamCode(e) {
  if (e) e.preventDefault();
  const ex = examById(examGate.id);
  if (!ex) { closeModal(); return; }
  const input = $('#exam-code');
  const errEl = $('#err-exam-code');
  const value = input ? input.value : '';
  if (apiState.mode === 'server') {
    /* Server mody: kod serverde barlanýar, soraglar (jogapsyz) şol ýerden gelýär */
    try {
      const res = await api('/api/exams/' + encodeURIComponent(ex.id) + '/start', {
        method: 'POST', body: { id: ex.id, code: value }
      });
      examGate.fails = 0;
      closeModal();
      toast('Kod dogry — synag başlaýar');
      quizAttempt = { id: res.attemptId, questions: res.questions || [], ends: res.ends, total: res.total || 0, mode: res.mode || 'formal' };
      openExam(ex.id, true);
    } catch (err) {
      if (err && err.status === 403) { examCodeFail(errEl, input, 'Güvenlik kody nädogry. Mugallymyňyzdan takykladyň.'); return; }
      if (errEl) errEl.textContent = (err && err.message) || 'Synag başlamady';
    }
    return;
  }
  if (examCodeOk(ex, value)) {
    examGate.fails = 0;
    closeModal();
    toast('Kod dogry — synag başlaýar');
    openExam(ex.id, true);
    return;
  }
  examCodeFail(errEl, input, 'Güvenlik kody nädogry. Mugallymyňyzdan takykladyň.');
}

if (modalBody) {
  modalBody.addEventListener('submit', e => {
    if (e.target && e.target.id === 'exam-code-form') checkExamCode(e);
  });
  modalBody.addEventListener('click', e => {
    if (e.target.closest('#exam-code-cancel')) closeModal();
  });
}

/* Synag kartyndaky basyşlar: «Başla» -> kod derwezesi, «Maglumat» -> sahypa */
document.addEventListener('click', e => {
  const startBtn = e.target.closest('[data-exam-start]');
  if (startBtn) { gateExam(startBtn.dataset.examStart); return; }
  const openBtn = e.target.closest('[data-open-exam]');
  if (openBtn) { openExam(openBtn.dataset.openExam); return; }
  const cardEl = e.target.closest('[data-exam-card]');
  if (cardEl) gateExam(cardEl.dataset.examCard);
});

function openExam(id, start) {
  const ex = examById(id);
  if (!ex) { showView('exams'); return; }
  currentExamId = id;
  const total = examCount(ex);
  const res = examResults()[id];
  const cat = EXAM_CATS.find(c => c.id === ex.cat);
  if (examTitleEl) examTitleEl.textContent = ex.title;
  if (examSubEl) examSubEl.textContent = [cat ? cat.name : '', ex.date, ex.time, ex.room].filter(Boolean).join(' · ');
  if (examTools) {
    examTools.innerHTML = res
      ? `<span class="pill">Iň gowy netije: ${res.best} / ${total}</span>`
      : '<span class="pill">Heniz tabşyrylmady</span>';
  }
  if (examPage) {
    examPage.innerHTML = `
      <aside class="book-side">
        <div class="exam-cover exam-cover-lg" aria-hidden="true">
          <span class="exam-cover-art">${motifSvg(ex.motif)}</span>
          <span class="exam-cover-date">${esc(ex.date)}</span>
        </div>
        <dl class="book-meta">
          <div><dt>Sene</dt><dd>${esc(ex.date)}</dd></div>
          <div><dt>Wagt</dt><dd>${esc(ex.time)}</dd></div>
          <div><dt>Ýer</dt><dd>${esc(ex.room)}</dd></div>
          <div><dt>Sorag</dt><dd>${total} sorag</dd></div>
          <div><dt>Dowamlylygy</dt><dd>${ex.minutes} minut</dd></div>
        </dl>
        <div class="card enroll-card" id="exam-start-card">
          <h3>Güvenlik kody</h3>
          <p>Synaga girmek üçin mugallymdan alnan kody giriziň. Dogry kod girizilenden soň soraglar açylýar.</p>
          <button class="btn primary sm" type="button" data-exam-start="${esc(ex.id)}">Synaga başla</button>
        </div>
      </aside>
      <div class="book-main">
        <p class="book-lead">${esc(ex.lead)}</p>
        <section class="book-block">
          <h2>Nämä garaşmaly</h2>
          <ul class="book-points">${(ex.what || []).map(w => `<li>${esc(w)}</li>`).join('')}</ul>
        </section>
        <section class="book-block" id="exam-run" hidden>
          <h2>Synag soraglary</h2>
          <div class="quiz" id="quiz-card"></div>
        </section>
      </div>`;
  }
  showView('exam');
  if (start) startExam(id);
}

function startExam(id) {
  const ex = examById(id);
  if (!ex) return;
  if (apiState.mode === 'server') {
    /* Server mody: soraglar diňe synag sessiýasyndan (attempt) gelýär */
    if (!quizAttempt || !Array.isArray(quizAttempt.questions) || !quizAttempt.questions.length) {
      toast('Ilki bilen güvenlik kodyny giriziň');
      gateExam(id);
      return;
    }
    quizBank = quizAttempt.questions.map((q, k) => ({
      q: q.q, options: q.options || [], i: (q.i !== undefined ? q.i : k)
    }));
  } else {
    quizBank = examBank(ex).slice();
    quizAttempt = null;
  }
  quizExamId = id;
  quizIndex = 0;
  quizScore = 0;
  const run = $('#exam-run');
  if (run) run.hidden = false;
  const startCard = $('#exam-start-card');
  if (startCard) startCard.hidden = true;
  renderQuiz();
  if (run && typeof run.scrollIntoView === 'function') {
    run.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
}

/* ------------------------------------------------------------
   Wideo sapaklar — hakyky oynatıjy + sapak sanawy
   ------------------------------------------------------------ */
let LESSONS = [
  { id: 'l1', title: 'A / The', sub: 'in English', webm: 'video/flower.webm', mp4: 'video/flower.mp4' },
  { id: 'l2', title: 'Prepositions', sub: 'in / on / at', mp4: 'video/friday.mp4' }
];
const lessonVideo = $('#lesson-video');
const lessonList = $('#lesson-list');
const lessonCards = $('#lesson-cards');
const playerWrap = $('#player-wrap');
const playerBack = $('#player-back');
let playerOpen = false;
const lessonTitle = $('#lesson-title');
const lessonSub = $('#lesson-sub');
const lessonState = $('#lesson-state');
const videoProgress = $('#video-progress');
let currentLessonId = LESSONS[0].id;
let videoSaveTick = 0;

const lessonById = id => LESSONS.find(l => l.id === id) || LESSONS[0];

const fmtTime = sec => {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  return Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
};

function lessonData(id) {
  const d = isLoggedIn() ? getData() : defaultData();
  return (d.video && d.video[id]) || { pos: 0, done: false };
}

function posterFor(lesson) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">' +
    '<rect width="640" height="360" fill="#ebebeb"/>' +
    '<rect x="24" y="24" width="592" height="312" rx="14" fill="none" stroke="#111111" stroke-width="3"/>' +
    '<text x="56" y="196" font-family="system-ui,sans-serif" font-size="82" font-weight="700" fill="#111111">' + esc(lesson.title) + '</text>' +
    '<text x="56" y="250" font-family="system-ui,sans-serif" font-size="32" fill="#4c4c4c">' + esc(lesson.sub) + '</text>' +
    '<circle cx="556" cy="288" r="26" fill="none" stroke="#0a3bd1" stroke-width="4"/>' +
    '<path d="M546 276l18 12-18 12z" fill="#0a3bd1"/></svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function renderLessons() {
  const d = isLoggedIn() ? getData() : defaultData();
  const stOf = l => ((d.video || {})[l.id] || {});

  /* Kitaphana ýaly kart sanawy */
  if (lessonCards) {
    lessonCards.innerHTML = LESSONS.map((l, i) => {
      const st = stOf(l);
      return `
        <article class="lesson-card" style="animation-delay:${i * 45}ms">
          <div class="lesson-cover">
            <img src="${posterFor(l)}" alt="" width="640" height="360" loading="lazy">
            ${st.done ? '<span class="done-badge">Gutardy</span>' : ''}
          </div>
          <h3>${esc(l.title)}</h3>
          <p class="author">${esc(l.sub)} · wideo sapak</p>
          <div class="book-actions">
            <button class="btn primary sm" type="button" data-lesson="${l.id}">Oýnat</button>
          </div>
        </article>`;
    }).join('');
  }

  /* Pleýeriň gapdalyndaky sanaw */
  if (lessonList) {
    lessonList.innerHTML = LESSONS.map(l => {
      const st = stOf(l);
      const active = l.id === currentLessonId;
      return `
        <button class="lesson ${active ? 'active' : ''}" type="button" data-lesson="${l.id}" aria-pressed="${active}">
          <span class="lesson-thumb" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5 18 12 8 18.5z"/></svg></span>
          <span><b>${esc(l.title)}</b><small>${esc(l.sub)}</small></span>
          ${st.done ? '<span class="done-badge">Gutardy</span>' : ''}
        </button>`;
    }).join('');
  }

  if (videoProgress) {
    const doneCount = LESSONS.filter(l => stOf(l).done).length;
    videoProgress.textContent = isLoggedIn()
      ? doneCount + ' / ' + LESSONS.length + ' sapak gutardy · birine basyp wideo açyň'
      : 'Ösüşi saklamak üçin giriş ediň.';
  }
}

function updateLessonState() {
  if (!lessonState) return;
  const st = lessonData(currentLessonId);
  const cur = lessonVideo && Number.isFinite(lessonVideo.currentTime) ? lessonVideo.currentTime : (st.pos || 0);
  const dur = lessonVideo && Number.isFinite(lessonVideo.duration) ? lessonVideo.duration : 0;
  const label = st.done ? 'Gutardy' : (cur > 1 ? 'Kaldygyn ýerden' : 'Başlamadyk');
  lessonState.textContent = label + ' · ' + fmtTime(cur) + (dur ? ' / ' + fmtTime(dur) : '');
}

function saveVideoProgress() {
  if (!isLoggedIn() || !lessonVideo) return;
  const pos = Number(lessonVideo.currentTime) || 0;
  mutate(d => {
    d.video = d.video || {};
    d.video[currentLessonId] = Object.assign({ done: false }, d.video[currentLessonId], { pos });
    d.videoCurrent = currentLessonId;
  }, false);
}

function finishLesson() {
  let first = false;
  const local = apiState.mode !== 'server';
  mutate(d => {
    d.video = d.video || {};
    const prev = d.video[currentLessonId] || { done: false };
    d.video[currentLessonId] = { pos: lessonVideo ? (lessonVideo.duration || 0) : 0, done: true };
    if (!prev.done && local) { d.xp += XP.video; first = true; }
  }, false);
  renderHome(); renderMyCourses(); renderCourses();
  renderLessons(); updateLessonState();
  if (local) { toast(first ? 'Sapak gutardy · +' + XP.video + ' XP' : 'Sapak gutardy'); return; }
  const sid = xpSessions.lessonId === currentLessonId ? xpSessions.lesson : '';
  const watched = Math.round(lessonVideo ? (lessonVideo.currentTime || 0) : 0);
  xpComplete({ kind: 'video', id: currentLessonId, sid, watched }).then(res => {
    if (res && res.awarded) toast('Sapak gutardy · +' + res.awarded + ' XP');
    else if (res && res.error) toast('Sapak gutardy · ' + res.error);
    else toast('Sapak gutardy');
  });
}

function loadLesson(id, autoplay) {
  const lesson = lessonById(id);
  currentLessonId = lesson.id;
  if (apiState.mode === 'server') {
    xpStart('lesson', lesson.id).then(sid => { xpSessions.lesson = sid; xpSessions.lessonId = lesson.id; });
  }
  if (lessonTitle) lessonTitle.textContent = lesson.title;
  if (lessonSub) lessonSub.textContent = lesson.sub;

  if (lessonVideo) {
    lessonVideo.setAttribute('poster', posterFor(lesson));
    while (lessonVideo.firstChild) lessonVideo.removeChild(lessonVideo.firstChild);
    const sources = lesson.webm
      ? [[lesson.webm, 'video/webm'], [lesson.mp4, 'video/mp4']]
      : [[lesson.mp4, 'video/mp4']];
    sources.forEach(pair => {
      const el = document.createElement('source');
      el.setAttribute('src', pair[0]);
      el.setAttribute('type', pair[1]);
      lessonVideo.appendChild(el);
    });
    if (typeof lessonVideo.load === 'function') lessonVideo.load();

    const st = lessonData(lesson.id);
    if (st.pos && typeof lessonVideo.addEventListener === 'function') {
      lessonVideo.addEventListener('loadedmetadata', function seek() {
        try { lessonVideo.currentTime = Math.min(st.pos, lessonVideo.duration || st.pos); } catch (e) { /* yok */ }
      }, { once: true });
    }
    if (autoplay && typeof lessonVideo.play === 'function') {
      const p = lessonVideo.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  updateLessonState();
  renderLessons();
}

/* Kartdan wideo açmak: sahypa boýunça ýekeje pleýer */
function openLesson(id, autoplay) {
  playerOpen = true;
  if (playerWrap) playerWrap.hidden = false;
  if (lessonCards) lessonCards.hidden = true;
  loadLesson(id, autoplay !== false);
}

function closeLesson() {
  if (!playerOpen) return;
  if (lessonVideo && typeof lessonVideo.pause === 'function') {
    try { lessonVideo.pause(); } catch (e) { /* yok */ }
  }
  saveVideoProgress();
  playerOpen = false;
  if (playerWrap) playerWrap.hidden = true;
  if (lessonCards) lessonCards.hidden = false;
  renderLessons();
}

/* Başda wideo açylmaýar: diňe kart sanawy görkezilýär */
function initVideo() {
  playerOpen = false;
  if (playerWrap) playerWrap.hidden = true;
  if (lessonCards) lessonCards.hidden = false;
  renderLessons();
}

if (lessonCards) {
  lessonCards.addEventListener('click', e => {
    const btn = e.target.closest('[data-lesson]');
    if (!btn) return;
    openLesson(btn.dataset.lesson, true);
  });
}

if (playerBack) playerBack.addEventListener('click', closeLesson);

if (lessonList) {
  lessonList.addEventListener('click', e => {
    const btn = e.target.closest('[data-lesson]');
    if (!btn) return;
    const id = btn.dataset.lesson;
    if (id === currentLessonId) {
      if (lessonVideo && typeof lessonVideo.play === 'function') {
        const p = lessonVideo.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      return;
    }
    saveVideoProgress();
    loadLesson(id, true);
    toast('«' + lessonById(id).title + '» sapagy saýlandy');
  });
}

if (lessonVideo) {
  lessonVideo.addEventListener('timeupdate', () => {
    videoSaveTick++;
    if (videoSaveTick % 25 === 0) saveVideoProgress();
    updateLessonState();
  });
  lessonVideo.addEventListener('pause', saveVideoProgress);
  lessonVideo.addEventListener('ended', finishLesson);
  lessonVideo.addEventListener('loadedmetadata', updateLessonState);
}

/* ------------------------------------------------------------
   AI Kömekçi — sohbet kişi başına saklanýar
   ------------------------------------------------------------ */
const aiMsgs = $('#ai-msgs');
const aiForm = $('#ai-form');
const aiText = $('#ai-text');
const BOT_AVA = '<span class="bot-ava" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="8" width="14" height="11" rx="3.5"/><path d="M12 4.5V8M9 13h.01M15 13h.01M9.5 16.2h5"/></svg></span>';
const AI_GREETING = { from: 'bot', text: 'Salam! Meniň adym Bilim AI. Kurslar, kitaplar, synaglar ýa-da karta barada sorap bilersiňiz.' };

let aiHistory = [];
let aiTyping = false;

function loadAi() {
  const d = isLoggedIn() ? getData() : null;
  aiHistory = d && Array.isArray(d.ai) && d.ai.length ? d.ai.slice() : [AI_GREETING];
  aiTyping = false;
  renderAi();
}

function saveAi() {
  if (!isLoggedIn()) return;
  mutate(d => { d.ai = aiHistory.slice(-60); }, false);
}

function renderAi() {
  if (!aiMsgs) return;
  const rows = aiHistory.map(m => (
    m.from === 'bot'
      ? '<div class="msg bot">' + BOT_AVA + '<div class="bubble">' + esc(m.text) + '</div></div>'
      : '<div class="msg user"><div class="bubble">' + esc(m.text) + '</div></div>'
  ));
  if (aiTyping) {
    rows.push('<div class="msg bot" data-typing="1">' + BOT_AVA +
      '<div class="bubble typing" aria-label="Ýazýar"><i></i><i></i><i></i></div></div>');
  }
  aiMsgs.innerHTML = rows.join('');
  aiMsgs.scrollTop = aiMsgs.scrollHeight;
}

/* Portal maglumatlary: AI şu maglumatlara daýanyp jogap berýär */
function aiContext() {
  const lines = [];
  lines.push('Kurslar (' + allCourses().length + ' sany):');
  allCourses().forEach(c => {
    lines.push('- ' + c.title + ' ' + c.sub + ' · ' + (c.catName || 'Mugallym kursy') + ' · ' +
      c.level + ' · ' + c.modules + ' modul' + (c.lead ? ' · ' + c.lead : ''));
  });
  lines.push('Kitaplar (' + ALL_BOOKS().length + ' sany, hersi üçin özet we PDF bar):');
  Object.keys(BOOKS).forEach(level => BOOKS[level].forEach(b => {
    const info = bookInfo(b.title);
    lines.push('- ' + b.title + ' — ' + b.author + ' · ' + level + (info ? ' · ' + info.lead : ''));
  }));
  lines.push('Wideo sapaklar: ' + LESSONS.map(l => l.title + ' (' + l.sub + ')').join('; '));
  lines.push('Synaglar (güvenlik kody bilen): ' + EXAMS.map(ex => ex.title + ' — ' + ex.date + ', ' + examCount(ex) + ' sorag').join('; ') + '. Her dogry jogap +' + XP.quizPer + ' XP.');
  lines.push('Çat otaglary: ' + ROOMS.map(r => r.name + ' (' + r.members + ' agza)').join(', '));
  lines.push('Çäreler: ' + allEvents().map(ev => ev.title + ' — ' + ev.date).join('; '));
  lines.push('Kiçi oýunlar: ' + GAMES.map(g => g.name + (g.play ? '' : ' (ýapyk)')).join(', '));
  lines.push('Karta: 3 gat, Room 1–4. Synplar: ' + CLASS_OPTIONS.map(c => c.name + ' ' + c.time).join('; '));
  lines.push('XP: kursa ýazylmak +' + XP.enroll + ', modul +' + XP.module + ', kitap +' + XP.collect +
    ', synag dogry jogap +' + XP.quizPer + ', wideo +' + XP.video + ', otag +' + XP.room +
    ', çäre +' + XP.event + ', hafiza oýny +' + XP.memory + ', mental arifmetik +' + XP.math + '.');
  return lines.join('\n');
}

/* AI elýetmez wagty ulanylýan ýerli taýýar jogaplar */
function aiReply(text) {
  const t = text.toLowerCase();
  if (t.includes('salam') || t.includes('hello') || t.includes('helo')) return 'Salam! Men Bilim AI. Kurslar, kitaplar, synaglar ýa-da karta barada sorap bilersiňiz.';
  if (t.includes('kurs')) return 'Portalda ' + allCourses().length + ' kurs bar: Iňlis dili (Headway we English File — 6 dereje), Rus dili (Дорого в Россию, Русский сувенир — 3 dereje), Hytaý dili (HSK 1–3), Web design we Python programming. «Kurslar» ekranyndan kategoriýa saýlap bilersiňiz.';
  if (t.includes('kitap') || t.includes('kitaphana')) return 'Kitaphanada 4 derejede 16 kitap bar. Her kitabyň özeti we 2 sahypalyk PDF gollanmasy bar; «Özet» düwmesi bilen açylýar.';
  if (t.includes('synag') || t.includes('test') || t.includes('quiz')) return 'Synaglar ekranynda 10 soraglyk test bar. Her dogry jogap +' + XP.quizPer + ' XP berýär.';
  if (t.includes('karta') || t.includes('otag') || t.includes('room')) return 'Karta ekranynda 3 gat we 4 oda bar. Gat saýlasaňyz, pin şol oda geçýär.';
  if (t.includes('python')) return '«Python programming» kursy 8 moduldan ybarat: sintaksis, sikllar, funksiýalar, sanawlar, faýllar we OOP esaslary. Derejesi — Orta.';
  if (t.includes('rus')) return 'Rus dili boýunça 2 kurs bar: «Дорого в Россию» we «Русский сувенир»; hersiniň 3 derejesi (Başlangyç, Orta, Ýokary) bar.';
  if (t.includes('hytaý') || t.includes('hsk') || t.includes('chinese')) return 'Hytaý dili boýunça HSK 1, HSK 2 we HSK 3 kurslary bar (Başlangyç → Ýokary).';
  if (t.includes('xp') || t.includes('bal')) return 'XP: kursa ýazylmak +' + XP.enroll + ', modul +' + XP.module + ', kitap +' + XP.collect + ', synag dogry jogap +' + XP.quizPer + ', wideo +' + XP.video + ', otag +' + XP.room + ', çäre +' + XP.event + ', hafiza +' + XP.memory + '.';
  return 'AI serwerine häzir baglanyp bolmady, ýerli jogap berýärin. Kurs, kitap, synag ýa-da karta barada anyk sorasaňyz, has takyk jogap bererin.';
}

let aiBusy = false;

async function askAi(text) {
  const clean = String(text || '').trim();
  if (!clean || aiBusy) return;
  aiHistory.push({ from: 'user', text: clean });
  aiTyping = true;
  aiBusy = true;
  renderAi();
  saveAi();

  let answer = '';
  let failed = false;

  if (apiState.mode === 'server') {
    try {
      const res = await api('/api/ai', {
        method: 'POST',
        timeout: 70000,
        body: {
          context: aiContext(),
          messages: aiHistory.slice(-10).map(m => ({
            role: m.from === 'user' ? 'user' : 'assistant',
            content: m.text
          }))
        }
      });
      answer = (res && res.reply) ? String(res.reply) : '';
      if (!answer) failed = true;
    } catch (err) {
      failed = true;
      if (err && err.status === 429) toast((err && err.message) || 'Kän sorag iberdiňiz');
    }
  }

  if (!answer) {
    /* AI elýetmez (serwer ýok ýa-da hyzmat öçük): ýerli taýýar jogap */
    await new Promise(resolve => setTimeout(resolve, 400));
    answer = aiReply(clean);
    if (failed && apiState.mode === 'server') toast('AI serweri jogap bermedi — ýerli jogap');
  }

  aiHistory.push({ from: 'bot', text: answer });
  aiTyping = false;
  aiBusy = false;
  renderAi();
  saveAi();
}

if (aiForm) {
  aiForm.addEventListener('submit', e => {
    e.preventDefault();
    const text = aiText.value.trim();
    if (!text) return;
    aiText.value = '';
    askAi(text);
  });
}
$$('[data-ask]').forEach(b => b.addEventListener('click', () => askAi(b.dataset.ask)));

/* ------------------------------------------------------------
   Çat otagları — goşulmak + otag içi hatlar
   ------------------------------------------------------------ */
const ROOMS = [
  { name: 'Elementary Group', members: 134, ini: 'EG' },
  { name: 'English Lovers', members: 98, ini: 'EL' },
  { name: 'Math Champions', members: 67, ini: 'MC' },
  { name: 'General Chat', members: 203, ini: 'GC' }
];
const roomList = $('#room-list');

function renderRooms() {
  if (!roomList) return;
  const d = isLoggedIn() ? getData() : defaultData();
  const server = apiState.mode === 'server' && remote.rooms.length;

  const rows = server
    ? remote.rooms.map(r => {
        const base = ROOMS.find(x => x.name === r.name) || { ini: String(r.name).slice(0, 2).toUpperCase() };
        return { name: r.name, members: r.members, joined: r.joined, online: r.online || 0, ini: base.ini, count: 0 };
      })
    : ROOMS.map(r => ({
        name: r.name,
        members: r.members,
        joined: (d.rooms || []).includes(r.name),
        online: 0,
        ini: r.ini,
        count: ((d.chats || {})[r.name] || []).length
      }));

  roomList.innerHTML = rows.map(r => `
      <div class="chat-room" data-room="${esc(r.name)}">
        <span class="room-ava" aria-hidden="true" translate="no">${r.ini}</span>
        <div class="room-info">
          <strong>${esc(r.name)}</strong>
          <span>${r.members} agza${r.online ? ' · ' + r.online + ' onlaýn' : ''}${r.count ? ' · ' + r.count + ' hat' : ''}</span>
        </div>
        ${r.joined
          ? `<button class="btn ghost sm" type="button" data-open-room="${esc(r.name)}">Aç</button>
             <button class="btn ghost sm" type="button" data-leave-room="${esc(r.name)}">Çyk</button>`
          : `<button class="btn ghost sm" type="button" data-join-room="${esc(r.name)}">Goşul</button>`}
      </div>`).join('');
}

/* ---------- Otag — sidebar-syz tam sahypa ---------- */
const roomTitleEl = $('#room-title');
const roomSubEl = $('#room-sub');
const roomAvaEl = $('#room-ava');

function roomMeta(name) {
  const base = ROOMS.find(x => x.name === name) || { ini: String(name).slice(0, 2).toUpperCase() };
  let members = base.members || 0;
  let online = 0;
  if (apiState.mode === 'server') {
    const r = (remote.rooms || []).find(x => x.name === name);
    if (r) { members = r.members || members; online = r.online || 0; }
  }
  return { ini: base.ini, members, online };
}

/* Ýerli modda hatlary çekmek (server modda WebSocket işleýär) */
function renderRoomLocal(room) {
  const presence = $('#chat-presence');
  if (presence) presence.textContent = 'Ýerli mod: hatlar diňe şu enjamda saklanýar';
  const d = getData();
  const lines = (d.chats || {})[room] || [];
  renderChatLog(lines);
}

function openChat(room) {
  chat.room = room;
  const meta = roomMeta(room);
  if (roomTitleEl) roomTitleEl.textContent = room;
  if (roomAvaEl) roomAvaEl.textContent = meta.ini;
  if (roomSubEl) roomSubEl.textContent = meta.members + ' agza' + (meta.online ? ' · ' + meta.online + ' onlaýn' : '');
  const input = $('#chat-text');
  if (input) input.value = '';
  clearReply();
  closeChatPanel();
  cancelRecording();
  showView('room');

  if (apiState.mode === 'server') {
    chat.messages = [];
    chat.online = 0;
    chat.names = [];
    renderChatParts();
    wsConnect(room);
  } else {
    renderRoomLocal(room);
  }
  bindChatForm();
}

/* Otagdan çykylanda janly baglanyşygy ýap */
function closeRoom() {
  if (!chat.room) return;
  cancelRecording();
  closeChatPanel();
  clearReply();
  wsClose();
  chat.room = null;
}

if (roomList) {
  roomList.addEventListener('click', async e => {
    const joinBtn = e.target.closest('[data-join-room]');
    const leaveBtn = e.target.closest('[data-leave-room]');
    const openBtn = e.target.closest('[data-open-room]');

    if (joinBtn) {
      const name = joinBtn.dataset.joinRoom;
      if (apiState.mode === 'server') {
        try {
          await api('/api/rooms/join', { method: 'POST', body: { room: name } });
          remote.rooms = (await api('/api/rooms')).rooms || [];
        } catch (err) { toast('Otag üýtgemedi'); return; }
        renderRooms();
        toast('«' + name + '» otagyna goşuldyňyz');
        xpComplete({ kind: 'room', id: name });
        return;
      }
      mutate(d => { if (!d.rooms.includes(name)) { d.rooms.push(name); d.xp += XP.room; } }, false);
      renderRooms(); renderHome();
      toast('«' + name + '» otagyna goşuldyňyz · +' + XP.room + ' XP');
      return;
    }
    if (leaveBtn) {
      const name = leaveBtn.dataset.leaveRoom;
      if (apiState.mode === 'server') {
        try {
          await api('/api/rooms/leave', { method: 'POST', body: { room: name } });
          remote.rooms = (await api('/api/rooms')).rooms || [];
        } catch (err) { toast('Otag üýtgemedi'); return; }
        renderRooms();
        toast('«' + name + '» otagyndan çykdyňyz');
        return;
      }
      mutate(d => {
        const i = d.rooms.indexOf(name);
        if (i >= 0) { d.rooms.splice(i, 1); d.xp = Math.max(0, d.xp - XP.room); }
      }, false);
      renderRooms(); renderHome();
      toast('«' + name + '» otagyndan çykdyňyz');
      return;
    }
    if (openBtn) openChat(openBtn.dataset.openRoom);
  });
}

const addRoom = $('#add-room');
if (addRoom) addRoom.addEventListener('click', () => toast('Täze otag döretmek tiz ýakynda elýeterli bolar'));

/* ------------------------------------------------------------
   Okuw merkeziniň kartasy
   ------------------------------------------------------------ */
const FLOORS = {
  '1': { room: 'Room 1', subject: 'English', time: '09:00 - 10:20', pos: 'pos-a' },
  '2': { room: 'Room 2', subject: 'Math', time: '10:30 - 11:50', pos: 'pos-b' },
  '3': { room: 'Room 3', subject: 'Kimya', time: '12:00 - 13:20', pos: 'pos-c' }
};
const floorsEl = $('#floors');
const pinWrap = $('#pin-wrap');

if (floorsEl) {
  floorsEl.addEventListener('click', e => {
    const btn = e.target.closest('.floor');
    if (!btn) return;
    $$('.floor', floorsEl).forEach(b => {
      const active = b === btn;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    const f = FLOORS[btn.dataset.floor];
    if (!f) return;
    $('#pin-room').textContent = f.room;
    $('#pin-subject').textContent = f.subject;
    $('#pin-time').textContent = f.time;
    pinWrap.classList.remove('pos-a', 'pos-b', 'pos-c');
    pinWrap.classList.add(f.pos);
  });
}

/* ------------------------------------------------------------
   Kiçi oýunlar — Hafiza oýny oýnalyp bilner
   ------------------------------------------------------------ */
let GAMES = [
  { name: 'Hafiza oýny', play: 'memory', svg: '<rect x="5" y="8" width="14" height="18" rx="3"/><rect x="13" y="6" width="14" height="18" rx="3"/>' },
  { name: 'Sudoku', play: null, svg: '<rect x="4" y="4" width="24" height="24" rx="4"/><path d="M12 4v24M20 4v24M4 12h24M4 20h24"/>' },
  { name: 'Rubik Küp', play: null, svg: '<path d="M16 4l10 6v12l-10 6-10-6V10z"/><path d="M16 4v12M6 10l10 6 10-6M16 16v12"/>' },
  { name: 'Satranç', play: null, svg: '<path d="M11 26h10M12 22h8l-1-4h-6z"/><path d="M13 18c-1-4 1-6 3-6s4 2 3 6"/><circle cx="16" cy="8" r="3"/>' },
  { name: 'Mental Arifmetik', play: 'math', svg: '<rect x="6" y="5" width="20" height="22" rx="4"/><path d="M11 11h10M11 16h4M19 16h2M11 21h10"/>' },
  { name: 'Puzzle', play: null, svg: '<path d="M6 10h6V6a2 2 0 1 1 4 0v4h6v6h-4a2 2 0 1 0 0 4h4v6H6z"/>' }
];
const gameGrid = $('#game-grid');

function renderGames() {
  if (!gameGrid) return;
  gameGrid.innerHTML = GAMES.map(g => `
    <button class="game-card" type="button" data-game="${esc(g.name)}" ${g.play ? `data-play="${g.play}"` : 'disabled'}>
      <span class="game-ico" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none">${g.svg}</svg></span>
      <span class="name">${esc(g.name)}</span>
      ${g.play ? '' : '<span class="badge-off">Wagtlaýyn ýapyk</span>'}
    </button>
  `).join('');
}

const MEM_KEYS = ['star', 'bolt', 'leaf', 'globe'];
let mem = null;

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newMemory() {
  const deck = shuffle(MEM_KEYS.concat(MEM_KEYS)).map((key, i) => ({ id: i, key, open: false, matched: false }));
  mem = { deck, first: null, lock: false, moves: 0, won: false };
}

function renderMemory() {
  if (!mem) return;
  const d = isLoggedIn() ? getData() : defaultData();
  const best = d.memory.best;
  openModal('Hafiza oýny', `
    <p>Jübütleri tapyň · hereket: <b data-moves>${mem.moves}</b>${best != null ? ' · iň gowy: ' + best : ''}</p>
    <div class="memory-grid">
      ${mem.deck.map(c => `
        <button class="memory-card ${c.open ? 'open' : ''} ${c.matched ? 'matched' : ''}" type="button"
                data-mem="${c.id}" ${c.matched ? 'disabled' : ''} aria-label="${c.open || c.matched ? c.key : ' ýapyk kart'}">
          ${c.open || c.matched ? motifSvg(c.key) : ''}
        </button>`).join('')}
    </div>
    ${mem.won ? '<p><b>Uttuňyz!</b> Hereket: ' + mem.moves + ' · +' + XP.memory + ' XP</p>' : ''}
    <div class="form-foot"><button class="btn ghost sm" type="button" id="mem-restart">Täzeden oýna</button></div>`);
}

function openMemory() {
  newMemory();
  renderMemory();
  if (apiState.mode === 'server') xpStart('memory').then(sid => { xpSessions.memory = sid; });
}

function memWin() {
  mem.won = true;
  const local = apiState.mode !== 'server';
  mutate(d => {
    d.memory.best = d.memory.best == null ? mem.moves : Math.min(d.memory.best, mem.moves);
    if (local) d.xp += XP.memory;
  });
  renderMemory();
  if (local) { toast('Hafiza oýny utdum · +' + XP.memory + ' XP'); return; }
  xpComplete({ kind: 'memory', moves: mem.moves, sid: xpSessions.memory }).then(res => {
    xpSessions.memory = '';
    if (res && res.awarded) toast('Hafiza oýny utdum · +' + res.awarded + ' XP');
    else if (res && res.error) toast('Hafiza oýny utdum · ' + res.error);
    else toast('Hafiza oýny utdum');
  });
}

function memClick(id) {
  if (!mem || mem.lock || mem.won) return;
  const card = mem.deck[id];
  if (!card || card.open || card.matched) return;

  card.open = true;

  if (mem.first == null) {
    mem.first = id;
    renderMemory();
    return;
  }

  mem.moves++;
  const other = mem.deck[mem.first];
  if (other.key === card.key) {
    other.matched = true;
    card.matched = true;
    mem.first = null;
    renderMemory();
    if (mem.deck.every(c => c.matched)) memWin();
    return;
  }

  mem.lock = true;
  renderMemory();
  setTimeout(() => {
    other.open = false;
    card.open = false;
    mem.first = null;
    mem.lock = false;
    renderMemory();
  }, 650);
}

if (gameGrid) {
  gameGrid.addEventListener('click', e => {
    const card = e.target.closest('.game-card');
    if (!card || card.disabled) return;
    if (card.dataset.play === 'memory') openMemory();
    if (card.dataset.play === 'math') openMath();
  });
}

if (modalBody) {
  modalBody.addEventListener('click', e => {
    const cardEl = e.target.closest('[data-mem]');
    if (cardEl) { memClick(Number(cardEl.dataset.mem)); return; }
    if (e.target.closest('#mem-restart')) openMemory();
    const mathEl = e.target.closest('[data-math]');
    if (mathEl) { mathAnswer(Number(mathEl.dataset.math)); return; }
    if (e.target.closest('#math-restart')) openMath();
  });
}

/* ------------------------------------------------------------
   Mental arifmetik
   ------------------------------------------------------------ */
let mathGame = null;

function nextMathQuestion() {
  const ops = ['+', '-', '×'];
  const op = ops[Math.floor(Math.random() * ops.length)];
  const a = 2 + Math.floor(Math.random() * 18);
  const b = 2 + Math.floor(Math.random() * 18);
  const answer = op === '+' ? a + b : op === '-' ? a - b : a * b;
  const options = new Set([answer]);
  const deltas = [-3, -2, -1, 1, 2, 3, 5];
  let guard = 0;
  while (options.size < 4 && guard++ < 40) {
    const d = deltas[Math.floor(Math.random() * deltas.length)];
    options.add(op === '×' ? answer + d * b : answer + d);
  }
  mathGame.q = { a, b, op, answer, options: shuffle([...options]) };
}

function renderMath() {
  const g = mathGame;
  const d = isLoggedIn() ? getData() : defaultData();
  const best = (d.math && d.math.best) || 0;
  openModal('Mental arifmetik', `
    <p>Sorag: <b>${g.round + 1} / ${g.total}</b> · dogry: <b>${g.score}</b>${best ? ' · iň gowy: ' + best : ''}</p>
    <p class="math-q">${g.q.a} ${g.q.op} ${g.q.b} = ?</p>
    <div class="math-opts">
      ${g.q.options.map(v => `<button class="math-opt" type="button" data-math="${v}">${v}</button>`).join('')}
    </div>
    <p class="empty-hint" id="math-state" aria-live="polite"></p>
    <div class="form-foot"><button class="btn ghost sm" type="button" id="math-restart">Täzeden</button></div>`);
}

function openMath() {
  mathGame = { round: 0, total: 10, score: 0, locked: false, q: null };
  nextMathQuestion();
  renderMath();
  if (apiState.mode === 'server') xpStart('math').then(sid => { xpSessions.math = sid; });
}

function mathAnswer(value) {
  const g = mathGame;
  if (!g || g.locked || !g.q) return;
  g.locked = true;
  const ok = value === g.q.answer;
  if (ok) g.score++;
  $$('[data-math]', modalBody).forEach(b => {
    const val = Number(b.dataset.math);
    if (val === g.q.answer) b.classList.add('correct');
    else if (val === value) b.classList.add('wrong');
    b.disabled = true;
  });
  const st = $('#math-state');
  if (st) st.textContent = ok ? 'Dogry!' : 'Ýalňyş, dogry jogap: ' + g.q.answer;
  setTimeout(() => {
    g.round++;
    if (g.round >= g.total) { mathFinish(); return; }
    g.locked = false;
    nextMathQuestion();
    renderMath();
  }, 750);
}

function mathFinish() {
  const g = mathGame;
  const local = apiState.mode !== 'server';
  const gained = local ? g.score * XP.math : 0;
  let best = 0;
  mutate(d => {
    d.math = d.math || { best: 0 };
    d.math.best = Math.max(d.math.best || 0, g.score);
    if (local) d.xp += gained;
    best = d.math.best;
  });
  renderHome(); renderMyCourses(); renderCourses();
  const show = gainedLocal => openModal('Mental arifmetik', `
    <p class="math-q">${g.score} / ${g.total}</p>
    <p class="empty-hint">Iň gowy netije: ${best} / ${g.total}${gainedLocal ? ' · +' + gainedLocal + ' XP' : ''}</p>
    <div class="form-foot"><button class="btn primary sm" type="button" id="math-restart">Täzeden oýna</button></div>`);
  if (local) { show(gained); toast('Mental arifmetik · +' + gained + ' XP'); return; }
  show(0);
  xpComplete({ kind: 'math', score: g.score, sid: xpSessions.math }).then(res => {
    xpSessions.math = '';
    if (res && res.awarded) { show(res.awarded); toast('Mental arifmetik · +' + res.awarded + ' XP'); }
    else if (res && res.error) toast('Mental arifmetik · ' + res.error);
  });
}

/* ------------------------------------------------------------
   Çäreler — goşulmak saklanýar
   ------------------------------------------------------------ */
let EVENTS = [
  {
    title: 'Halloween Çäresi',
    date: '31 Oktýabr, 2026',
    time: '18:00 - 20:00',
    place: 'Esasy zal · 2-nji gat',
    lead: 'Iňlis dilinde gyssagly söhbet we kostýum bäsleşigi bilen baýram agşamy.',
    summary: [
      'Halloween Çäresi okuwçylar üçin iňlis dilinde gürleşip, oýun oýnap boljak agşam. Her topar öz kostýumyny we gysga sahna çykyşyny görkezýär.',
      'Agşamyň dowamynda hekaýa aýtmak we söz baýlygy oýunlary bolýar; iň gowy topara sowgat berilýär.'
    ],
    what: ['Kostýum bäsleşigi (toparlyk)', 'Iňlis dilinde gysga sahna çykyşy', 'Söz baýlygy oýunlary we sowgatlar'],
    svg: '<circle cx="12" cy="14" r="7.5"/><path d="M12 6.5c0-2 1-3 3-3M9 8c-2 2-2 10 0 12M15 8c2 2 2 10 0 12"/>'
  },
  {
    title: 'Final Exam',
    date: '15 Dekabr, 2026',
    time: '10:00 - 12:00',
    place: 'Synp A · 1-nji gat',
    lead: 'Semestriň netijelerini barlamak üçin gutarnykly synag.',
    summary: [
      'Final Exam ähli geçilen modullar boýunça gutarnykly barlag. Synag 60 soragdan ybarat bolup, okamak, diňlemek we grammatika bölümlerinden durýar.',
      'Netijeler 3 günüň içinde portalda görkezilýär; 70% we ondan ýokary netije alanlar sertifikat alýar.'
    ],
    what: ['60 sorag: okamak, diňlemek, grammatika', 'Wagty: 2 sagat', '70%+ netije → sertifikat'],
    svg: '<rect x="5" y="4" width="13" height="17" rx="3"/><path d="M8.5 9h6M8.5 13h4"/><path d="m14 19 3 3 5-6"/>'
  }
];
const eventList = $('#event-list');

const EVENT_SVG = '<rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>';

/* Çäre maglumatlary: mugallymyň döreden çärelerinde hem işleýär */
function eventInfo(ev) {
  const info = Object.assign({ lead: '', time: '', place: '', summary: [], what: [] }, ev || {});
  if (!info.lead) info.lead = info.date ? 'Çäräniň senesi: ' + info.date : 'Çäre barada maglumat.';
  if (!info.summary.length) {
    info.summary = [info.byName
      ? 'Bu çäre mugallym ' + info.byName + ' tarapyndan döredildi. Jikme-jik maglumat üçin mugallyma ýüz tutuň.'
      : 'Bu çäräniň jikme-jik beýany heniz goşulmady.'];
  }
  if (!info.what.length) info.what = ['Çäräniň senesi: ' + (info.date || '—'), 'Ýer we wagt portalda görkeziler'];
  return info;
}

function eventByTitle(title) {
  return allEvents().find(e => e.title === title) || null;
}

/* ---------- Çäräniň özet sahypasy ---------- */
const eventPage = $('#event-page');
const eventTitleEl = $('#event-title');
const eventSubEl = $('#event-sub');
const eventTools = $('#event-tools');
let currentEvent = '';

function openEvent(title) {
  const ev = eventByTitle(title);
  if (!ev) { showView('events'); return; }
  currentEvent = title;
  const data = isLoggedIn() ? getData() : defaultData();
  const joined = (data.events || []).includes(title);
  const info = eventInfo(ev);

  if (eventTitleEl) eventTitleEl.textContent = ev.title;
  if (eventSubEl) eventSubEl.textContent = [ev.date, info.time, info.place].filter(Boolean).join(' · ');
  if (eventTools) {
    eventTools.innerHTML = joined
      ? '<span class="pill">Goşuldyňyz</span>'
      : `<button class="btn primary sm" type="button" data-event="${esc(title)}">Goşulmak</button>`;
  }
  if (eventPage) {
    eventPage.innerHTML = `
      <aside class="book-side">
        <div class="event-hero" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none">${ev.svg || EVENT_SVG}</svg></div>
        <dl class="book-meta">
          <div><dt>Sene</dt><dd>${esc(ev.date)}</dd></div>
          ${info.time ? `<div><dt>Wagt</dt><dd>${esc(info.time)}</dd></div>` : ''}
          ${info.place ? `<div><dt>Ýer</dt><dd>${esc(info.place)}</dd></div>` : ''}
          ${ev.byName ? `<div><dt>Mugallym</dt><dd>${esc(ev.byName)}</dd></div>` : ''}
        </dl>
        <div class="card enroll-card">
          <h3>${joined ? 'Goşuldyňyz' : 'Goşulmak'}</h3>
          <p>${joined ? 'Bu çärä ýazyldyňyz. Ýatlatma portalda görkeziler.' : 'Ýeriňizi ätiýaç ediň — çäre sanawy çäkli.'}</p>
          ${joined ? '' : `<button class="btn primary sm" type="button" data-event="${esc(title)}">Goşulmak</button>`}
        </div>
      </aside>
      <div class="book-main">
        <p class="book-lead">${esc(info.lead)}</p>
        <section class="book-block">
          <h2>Çäre barada</h2>
          ${info.summary.map(p => `<p>${esc(p)}</p>`).join('')}
        </section>
        <section class="book-block">
          <h2>Nämä garaşmaly</h2>
          <ul class="book-points">${info.what.map(w => `<li>${esc(w)}</li>`).join('')}</ul>
        </section>
      </div>`;
  }
  showView('event');
}

function renderEvents() {
  if (!eventList) return;
  const d = isLoggedIn() ? getData() : defaultData();
  eventList.innerHTML = allEvents().map(ev => {
    const joined = d.events.includes(ev.title);
    const info = eventInfo(ev);
    return `
      <article class="event-card">
        <button class="event-open" type="button" data-open-event="${esc(ev.title)}">
          <span class="event-thumb" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none">${ev.svg || EVENT_SVG}</svg></span>
          <span class="event-info">
            <span class="event-title">${esc(ev.title)}</span>
            <time>${esc(ev.date)}${ev.byName ? ' · Mugallym: ' + esc(ev.byName) : ''}</time>
            <small>${esc(info.lead)}</small>
          </span>
        </button>
        <button class="btn ${joined ? 'ghost' : 'primary'} sm join-event ${joined ? 'joined' : ''}" type="button" data-event="${esc(ev.title)}" ${joined ? 'disabled' : ''}>
          ${joined ? 'Goşuldy' : 'Goşulmak'}
        </button>
      </article>`;
  }).join('');
}

/* Karta basmak -> özet sahypa; «Goşulmak» düwmeleri hem umumy işleýär */
document.addEventListener('click', e => {
  const openBtn = e.target.closest('[data-open-event]');
  if (openBtn) { openEvent(openBtn.dataset.openEvent); return; }
  const joinBtn = e.target.closest('[data-event]');
  if (!joinBtn || joinBtn.disabled) return;
  const title = joinBtn.dataset.event;
  if (!isLoggedIn()) return;
  let first = false;
  const local = apiState.mode !== 'server';
  mutate(d => {
    if (!d.events.includes(title)) { d.events.push(title); if (local) d.xp += XP.event; first = true; }
  }, false);
  renderEvents(); renderHome();
  if (currentEvent === title && $('#view-event') && $('#view-event').classList.contains('active')) openEvent(title);
  if (!first) return;
  if (local) { toast('Çärä ýazyldyňyz · +' + XP.event + ' XP'); return; }
  xpComplete({ kind: 'event', id: title }).then(res => {
    if (res && res.awarded) toast('Çärä ýazyldyňyz · +' + res.awarded + ' XP');
    else toast('Çärä ýazyldyňyz');
  });
});

/* ------------------------------------------------------------
   Gatnaşyk (ýoklama) — okuwçynyň gatnaşyk ýazgylary.
   Server modda /api/attendance, ýerli modda bilim-data.
   ------------------------------------------------------------ */
const ATT_STATUS = { present: 'Gatnaşdy', late: 'Giç geldi', absent: 'Gelmedi', excused: 'Rugsatly' };
const ATT_MONTHS = ['Ýan', 'Few', 'Mar', 'Apr', 'Maý', 'Iýn', 'Iýl', 'Awg', 'Sen', 'Okt', 'Noý', 'Dek'];
const ATT_COURSES = [
  'English — Headway (Beginner)',
  'English — English File (Elementary)',
  'Matematika — Mental arifmetik',
  'Rus dili — Русский сувенир 1',
  'Web design — HTML/CSS esaslary'
];
const att = { records: [], students: [], loaded: false, filter: 'all', error: '' };

const attList = $('#att-list');
const attStats = $('#att-stats');
const attTabsEl = $('#att-tabs');
const attHint = $('#att-hint');
const attTools = $('#att-tools');
const attFormCard = $('#att-form-card');
const attForm = $('#att-form');

const attMonth = dateStr => ATT_MONTHS[(Number(String(dateStr).slice(5, 7)) || 1) - 1] || '';

/* Kesgitli (deterministik) nusgaly taryh — täze okuwçy üçin 12 ýazgy */
function attSeedRows(email) {
  let state = 7;
  const mail = String(email || 'bilim');
  for (let i = 0; i < mail.length; i++) state = (state * 31 + mail.charCodeAt(i)) >>> 0;
  const next = () => { state = (state * 1103515245 + 12345) & 0x7fffffff; return state; };
  const rows = [];
  const today = Date.now();
  for (let i = 1; i <= 12; i++) {
    const date = new Date(today - i * 3 * 86400000).toISOString().slice(0, 10);
    const course = ATT_COURSES[next() % ATT_COURSES.length];
    const r = next() % 10;
    const status = r < 6 ? 'present' : r === 6 ? 'late' : r === 7 ? 'absent' : r === 8 ? 'excused' : 'present';
    rows.push({ id: 'a' + i, course, date, status, note: '' });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

function attSummary(rows) {
  const total = rows.length;
  const count = s => rows.filter(r => r.status === s).length;
  const present = count('present'), late = count('late'), absent = count('absent'), excused = count('excused');
  return { total, present, late, absent, excused, rate: total ? Math.round((present + late) / total * 100) : 0 };
}

async function syncAttendance() {
  if (!isLoggedIn()) { att.records = []; att.students = []; att.error = ''; renderAttendance(); return; }
  if (apiState.mode === 'server') {
    try {
      const res = await api('/api/attendance');
      att.records = res.records || [];
      att.students = res.students || [];
      att.error = '';
      att.loaded = true;
    } catch (e) {
      att.error = (e && e.message) || 'serwer jogap bermedi';
      att.loaded = true;
    }
    renderAttendance();
    return;
  }
  const data = getData();
  if (!Array.isArray(data.attendance) || !data.attendance.length) {
    data.attendance = attSeedRows(sessionEmail());
    saveData(data);
  }
  att.records = data.attendance.slice();
  att.students = [];
  att.loaded = true;
  renderAttendance();
}

function attFillStudents() {
  const dl = $('#att-students');
  if (!dl) return;
  let list = (att.students || []).map(s => s.email);
  if (!list.length && apiState.mode !== 'server') list = Object.keys(getUsers());
  dl.innerHTML = list.slice(0, 200).map(e => `<option value="${esc(e)}"></option>`).join('');
}

function renderAttendance() {
  if (!attList) return;
  const logged = isLoggedIn();
  const staff = isStaff();
  if (attFormCard) attFormCard.hidden = !(logged && staff);
  if (attTools) {
    attTools.innerHTML = (att.error ? '<button class="btn ghost sm" type="button" id="att-retry">Täzeden ýükle</button>' : '') +
      ((logged && staff) ? '<span class="pill">Ýoklama belläp bilersiňiz</span>' : '');
  }
  attFillStudents();

  const rows = att.records.filter(r => att.filter === 'all' || r.status === att.filter);
  const sum = attSummary(att.records);

  if (attStats) {
    const tiles = [
      ['Gatnaşyk derejesi', sum.rate + '%'],
      ['Gatnaşdy', sum.present],
      ['Giç geldi', sum.late],
      ['Gelmedi', sum.absent],
      ['Rugsatly', sum.excused]
    ];
    attStats.innerHTML = tiles.map(t =>
      `<div class="att-stat"><span>${esc(t[0])}</span><strong>${esc(String(t[1]))}</strong></div>`).join('');
  }

  if (attHint) {
    if (att.error) {
      attHint.textContent = 'Ýoklama maglumatlary alynmady (' + att.error + '). «Täzeden ýükle» düwmesine basyň.';
    } else if (!sum.total) {
      attHint.textContent = staff
        ? 'Siziň ýoklama ýazgyňyz ýok. Ýokardaky formadan okuwçynyň gatnaşygyny belläp bilersiňiz.'
        : 'Heniz ýoklama ýazgysy ýok. Mugallym ýoklama geçirende ýazgylar şu ýerde görkeziler.';
    } else if (att.filter !== 'all') {
      attHint.textContent = '«' + (ATT_STATUS[att.filter] || '') + '» · ' + rows.length + ' ýazgy · jemi ' + sum.total;
    } else {
      attHint.textContent = sum.total + ' ýazgy · ' + sum.rate + '% gatnaşyk derejesi';
    }
  }

  if (!rows.length) {
    attList.innerHTML = `<p class="empty-hint">${att.error ? 'Maglumat ýüklenmedi.' : (sum.total
      ? 'Bu süzgüje gabat gelýän ýazgy ýok.'
      : 'Ýoklama ýazgysy ýok.')}</p>`;
    return;
  }

  attList.innerHTML = rows.map(r => `
    <article class="att-row ${esc(r.status)}">
      <span class="att-date" aria-hidden="true">${esc(String(r.date).slice(8, 10))}<small>${esc(attMonth(r.date))}</small></span>
      <div class="att-main">
        <b>${esc(r.course)}</b>
        <small>${esc(r.date)}${r.note ? ' · ' + esc(r.note) : ''}</small>
      </div>
      <span class="att-badge ${esc(r.status)}">${esc(ATT_STATUS[r.status] || r.status)}</span>
    </article>`).join('');
}

if (attTools) {
  attTools.addEventListener('click', e => {
    if (e.target.closest('#att-retry')) { att.error = ''; syncAttendance(); }
  });
}

if (attTabsEl) {
  attTabsEl.addEventListener('click', e => {
    const tab = e.target.closest('[data-att]');
    if (!tab) return;
    att.filter = tab.dataset.att;
    $$('.tab', attTabsEl).forEach(t => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    renderAttendance();
  });
}

if (attForm) {
  attForm.addEventListener('submit', async e => {
    e.preventDefault();
    const emailEl = $('#att-email');
    const courseEl = $('#att-course');
    const dateEl = $('#att-date');
    const statusEl = $('#att-status');
    const noteEl = $('#att-note');
    const email = (emailEl && emailEl.value ? emailEl.value : '').trim().toLowerCase();
    const course = (courseEl && courseEl.value ? courseEl.value : '').trim();
    let ok = true;

    const errEmail = $('#err-att-email');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      if (errEmail) errEmail.textContent = 'Dogry e-poçta salgysyny ýazyň.';
      if (emailEl) emailEl.setAttribute('aria-invalid', 'true');
      ok = false;
    } else if (errEmail) {
      errEmail.textContent = '';
      if (emailEl) emailEl.removeAttribute('aria-invalid');
    }

    const errCourse = $('#err-att-course');
    if (course.length < 3) {
      if (errCourse) errCourse.textContent = 'Kursyň ady azyndan 3 nyşan bolmaly.';
      if (courseEl) courseEl.setAttribute('aria-invalid', 'true');
      ok = false;
    } else if (errCourse) {
      errCourse.textContent = '';
      if (courseEl) courseEl.removeAttribute('aria-invalid');
    }

    if (!ok) { toast('Formada ýalňyş bar'); return; }

    const date = (dateEl && dateEl.value) || new Date().toISOString().slice(0, 10);
    const status = selectVal(statusEl) || 'present';
    const note = (noteEl ? noteEl.value : '').trim().slice(0, 120);

    if (apiState.mode === 'server') {
      try {
        const res = await api('/api/attendance', { method: 'POST', body: { email, course, date, status, note } });
        toast('Ýoklama ýazyldy: ' + (res.student || email) + ' · ' + (ATT_STATUS[status] || ''));
      } catch (err) { toast(err.message || 'Ýoklama ýazylmady'); return; }
      await syncAttendance();
    } else {
      const users = getUsers();
      if (!users[email]) { toast('Bu e-poçta bilen hasap tapylmady'); return; }
      const key = K_DATA + email;
      const d = Object.assign(defaultData(), readJSON(key, null) || {});
      if (!Array.isArray(d.attendance) || !d.attendance.length) d.attendance = attSeedRows(email);
      const i = d.attendance.findIndex(r => r.course === course && r.date === date);
      const row = { id: 'a' + Date.now().toString(36), course, date, status, note };
      if (i >= 0) d.attendance[i] = Object.assign({}, d.attendance[i], row);
      else d.attendance.push(row);
      d.attendance.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      writeJSON(key, d);
      toast('Ýoklama ýazyldy: ' + email + ' · ' + (ATT_STATUS[status] || ''));
      if (email === sessionEmail()) await syncAttendance();
    }
    if (typeof attForm.reset === 'function') attForm.reset();
  });
}

/* ------------------------------------------------------------
   Global gözleg — ähli bölümler, kategoriler boýunça
   ------------------------------------------------------------ */
const globalSearch = $('#global-search');
const searchPageQ = $('#search-page-q');
const searchResults = $('#search-results');
const searchSub = $('#search-sub');
const searchChips = $('#search-chips');
let searchQuery = '';

/* Türkmen harplaryny deňleşdirýän kiçijik normalizasiýa (ň↔n, ş↔s, ý↔y, ç↔c…) */
const norm = s => String(s || '').toLowerCase()
  .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u')
  .replace(/ý/g, 'y').replace(/ň/g, 'n').replace(/ş/g, 's')
  .replace(/ž/g, 'z').replace(/ç/g, 'c');

const tokensOf = q => norm(q).split(/\s+/).filter(Boolean);
const matchAll = (text, tokens) => {
  const hay = norm(text);
  return tokens.every(t => hay.includes(t));
};

/* Netijedäki gabat gelen sözleri <mark> bilen bellemek */
const FOLD = { a: '[aä]', o: '[oö]', u: '[uü]', y: '[yý]', n: '[nň]', s: '[sş]', z: '[zž]', c: '[cç]' };
function highlight(text, tokens) {
  const raw = String(text || '');
  if (!tokens.length) return esc(raw);
  const parts = tokens.map(t => t.split('').map(ch =>
    FOLD[ch] || ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(''));
  const re = new RegExp('(' + parts.join('|') + ')', 'gi');
  let out = '', last = 0, m;
  while ((m = re.exec(raw))) {
    if (!m[0]) { re.lastIndex++; continue; }
    out += esc(raw.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
    last = m.index + m[0].length;
  }
  return out + esc(raw.slice(last));
}

/* Ähli bölümleriň gözleg indeksi — kategoriýa tertibi şu ýerde kesgitlenýär */
function searchIndex() {
  const rows = [];

  /* 1) Kurslar */
  allCourses().forEach(c => {
    rows.push({
      cat: 'Kurslar',
      title: c.title + ' ' + c.sub,
      meta: [c.catName || 'Mugallym kursy', c.level, c.modules + ' modul',
        c.byName ? 'Mugallym: ' + c.byName : ''].filter(Boolean).join(' · '),
      text: [c.title, c.sub, c.band, c.catName, c.level, c.code, c.lead,
        (c.what || []).join(' '), 'kurs modul', c.modules].filter(Boolean).join(' '),
      cta: `<button class="btn ghost sm" type="button" data-open-course="${esc(c.id)}">Aç</button>`
    });
  });

  /* 2) Kitaplar (özet + PDF) */
  Object.keys(BOOKS).forEach(level => {
    BOOKS[level].forEach(b => {
      const info = bookInfo(b.title);
      rows.push({
        cat: 'Kitaplar',
        title: b.title,
        meta: [b.author, level, info ? info.pages + ' sah. PDF' : ''].filter(Boolean).join(' · '),
        text: [b.title, b.author, b.cover, level, 'kitap',
          info ? info.lead + ' ' + info.summary.join(' ') + ' ' + info.points.join(' ') : ''].join(' '),
        cta: `<button class="btn ghost sm" type="button" data-open-book="${esc(b.title)}">Özet</button>`
      });
    });
  });

  /* 3) Wideo sapaklar */
  LESSONS.forEach(l => {
    rows.push({
      cat: 'Wideo sapaklar',
      title: l.title,
      meta: l.sub + ' · wideo sapak',
      text: [l.title, l.sub, 'wideo sapak'].join(' '),
      cta: `<button class="btn ghost sm" type="button" data-open-lesson="${esc(l.id)}">Aç</button>`
    });
  });

  /* 4) Synaglar: ýakynlaşýan synaglar + sorag banklary */
  EXAMS.forEach(ex => {
    const bank = examBank(ex);
    rows.push({
      cat: 'Synaglar',
      title: ex.title,
      meta: [ex.date, ex.time, ex.room, bank.length + ' sorag'].join(' · '),
      text: [ex.title, ex.sub, ex.lead, ex.date, ex.room, 'synag', 'test', 'imtahan'].join(' '),
      cta: `<button class="btn ghost sm" type="button" data-open-exam="${esc(ex.id)}">Maglumat</button>`
    });
    bank.forEach((q, i) => {
      rows.push({
        cat: 'Synaglar',
        title: q.q,
        meta: ex.title + ' · sorag ' + (i + 1) + ' / ' + bank.length,
        text: [q.q, q.options.join(' '), 'synag test sorag', ex.title].join(' '),
        cta: `<button class="btn ghost sm" type="button" data-exam-start="${esc(ex.id)}">Başla</button>`
      });
    });
  });

  /* 5) Çat otaglary */
  ROOMS.forEach(r => {
    rows.push({
      cat: 'Çat otagları',
      title: r.name,
      meta: r.members + ' agza · janly söhbet',
      text: [r.name, String(r.ini), 'çat otag söhbet'].join(' '),
      cta: '<button class="btn ghost sm" type="button" data-goto="chats">Otaglar</button>'
    });
  });

  /* 6) Çäreler */
  allEvents().forEach(ev => {
    rows.push({
      cat: 'Çäreler',
      title: ev.title,
      meta: ev.date + (ev.place ? ' · ' + ev.place : '') + (ev.byName ? ' · Mugallym: ' + ev.byName : ''),
      text: [ev.title, ev.date, ev.place, ev.time, eventInfo(ev).lead,
        eventInfo(ev).summary.join(' '), 'çäre waka'].filter(Boolean).join(' '),
      cta: '<button class="btn ghost sm" type="button" data-goto="events">Çäreler</button>'
    });
  });

  /* 7) Kiçi oýunlar */
  GAMES.forEach(g => {
    rows.push({
      cat: 'Kiçi oýunlar',
      title: g.name,
      meta: g.play ? 'Oýnalýar' : 'Wagtlaýyn ýapyk',
      text: [g.name, 'oýun'].join(' '),
      cta: '<button class="btn ghost sm" type="button" data-goto="games">Oýunlar</button>'
    });
  });

  /* 8) Ekranlar */
  ['home', 'courses', 'library', 'exams', 'attendance', 'videos', 'ai', 'chats', 'map', 'games', 'events']
    .forEach(name => {
      rows.push({
        cat: 'Ekranlar',
        title: VIEW_TITLES[name],
        meta: 'BILIM Education Center bölümi',
        text: [VIEW_TITLES[name], name, 'bölüm ekran sahypa'].join(' '),
        cta: `<button class="btn ghost sm" type="button" data-view="${name}">Git</button>`
      });
    });

  return rows;
}
function renderSearch() {
  if (!searchResults) return;
  const q = searchQuery.trim();
  const tokens = tokensOf(q);

  if (!tokens.length) {
    if (searchSub) searchSub.textContent = 'Ähli bölümlerde gözleg: kurslar, kitaplar, sapaklar, otaglar…';
    searchResults.innerHTML = '<p class="empty-hint">Gözleg sözüni ýazyň — kurslar, kitaplar, sapaklar, otaglar we başgalar boýunça netije çykarýarys.</p>';
    return;
  }

  const index = searchIndex();
  const found = index.filter(it => matchAll(it.text, tokens));
  if (searchSub) {
    searchSub.textContent = '«' + q + '» boýunça ' + found.length + ' netije · ' +
      index.length + ' ýazgynyň arasyndan';
  }

  if (!found.length) {
    searchResults.innerHTML = '<p class="empty-hint">«' + esc(q) + '» boýunça hiç zat tapylmady. Başga söz bilen synanyşyň.</p>';
    return;
  }

  /* Kategoriler tertibi: kurslar → kitaplar → sapaklar → synaglar → … */
  const order = [];
  const groups = {};
  found.forEach(it => {
    if (!groups[it.cat]) { groups[it.cat] = []; order.push(it.cat); }
    groups[it.cat].push(it);
  });

  searchResults.innerHTML = order.map(cat => `
    <section class="search-group">
      <div class="search-group-head">
        <h2>${esc(cat)}</h2>
        <span>${groups[cat].length} netije</span>
      </div>
      ${groups[cat].map(it => `
        <div class="search-row">
          <div class="search-row-main">
            <b>${highlight(it.title, tokens)}</b>
            <small>${esc(it.meta)}</small>
          </div>
          ${it.cta}
        </div>`).join('')}
    </section>`).join('');
}

function runSearch(q, navigate) {
  searchQuery = q;
  if (globalSearch && globalSearch.value !== q) globalSearch.value = q;
  if (searchPageQ && searchPageQ.value !== q) searchPageQ.value = q;
  if (navigate) {
    /* Eýýäm gözleg ekranyndadyk bolsak, sahypany täzeden çekmäň */
    const onSearch = $('#view-search') && $('#view-search').classList.contains('active');
    if (!onSearch) showView('search');
  }
  renderSearch();
}

if (globalSearch) {
  let searchTimer = null;
  globalSearch.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = globalSearch.value;
    searchTimer = setTimeout(() => { if (isLoggedIn()) runSearch(q, true); }, 180);
  });
  globalSearch.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    clearTimeout(searchTimer);
    runSearch(globalSearch.value, true);
  });
}

if (searchPageQ) {
  searchPageQ.addEventListener('input', () => runSearch(searchPageQ.value, false));
}

if (searchChips) {
  searchChips.addEventListener('click', e => {
    const chip = e.target.closest('[data-search]');
    if (chip) runSearch(chip.dataset.search, false);
  });
}

/* Gözleg netijesinden sapagy açmak */
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-open-lesson]');
  if (!btn) return;
  const id = btn.dataset.openLesson;
  showView('videos');
  saveVideoProgress();
  loadLesson(id, false);
});

/* ------------------------------------------------------------
   Çizim gözlemcisi + toparlaýyş
   ------------------------------------------------------------ */
function setupDrawObserver() {
  const drawables = $$('[data-draw]');
  if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
    drawables.forEach(el => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
    });
  }, { threshold: 0.25, rootMargin: '0px 0px -6% 0px' });
  drawables.forEach(el => io.observe(el));
}

/* ------------------------------------------------------------
   Mugallym paneli
   ------------------------------------------------------------ */
const tCourseForm = $('#course-form');
const tEventForm = $('#event-form');
const teacherCoursesBox = $('#teacher-courses');
const teacherEventsBox = $('#teacher-events');
const accountStats = $('#account-stats');

function codeOf(title) {
  const words = String(title).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'NEW';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.map(w => w[0]).join('').slice(0, 4).toUpperCase();
}

function renderTeacher() {
  if (adminBlocks) adminBlocks.hidden = false;
  if (typeof renderPanel === 'function') renderPanel();
  if (!teacherCoursesBox) return;
  const email = sessionEmail();
  const mine = mineCourses();
  const myEvents = mineEvents();
  const teacherSelect = $('#c-teacher');
  if (teacherSelect && apiState.mode === 'server') {
    api('/api/courses/teachers').then(res => {
      const teachers = res.teachers || [];
      const current = teacherSelect.value;
      teacherSelect.innerHTML = teachers.length
        ? teachers.map(t => `<option value="${t.id}">${esc(t.name)} · ${esc(t.email)}</option>`).join('')
        : '<option value="">Mugallym tapylmady</option>';
      if (current && teachers.some(t => String(t.id) === current)) teacherSelect.value = current;
    }).catch(() => { teacherSelect.innerHTML = '<option value="">Mugallymlar ýüklenmedi</option>'; });
  } else if (teacherSelect) {
    const u = currentUser();
    teacherSelect.innerHTML = u && u.role === 'teacher'
      ? `<option value="${u.id || ''}">${esc(u.name)}</option>`
      : '<option value="">Serwer režimi gerek</option>';
  }

  teacherCoursesBox.innerHTML = mine.length
    ? mine.map(c => `
      <article class="my-course">
        <div class="my-course-head">
          <b translate="no">${esc(c.title)} <span class="code" translate="no">${esc(c.code)}</span></b>
          <small>${c.modules} modul · ${esc(c.level)}</small>
        </div>
        <div class="row">
          <button class="btn ghost sm" type="button" data-del-course="${esc(c.id)}">Poz</button>
        </div>
      </article>`).join('')
    : '<p class="empty-hint">Heniz kurs ýok. Ýokardaky formadan dörediň.</p>';

  if (teacherEventsBox) {
    teacherEventsBox.innerHTML = myEvents.length
      ? myEvents.map(ev => `
        <article class="my-course">
          <div class="my-course-head">
            <b>${esc(ev.title)}</b>
            <small>${esc(ev.date)}</small>
          </div>
          <div class="row">
            <button class="btn ghost sm" type="button" data-del-event="${esc(ev.id)}">Poz</button>
          </div>
        </article>`).join('')
      : '<p class="empty-hint">Heniz çäre ýok.</p>';
  }

  if (accountStats) {
    const counts = accountCounts();
    const cards = [['Okuwçy', counts.students], ['Mugallym', counts.teachers], ['Ýönetim', counts.admins || 0], ['Baş ýönetim', counts.owners || 0], ['Jemi hasap', counts.total]];
    accountStats.innerHTML = cards.map(([label, value]) => `
      <div class="tile tile-static"><b>${label}</b><span>${value}</span></div>`).join('');
  }

  const codesBox = $('#teacher-exam-codes');
  if (codesBox) {
    codesBox.innerHTML = EXAMS.map(ex => `
      <article class="my-course">
        <div class="my-course-head">
          <b>${esc(ex.title)}</b>
          <small>${esc(ex.date)} · ${esc(ex.time)}</small>
        </div>
        <div class="row">
          <span class="pill" translate="no">Kod: ${esc(ex.code)}</span>
          <small class="enrolled-note">${esc(ex.sub)}</small>
        </div>
      </article>`).join('');
  }
}

/* ------------------------------------------------------------
   Panel sekmeleri — rol we izinlere görä
   ------------------------------------------------------------ */
const CONTENT_PERMS = ['content.course', 'content.lesson', 'content.exam', 'content.book',
  'content.event', 'content.game', 'content.room'];
const PANEL_TABS = [
  { id: 'content', label: 'Mazmun', on: () => canAny(...CONTENT_PERMS) },
  { id: 'attendance', label: 'Ýoklama', on: () => apiState.mode === 'server' && canAny('attendance.session', 'attendance.manage') },
  { id: 'codes', label: 'Kodlar', on: () => apiState.mode === 'server' && isStaff() && (can('codes.manage') || can('content.course')) },
  { id: 'users', label: 'Ulanyjylar', on: () => apiState.mode === 'server' && can('users.view') },
  { id: 'logs', label: 'Loglar', on: () => apiState.mode === 'server' && can('logs.view') }
];
let panelTab = '';
const panelTabsEl = $('#panel-tabs');

function panelTabsOn() {
  return PANEL_TABS.filter(t => { try { return !!t.on(); } catch (e) { return false; } });
}

function renderPanel() {
  const tabs = panelTabsOn();
  if (!tabs.length) panelTab = '';
  else if (!tabs.some(t => t.id === panelTab)) panelTab = tabs[0].id;
  if (panelTabsEl) {
    panelTabsEl.innerHTML = tabs.map(t =>
      `<button class="tab${t.id === panelTab ? ' active' : ''}" type="button" role="tab" aria-selected="${t.id === panelTab}" data-ptab-btn="${t.id}">${esc(t.label)}</button>`).join('');
    panelTabsEl.hidden = tabs.length < 2;
  }
  $$('[data-ptab]').forEach(el => { el.hidden = el.dataset.ptab !== panelTab; });
  $$('#view-teacher [data-need]').forEach(el => { el.hidden = !can(el.dataset.need); });
  const quick = $('#quick-forms');
  if (quick) {
    const anyForm = can('content.course') || can('content.event');
    quick.hidden = !anyForm;
  }
}

if (panelTabsEl) {
  panelTabsEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-ptab-btn]');
    if (!btn) return;
    panelTab = btn.dataset.ptabBtn;
    renderPanel();
    if (panelTab === 'content') loadContentAdmin();
    if (panelTab === 'attendance') loadAttSessions();
    if (panelTab === 'codes' || panelTab === 'users') loadAdminData();
    if (panelTab === 'logs') loadLogs(true);
  });
}

async function loadPermCatalog() {
  if (apiState.mode !== 'server') return;
  try {
    const res = await api('/api/perms');
    if (Array.isArray(res.catalog) && res.catalog.length) permCatalog = res.catalog;
  } catch (e) { /* deslapky katalog galýar */ }
}

/* ------------------------------------------------------------
   Ýönetim paneli: access code-lar we ulanyjylar (owner/admin)
   ------------------------------------------------------------ */
const adminBlocks = $('#admin-blocks');
const acForm = $('#ac-form');
const acList = $('#ac-list');
const adminUsersBox = $('#admin-users');
const adminUserSearch = $('#admin-user-q');
let adminCodesCache = [];
let adminUsersCache = [];

function codeStatusLabel(c) {
  return c.status === 'active' ? 'Işjeň'
    : c.status === 'used' ? 'Ulanyldy'
      : c.status === 'revoked' ? 'Iptal edildi' : 'Möhleti gutardy';
}

function renderAdminCodes() {
  if (!acList) return;
  acList.innerHTML = adminCodesCache.length ? adminCodesCache.map(c => `
    <article class="ac-row">
      <div class="ac-main">
        <b class="ac-code" translate="no">${esc(c.code || 'BILIM-••••-••••')}</b>
        <span class="ac-meta">${c.purpose === 'course' ? ('Kurs: ' + esc(c.courseTitle || c.courseId || '—')) : esc(roleName(c.role))} · ${c.usesLeft} / ${c.usesTotal} ulanyş · ${c.minutesLeft} minut · ${esc(c.createdByName || '—')}${c.note ? ' · ' + esc(c.note) : ''}</span>
      </div>
      <span class="ac-badge ${c.status === 'active' ? 'active' : ''}">${esc(codeStatusLabel(c))}</span>
      <div class="ac-actions">
        ${c.code ? `<button class="btn ghost sm" type="button" data-ac-qr="${esc(c.code)}">QR</button>` : ''}
        ${c.status === 'active' ? `<button class="btn ghost sm" type="button" data-ac-revoke="${c.id}">Iptal</button>` : ''}
      </div>
    </article>`).join('') : '<p class="empty-hint">Heniz kod ýok. Ýokardaky formadan dörediň.</p>';
}

function renderAdminUsers() {
  if (!adminUsersBox) return;
  const me = currentUser() || {};
  const isOwner = me.role === 'owner';
  adminUsersBox.innerHTML = adminUsersCache.length ? adminUsersCache.map(u => {
    const locked = u.role === 'owner' || u.id === me.id;
    const opts = isOwner ? ['teacher', 'admin', 'student'] : ['teacher', 'student'];
    const btns = (locked || !can('users.role')) ? '' : opts.filter(r => r !== u.role).map(r =>
      `<button class="btn ghost sm" type="button" data-role-set="${u.id}" data-role-value="${r}">${esc(roleName(r))}</button>`).join('');
    const permBtn = (!locked && can('users.perms'))
      ? `<button class="btn ghost sm" type="button" data-user-perms="${u.id}">Izinler</button>` : '';
    const permCount = Array.isArray(u.perms) ? u.perms.length : rolePermsClient(u.role).length;
    return `
    <article class="ac-row">
      <div class="ac-main">
        <b class="ac-code" translate="no">${esc(u.code || '—')}</b>
        <span class="ac-meta">${esc(u.email)}${u.name ? ' · ' + esc(u.name) : ''} · ${permCount} izin</span>
      </div>
      <span class="role-tag ${u.role === 'owner' ? 'owner' : u.role === 'admin' ? 'admin' : ''}">${esc(roleName(u.role))}</span>
      ${(btns || permBtn) ? `<div class="ac-actions">${permBtn}${btns}</div>` : ''}
    </article>`;
  }).join('') : '<p class="empty-hint">Ulanyjy tapylmady.</p>';
}

/* Access code üçin izin sanawy (rol üçin deslapky belgilenen) */
function renderAcPerms() {
  const box = $('#ac-perms');
  const roleEl = $('#ac-role');
  if (!box) return;
  const role = roleEl ? (roleEl.value || 'teacher') : 'teacher';
  const base = rolePermsClient(role);
  const prev = {};
  $$('input[data-ac-perm]', box).forEach(cb => { prev[cb.dataset.acPerm] = cb.checked; });
  const reuse = box.dataset.role === role && Object.keys(prev).length > 0;
  const groups = {};
  permCatalog.forEach(p => { (groups[p.group] = groups[p.group] || []).push(p); });
  box.innerHTML = Object.keys(groups).map(g =>
    `<div class="perm-group"><b>${esc(g)}</b>${groups[g].map(p => {
      const on = reuse ? !!prev[p.id] : base.includes(p.id);
      const ownerOnly = p.id === 'codes.admin' && role !== 'owner';
      return `<label class="check-line${ownerOnly ? ' muted' : ''}"><input type="checkbox" data-ac-perm="${esc(p.id)}" ${on ? 'checked' : ''} ${ownerOnly ? 'disabled' : ''}> <span>${esc(p.label)}</span></label>`;
    }).join('')}</div>`).join('');
  box.dataset.role = role;
}

let sharedContentCache = [];
function fillAcShared() {
  const sel = $('#ac-shared');
  if (!sel) return;
  const items = sharedContentCache;
  const cur = $$('option:checked', sel).map(o => o.value);
  sel.innerHTML = items.map(it =>
    `<option value="${it._id}" ${cur.includes(String(it._id)) ? 'selected' : ''}>${esc(it._kind)} · ${esc(it.title || it.name || '#' + it._id)}</option>`).join('');
}

function openUserPermsModal(uid) {
  const u = adminUsersCache.find(x => x.id === Number(uid));
  if (!u) return;
  if (u.role === 'owner') { toast('Baş ýönetimiň izinleri üýtgedilmez'); return; }
  const cur = Array.isArray(u.perms) ? u.perms : rolePermsClient(u.role);
  const groups = {};
  permCatalog.forEach(p => { (groups[p.group] = groups[p.group] || []).push(p); });
  openModal('Izinler: ' + (u.name || u.email), `
    <form class="t-form" id="up-form" novalidate>
      <p class="login-note">${esc(u.email)} · ${esc(roleName(u.role))}. Rol deslapky izinleri bellenen; aýranlaryňyz denied, goşanlaryňyz grant bolýar.</p>
      <div class="perm-grid" id="up-perms">
        ${Object.keys(groups).map(g => `<div class="perm-group"><b>${esc(g)}</b>${groups[g].map(p =>
          `<label class="check-line"><input type="checkbox" data-up-perm="${esc(p.id)}" ${cur.includes(p.id) ? 'checked' : ''}> <span>${esc(p.label)}</span></label>`).join('')}</div>`).join('')}
      </div>
      <p class="err" id="err-up" aria-live="polite"></p>
      <div class="form-foot">
        <button class="btn primary" type="submit">Ýatda sakla</button>
        <button class="btn ghost" type="button" id="up-cancel">Yzyna</button>
      </div>
    </form>`);
  const form = $('#up-form');
  const cancel = $('#up-cancel');
  if (cancel) cancel.addEventListener('click', closeModal);
  if (form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const picked = $$('#up-perms input[data-up-perm]:checked').map(cb => cb.dataset.upPerm);
    try {
      await api('/api/admin/user/perms', { method: 'POST', body: { id: u.id, perms: picked } });
      closeModal();
      toast('Izinler täzelendi: ' + (u.name || u.email));
      await loadAdminData();
    } catch (err) {
      const el = $('#err-up');
      if (el) el.textContent = err.message || 'Saklanmady';
    }
  });
}

function showCodeQr(code) {
  const url = location.origin + location.pathname + '#login?code=' + encodeURIComponent(code);
  const svg = (typeof window !== 'undefined' && window.BILIMQR) ? window.BILIMQR.svg(url, 220) : '';
  openModal('Access code · QR', `
    <div class="qr-box">
      ${svg}
      <b class="ac-code" translate="no">${esc(code)}</b>
      <p class="qr-url">${esc(url)}</p>
      <button class="btn ghost sm" type="button" data-ac-copy="${esc(code)}">Kody kopiýa et</button>
    </div>`);
}

const staffBlocks = $('#staff-blocks');
const acPurposeEl = $('#ac-purpose');
const acCourseEl = $('#ac-course');
const acClassEl = $('#ac-class');
const acRoleField = $('#ac-role-field');
const acCourseField = $('#ac-course-field');
const acClassField = $('#ac-class-field');

/* Access code formasy: maksat (çakylyk / kurs) we rugsatly saýlawlar */
function syncCodeForm() {
  const me = currentUser() || {};
  const teacher = me.role === 'teacher';
  const purpose = acPurposeEl && typeof selectVal === 'function' ? (selectVal(acPurposeEl) || 'invite') : 'invite';
  if (acCourseEl && !acCourseEl.children.length) {
    acCourseEl.innerHTML = allCourses().map(c => `<option value="${esc(c.id)}">${esc(c.title + (c.sub ? ' ' + c.sub : ''))}</option>`).join('');
  }
  if (acClassEl && !acClassEl.children.length && typeof CLASS_OPTIONS !== 'undefined') {
    acClassEl.innerHTML = CLASS_OPTIONS.map(c => `<option value="${esc(c.id)}">${esc(c.name + ' · ' + c.time + ' · ' + c.room)}</option>`).join('');
  }
  const course = purpose === 'course';
  if (acRoleField) acRoleField.hidden = course;
  if (acCourseField) acCourseField.hidden = !course;
  if (acClassField) acClassField.hidden = !course;
  const permsField = $('#ac-perms-field');
  if (permsField) permsField.hidden = course;
  const sharedField = $('#ac-shared-field');
  if (sharedField) sharedField.hidden = course || !can('codes.manage');
  if (acPurposeEl) {
    const inviteOpt = acPurposeEl.querySelector('option[value="invite"]');
    if (inviteOpt) inviteOpt.hidden = teacher;
    if (teacher && !course) acPurposeEl.value = 'course';
  }
  const usesEl = $('#ac-uses');
  if (usesEl) {
    if (course) { if (usesEl.value === '1') usesEl.value = ''; usesEl.placeholder = 'okuwçy sany'; }
    else { if (usesEl.value === '') usesEl.value = '1'; usesEl.placeholder = ''; }
  }
}
if (acPurposeEl) acPurposeEl.addEventListener('change', syncCodeForm);
const acRoleSel = $('#ac-role');
if (acRoleSel) acRoleSel.addEventListener('change', () => { renderAcPerms(); });

async function loadAdminData() {
  const server = apiState.mode === 'server';
  if (staffBlocks) staffBlocks.hidden = !(isStaff() && server);
  if (adminBlocks) adminBlocks.hidden = false;
  renderPanel();
  if (!isStaff() || !server) return;
  const me = currentUser() || {};
  $$('#ac-role option[data-owner-only]').forEach(o => {
    o.hidden = me.role !== 'owner';
    if (o.hidden && o.parentElement && o.parentElement.value === 'admin') o.parentElement.value = 'teacher';
  });
  syncCodeForm();
  renderAcPerms();
  if (can('codes.manage')) {
    try {
      const res = await api('/api/admin/codes');
      adminCodesCache = res.codes || [];
      renderAdminCodes();
    } catch (e) { /* yok */ }
    try {
      const c = await api('/api/content');
      sharedContentCache = []
        .concat(c.courses || [], c.events || [], c.exams || [], c.books || [], c.lessons || [])
        .filter(x => x && x._id);
      fillAcShared();
    } catch (e) { /* yok */ }
  }
  if (can('users.view')) {
    try {
      const q = adminUserSearch ? adminUserSearch.value.trim() : '';
      const res2 = await api('/api/admin/users' + (q ? '?q=' + encodeURIComponent(q) : ''));
      adminUsersCache = res2.users || [];
      renderAdminUsers();
    } catch (e) { /* yok */ }
  }
  if (canAny(...CONTENT_PERMS) && typeof loadContentAdmin === 'function') await loadContentAdmin();
}

if (acForm) {
  acForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (apiState.mode !== 'server') { toast('Kod döretmek diňe serwer modunda işleýär'); return; }
    const purpose = (acPurposeEl && selectVal(acPurposeEl)) || 'invite';
    const minutes = Number(selectVal($('#ac-minutes')) || 60);
    const usesRaw = String(($('#ac-uses') || {}).value || '').trim();
    const body = { purpose, minutes };
    if (purpose === 'course') {
      body.role = 'student';
      body.courseId = acCourseEl ? (selectVal(acCourseEl) || '') : '';
      const c = allCourses().find(x => x.id === body.courseId);
      body.teacher = (c && c.teachers && c.teachers[0]) || (remote.user && remote.user.name) || '';
      const cls = (typeof CLASS_OPTIONS !== 'undefined' ? CLASS_OPTIONS : []).find(x => x.id === (acClassEl ? selectVal(acClassEl) : ''));
      if (cls) { body.cls = cls.name; body.clsId = cls.id; body.time = cls.time; body.room = cls.room; }
      body.uses = usesRaw ? Number(usesRaw) : 'students';
    } else {
      body.role = selectVal($('#ac-role')) || 'teacher';
      body.uses = Math.max(1, Math.round(Number(usesRaw || 1)));
      const picked = $$('#ac-perms input[data-ac-perm]:checked').map(cb => cb.dataset.acPerm);
      if (picked.length || $('#ac-perms')) body.perms = picked;
      const sh = $$('#ac-shared option:checked').map(o => Number(o.value)).filter(v => v > 0);
      if (sh.length && can('codes.manage')) body.shared = sh;
    }
    try {
      const res = await api('/api/admin/codes', { method: 'POST', body });
      /* Plaintext kod diňe döredilen pursatda görkezilýär (soň saklanan hash okalmaz) */
      toast('Kod döredildi: ' + res.code.code + ' — ýazyp alyň, soň görkezilmez');
      await loadAdminData();
      showCodeQr(res.code.code);
    } catch (err) {
      toast(err.message || 'Kod döredilmedi');
    }
  });
}

/* Kurslar ekrany: «Kod bilen ýazyl» — okuwçy kurs kodyny girýär */
const courseCodeBtn = $('#course-code-btn');
if (courseCodeBtn) courseCodeBtn.addEventListener('click', () => {
  openModal('Kod bilen ýazyl', `
    <form class="t-form" id="cc-form" novalidate>
      <div class="field">
        <label for="cc-code">Kurs kody (BILIM-XXXX-XXXX)</label>
        <input id="cc-code" type="text" autocomplete="off" autocapitalize="characters" placeholder="BILIM-XXXX-XXXX">
        <p class="err" id="err-cc" aria-live="polite"></p>
      </div>
      <p class="login-note" id="cc-note">Mugallymyň beren kurs kody bilen kursa ýazylýarsyňyz.</p>
      <div class="form-foot"><button class="btn primary" type="submit">Ýazyl</button></div>
    </form>`);
  const form = $('#cc-form');
  const input = $('#cc-code');
  if (input && input.focus) input.focus();
  if (form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const errEl = $('#err-cc');
    const code = (input ? input.value : '').trim().toUpperCase();
    if (!code) { if (errEl) errEl.textContent = 'Kody giriziň.'; return; }
    try {
      const res = await api('/api/enroll/code', { method: 'POST', body: { code } });
      if (res.enroll && remote.data) remote.data.enroll = res.enroll;
      else { try { await refreshRemote(); } catch (e2) { /* yok */ } }
      closeModal();
      mutate(d => { d.xp = (d.xp || 0) + XP.enroll; });
      renderAll();
      toast('Kursa ýazyldyňyz: ' + ((res.course && res.course.title) || '') + ' · +' + XP.enroll + ' XP');
    } catch (err) {
      if (errEl) errEl.textContent = err.message || 'Kod kabul edilmedi';
      if (input) input.setAttribute('aria-invalid', 'true');
    }
  });
});

if (adminUserSearch) {
  let adminSearchTimer = null;
  adminUserSearch.addEventListener('input', () => {
    if (adminSearchTimer) clearTimeout(adminSearchTimer);
    adminSearchTimer = setTimeout(loadAdminData, 250);
  });
}

/* --- Mazmun (DB) CRUD: kurs, sapak, synag, çäre, kitap, oýun, otag --- */
const CT_KINDS = [['course', 'Kurslar'], ['lesson', 'Wideo sapaklar'], ['exam', 'Synaglar'], ['event', 'Çäreler'], ['book', 'Kitaplar'], ['game', 'Kiçi oýunlar'], ['room', 'Çat otaglar']];
const CT_SECTION = { course: 'courses', lesson: 'lessons', exam: 'exams', event: 'events', book: 'books', game: 'games', room: 'rooms' };
const CONTENT_SCHEMA = {
  course: [['id', 'ID (slug)', 'text'], ['title', 'Ady', 'text'], ['sub', 'Sub', 'text'], ['cat', 'Kategoriýa ID', 'text'],
    ['catName', 'Kategoriýa ady', 'text'], ['code', 'Kod', 'text'], ['band', 'Band', 'text'], ['level', 'Dereje', 'text'],
    ['modules', 'Modul sany', 'number'], ['fig', 'Figur', 'text'], ['lead', 'Gysga beýan', 'textarea'],
    ['text', 'Doly beýan', 'textarea'], ['what', 'Nämeleri öwrenersiňiz (setir-setir)', 'lines'],
    ['teachers', 'Mugallymlar (setir-setir)', 'lines']],
  lesson: [['id', 'ID', 'text'], ['title', 'Ady', 'text'], ['sub', 'Sub', 'text'],
    ['webm', 'WebM faýly (ýükle ýa-da ýol)', 'file:video'], ['mp4', 'MP4 faýly (ýükle ýa-da ýol)', 'file:video']],
  exam: [['id', 'ID', 'text'], ['title', 'Ady', 'text'], ['sub', 'Sub', 'text'], ['cat', 'Kategoriýa', 'text'],
    ['bank', 'Banka ady', 'text'], ['code', 'Güvenlik kody', 'text'], ['motif', 'Motif', 'text'], ['date', 'Sene', 'text'],
    ['time', 'Wagt', 'text'], ['room', 'Otag', 'text'], ['minutes', 'Minut', 'number'], ['lead', 'Gysga beýan', 'textarea'],
    ['what', 'Nämeler (setir-setir)', 'lines'],
    ['questions', 'Soraglar (sorag · 4 jogap · dogrusy · bal · sekunt)', 'questions']],
  event: [['id', 'ID', 'text'], ['title', 'Ady', 'text'], ['date', 'Sene', 'text'], ['time', 'Wagt', 'text'],
    ['place', 'Ýer', 'text'], ['capacity', 'Orun sany', 'number'], ['lead', 'Gysga beýan', 'textarea'],
    ['description', 'Giňişleýin beýan', 'textarea'], ['summary', 'Gysgaça (setir-setir)', 'lines'],
    ['what', 'Nämeler (setir-setir)', 'lines'], ['cover', 'Muqawa suraty', 'file:image'], ['svg', 'SVG', 'textarea']],
  book: [['title', 'Ady', 'text'], ['author', 'Awtory', 'text'], ['level', 'Dereje', 'text'],
    ['description', 'Beýan (2–3 sözlem)', 'textarea'], ['cover', 'Muqawa suraty', 'file:image'],
    ['pdf', 'PDF faýly', 'file:pdf'], ['motif', 'Motif', 'text'],
    ['info', 'Özet maglumat (JSON: summary, points, words, questions)', 'json']],
  game: [['name', 'Ady', 'text'], ['play', 'Oýun ID (memory / math)', 'text'], ['svg', 'SVG', 'textarea']],
  room: [['name', 'Otag ady', 'text'], ['members', 'Esas agza sany', 'number']]
};
const ctKindEl = $('#ct-kind');
const ctListEl = $('#ct-list');
let ctAll = { courses: [], lessons: [], exams: [], events: [], books: [], games: [], rooms: [] };

function ctKind() { return ctKindEl && typeof selectVal === 'function' ? (selectVal(ctKindEl) || 'course') : 'course'; }
function ctInit() {
  if (!ctKindEl) return;
  const kinds = CT_KINDS.filter(k => can('content.' + k[0]));
  const list = kinds.length ? kinds : CT_KINDS;
  const html = list.map(k => `<option value="${k[0]}">${esc(k[1])}</option>`).join('');
  if (ctKindEl.innerHTML !== html) ctKindEl.innerHTML = html;
  ctKindEl.disabled = !kinds.length;
}
function ctItems() { return (ctAll[CT_SECTION[ctKind()]] || []); }
function ctLabel(item) { return item.title || item.name || ('#' + item._id); }
function ctMeta(kind, item) {
  if (kind === 'course') return [item.code, item.level, (item.modules || 0) + ' modul'].filter(Boolean).join(' · ');
  if (kind === 'lesson') return item.sub || item.mp4 || '';
  if (kind === 'exam') return [item.date, item.time, item.code ? ('kod ' + item.code) : '',
    Array.isArray(item.questions) ? item.questions.length + ' sorag' : ''].filter(Boolean).join(' · ');
  if (kind === 'event') return [item.date, item.time, item.place].filter(Boolean).join(' · ');
  if (kind === 'book') return [item.author, item.level, item.pdf ? 'PDF bar' : ''].filter(Boolean).join(' · ');
  if (kind === 'game') return item.play ? ('oýun: ' + item.play) : 'ýapyk';
  if (kind === 'room') return (item.members || 0) + ' agza';
  return '';
}
function renderContentAdmin() {
  if (!ctListEl) return;
  const kind = ctKind();
  const list = ctItems();
  if (!can('content.' + kind)) {
    ctListEl.innerHTML = '<p class="empty-hint">Bu görnüş üçin izin ýok.</p>';
    return;
  }
  ctListEl.innerHTML = list.length ? list.map(it => {
    const editable = it._canEdit === true;
    const owner = it._owner && it._owner.name ? it._owner.name : '';
    const shareBtn = (editable && can('content.share'))
      ? `<button class="btn ghost sm" type="button" data-ct-share="${it._id}">Paýlaş</button>` : '';
    const editBtns = editable
      ? `<button class="btn ghost sm" type="button" data-ct-edit="${it._id}">Üýtget</button>
         <button class="btn ghost sm" type="button" data-ct-del="${it._id}">Poz</button>`
      : '<span class="pill">Diňe okamak</span>';
    return `
    <article class="ac-row">
      <div class="ac-main">
        <b class="ac-code">${esc(ctLabel(it))}</b>
        <span class="ac-meta">${esc(ctMeta(kind, it))}${owner ? ' · eýesi: ' + esc(owner) : ''}</span>
      </div>
      <div class="ac-actions">${shareBtn}${editBtns}</div>
    </article>`;
  }).join('') : '<p class="empty-hint">Bu görnüşde ýazgy ýok.</p>';
}
async function loadContentAdmin() {
  ctInit();
  if (!ctListEl) return;
  try { ctAll = await api('/api/content'); } catch (e) { /* yok */ }
  renderContentAdmin();
}
function ctFind(id) { return ctItems().find(x => x._id === Number(id)) || null; }
async function refreshContentEverywhere() {
  try { applyContent(await api('/api/content')); } catch (e) { /* yok */ }
  renderAll();
  await loadContentAdmin();
}
/* ---------- Mazmun formasy: meýdanlar, sorag redaktory, faýl, AI ---------- */
function ctFieldHtml(key, label, type, val) {
  if (type === 'questions') {
    return `<div class="field"><label>${esc(label)}</label>
      <div class="ct-q-list" id="ct-q-list"></div>
      <button class="btn ghost sm" type="button" id="ct-q-add">+ Sorag goş</button>
      <p class="login-note">Her sorag: sorag · 4 jogap · dogrusy · bal (1–5) · sekunt (30–180).</p></div>`;
  }
  if (String(type).startsWith('file:')) {
    const kindOfFile = String(type).slice(5);
    const accept = kindOfFile === 'image' ? 'image/*' : kindOfFile === 'pdf' ? 'application/pdf' : 'video/*';
    return `<div class="field"><label for="ct-f-${key}">${esc(label)}</label>
      <input id="ct-f-${key}" type="text" value="${esc(val === undefined || val === null ? '' : String(val))}" placeholder="uploads/… ýa-da faýl saýlaň">
      <input type="file" accept="${accept}" data-ct-file="${esc(key)}" aria-label="${esc(label)} — faýl saýla">
      <p class="login-note" data-ct-file-note="${esc(key)}"></p></div>`;
  }
  let text = '';
  if (type === 'lines') text = Array.isArray(val) ? val.join('\n') : '';
  else if (type === 'json') text = val === undefined ? '' : JSON.stringify(val, null, 1);
  else text = val === undefined || val === null ? '' : String(val);
  const control = (type === 'textarea' || type === 'lines' || type === 'json')
    ? `<textarea id="ct-f-${key}" rows="${type === 'json' ? 6 : 3}">${esc(text)}</textarea>`
    : `<input id="ct-f-${key}" type="${type === 'number' ? 'number' : 'text'}" value="${esc(text)}">`;
  return `<div class="field"><label for="ct-f-${key}">${esc(label)}</label>${control}</div>`;
}

function ctQRow(q) {
  const opts = Array.isArray(q && q.options) ? q.options : [];
  const optVal = i => esc(opts[i] || '');
  const sel = n => (Number(q && q.correct) === n ? 'selected' : '');
  return `<div class="ct-q" data-q>
    <input type="text" data-q-text placeholder="Sorag teksti" value="${esc((q && q.q) || '')}">
    <div class="ct-q-opts">
      <input type="text" data-q-opt="0" placeholder="1-nji jogap" value="${optVal(0)}">
      <input type="text" data-q-opt="1" placeholder="2-nji jogap" value="${optVal(1)}">
      <input type="text" data-q-opt="2" placeholder="3-nji jogap" value="${optVal(2)}">
      <input type="text" data-q-opt="3" placeholder="4-nji jogap" value="${optVal(3)}">
    </div>
    <div class="ct-q-meta">
      <label>Dogrusy <select data-q-correct><option value="0" ${sel(0)}>1</option><option value="1" ${sel(1)}>2</option><option value="2" ${sel(2)}>3</option><option value="3" ${sel(3)}>4</option></select></label>
      <label>Bal <input type="number" data-q-points min="1" max="5" value="${Number((q && q.points) || 1)}"></label>
      <label>Sekunt <input type="number" data-q-sec min="30" max="180" value="${Number((q && q.seconds) || 60)}"></label>
      <button class="btn ghost sm" type="button" data-q-del aria-label="Sorage poz">✕</button>
    </div>
  </div>`;
}

function ctCollectQuestions() {
  return $$('#ct-q-list [data-q]').map(row => {
    const val = sel => { const el = row.querySelector(sel); return el ? el.value : ''; };
    const options = [0, 1, 2, 3].map(i => val('[data-q-opt="' + i + '"]').trim()).filter(Boolean);
    return {
      q: val('[data-q-text]').trim(), options,
      correct: Number(val('[data-q-correct]') || 0),
      points: Math.max(1, Math.min(5, Number(val('[data-q-points]') || 1))),
      seconds: Math.max(30, Math.min(180, Number(val('[data-q-sec]') || 60)))
    };
  }).filter(x => x.q && x.options.length >= 2);
}

async function ctUploadFile(file) {
  if (!file) throw new Error('faýl saýlanmady');
  if (file.size > 3 * 1024 * 1024) throw new Error('Faýl örän uly (3 MB çäk)');
  const dataUrl = await readFileDataUrl(file);
  return api('/api/upload', { method: 'POST', timeout: 60000, body: { name: file.name, type: file.type || 'application/octet-stream', data: dataUrl } });
}

function ctApplyDraft(schema, obj) {
  (schema || []).forEach(([key, , type]) => {
    if (!(key in obj)) return;
    const v = obj[key];
    if (type === 'questions') {
      const list = $('#ct-q-list');
      if (list && Array.isArray(v) && v.length) list.innerHTML = v.map(ctQRow).join('');
      return;
    }
    const el = $('#ct-f-' + key);
    if (!el) return;
    if (type === 'lines') el.value = Array.isArray(v) ? v.join('\n') : String(v || '');
    else if (type === 'json') el.value = typeof v === 'string' ? v : JSON.stringify(v, null, 1);
    else el.value = v === null || v === undefined ? '' : String(v);
  });
}

async function ctAiFill(kind, schema) {
  if (apiState.mode !== 'server') { toast('AI diňe serwer modunda işleýär'); return; }
  const titleEl = $('#ct-f-title') || $('#ct-f-name');
  const title = titleEl ? titleEl.value.trim() : '';
  const note = $('#ct-ai-note');
  const keys = (schema || []).filter(([k]) => k !== 'id').map(([k, , t]) => k + ' (' + String(t).replace('file:', 'faýl:') + ')');
  const prompt = 'Görnüş: ' + kind + '. Ady: ' + (title || '—') + '. JSON şemasy (açar atlary): ' + keys.join(', ') + '. Diňe JSON obýekt gaýtar.';
  if (note) note.textContent = 'AI taslama ýazýar…';
  try {
    const res = await api('/api/ai', {
      method: 'POST',
      timeout: 70000,
      body: { mode: 'content_draft', kind, messages: [{ role: 'user', content: prompt }] }
    });
    const raw = String((res && res.reply) || '').replace(/```[a-zA-Z]*/g, '').trim();
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('AI JSON gaýtarmady');
    const obj = JSON.parse(raw.slice(start, end + 1));
    ctApplyDraft(schema, obj);
    if (note) note.textContent = 'AI doldurdy — seredip ýatda saklaň.';
    toast('AI taslamasy taýýar — barlaň we ýatda saklaň');
  } catch (err) {
    if (note) note.textContent = 'AI jogap bermedi: ' + (err.message || '');
    toast(err.message || 'AI jogap bermedi');
  }
}

/* Ortak erişim: mazmuny beýleki mugallymlara paýlaşmak */
async function openShareModal(id) {
  let shares = [];
  try {
    const res = await api('/api/admin/content/' + id + '/share');
    shares = res.shares || [];
  } catch (e) { /* yok */ }
  const item = Object.values(ctAll).flat().find(x => x._id === Number(id));
  openModal('Ortak erişim: ' + (item ? ctLabel(item) : '#' + id), `
    <div class="share-box">
      <p class="login-note">Paýlaşylan mugallymlar bu mazmuny üýtgedip we pozup bilýär (meselem bir çäre üçin iki mugallym).</p>
      <div class="ac-list" id="share-list">${shares.length ? shares.map(s => `
        <article class="ac-row">
          <div class="ac-main">
            <b class="ac-code" translate="no">${esc(s.code || s.email)}</b>
            <span class="ac-meta">${esc(s.email)}${s.name ? ' · ' + esc(s.name) : ''} · ${esc(roleName(s.role))}</span>
          </div>
          <div class="ac-actions"><button class="btn ghost sm" type="button" data-share-del="${s.userId}">Aýyr</button></div>
        </article>`).join('') : '<p class="empty-hint">Heniz paýlaşylan ýok.</p>'}</div>
      <form class="t-form" id="share-form" novalidate>
        <div class="field">
          <label for="share-who">Mugallymyň e-poçtasy ýa-da ID-si</label>
          <input id="share-who" type="text" autocomplete="off" placeholder="mugallym@bilim.tm ýa-da 123456">
          <p class="err" id="err-share" aria-live="polite"></p>
        </div>
        <div class="form-foot"><button class="btn primary" type="submit">Paýlaş</button></div>
      </form>
    </div>`);
  const reopen = async () => { closeModal(); await openShareModal(id); };
  const form = $('#share-form');
  if (form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const input = $('#share-who');
    const who = input ? input.value.trim() : '';
    const errEl = $('#err-share');
    if (!who) { if (errEl) errEl.textContent = 'E-poçta ýa-da ID giriziň.'; return; }
    try {
      const res = await api('/api/admin/content/' + id + '/share', { method: 'POST', body: { identifier: who } });
      toast('Paýlaşyldy: ' + (res.email || who));
      await reopen();
    } catch (err) {
      if (errEl) errEl.textContent = err.message || 'Paýlaşyp bolmady';
    }
  });
  $$('#share-list [data-share-del]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        await api('/api/admin/content/' + id + '/share/' + btn.dataset.shareDel, { method: 'DELETE' });
        toast('Paýlaşma aýryldy');
        await reopen();
      } catch (err) { toast(err.message || 'Aýryp bolmady'); }
    });
  });
}

function openContentForm(kind, item) {
  const schema = CONTENT_SCHEMA[kind] || [];
  const rows = schema.map(([key, label, type]) => ctFieldHtml(key, label, type, item ? item[key] : undefined)).join('');
  const title = (item ? 'Üýtget: ' : 'Goş: ') + ((CT_KINDS.find(k => k[0] === kind) || ['', ''])[1]);
  openModal(title, `
    <form class="t-form ct-form" id="ct-form" novalidate>
      <div class="ct-ai-bar">
        <button class="btn ghost sm" type="button" id="ct-ai">✨ AI bilen doldur</button>
        <span class="login-note" id="ct-ai-note">Ady ýazyň — AI galan meýdanlary taslama bilen doldurar (seredip ýatda saklaň).</span>
      </div>
      ${rows}
      <p class="err" id="err-ct" aria-live="polite"></p>
      <div class="form-foot">
        <button class="btn primary" type="submit">Ýatda sakla</button>
        <button class="btn ghost" type="button" id="ct-cancel">Yzyna</button>
      </div>
    </form>`);
  const form = $('#ct-form');
  const cancel = $('#ct-cancel');
  if (cancel) cancel.addEventListener('click', closeModal);
  const qList = $('#ct-q-list');
  if (qList) {
    const startQ = item && Array.isArray(item.questions) ? item.questions : [];
    qList.innerHTML = (startQ.length ? startQ : [{}]).map(ctQRow).join('');
    const addQ = $('#ct-q-add');
    if (addQ) addQ.addEventListener('click', () => { qList.insertAdjacentHTML('beforeend', ctQRow({})); });
    qList.addEventListener('click', e => {
      const del = e.target.closest('[data-q-del]');
      if (del) { const row = del.closest('[data-q]'); if (row) row.remove(); }
    });
  }
  $$('#ct-form [data-ct-file]').forEach(inp => {
    inp.addEventListener('change', async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const key = inp.dataset.ctFile;
      const note = $(`[data-ct-file-note="${key}"]`);
      if (note) note.textContent = 'Ýüklenýär…';
      try {
        const res = await ctUploadFile(file);
        const target = $('#ct-f-' + key);
        if (target) target.value = res.url;
        if (note) note.textContent = 'Ýüklendi: ' + res.name + ' (' + Math.round(res.size / 1024) + ' KB)';
        toast('Faýl ýüklendi: ' + res.name);
      } catch (err) {
        if (note) note.textContent = err.message || 'Ýüklenmedi';
        toast(err.message || 'Faýl ýüklenmedi');
      }
    });
  });
  const aiBtn = $('#ct-ai');
  if (aiBtn) aiBtn.addEventListener('click', () => ctAiFill(kind, schema));
  if (form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const errEl = $('#err-ct');
    const data = {};
    for (const [key, , type] of schema) {
      if (type === 'questions') { data[key] = ctCollectQuestions(); continue; }
      const el = $('#ct-f-' + key);
      if (!el) continue;
      const raw = el.value;
      if (type === 'number') data[key] = Number(raw || 0);
      else if (type === 'lines') data[key] = raw.split('\n').map(s => s.trim()).filter(Boolean);
      else if (type === 'json') {
        if (!raw.trim()) { data[key] = {}; continue; }
        try { data[key] = JSON.parse(raw); } catch (ex) { if (errEl) errEl.textContent = 'JSON nädogry: ' + key; return; }
      } else data[key] = raw.trim();
    }
    try {
      if (item && item._id) await api('/api/admin/content/' + item._id, { method: 'PUT', body: { data } });
      else await api('/api/admin/content', { method: 'POST', body: { kind, data } });
      closeModal();
      toast('Saklandy');
      await refreshContentEverywhere();
    } catch (err) {
      if (errEl) errEl.textContent = err.message || 'Saklanmady';
      toast(err.message || 'Saklanmady');
    }
  });
}
if (ctKindEl) ctKindEl.addEventListener('change', renderContentAdmin);
const ctAddBtn = $('#ct-add');
if (ctAddBtn) ctAddBtn.addEventListener('click', () => {
  const kind = ctKind();
  if (!can('content.' + kind)) { toast('Bu görnüş üçin izin ýok'); return; }
  openContentForm(kind, null);
});
const ctReloadBtn = $('#ct-reload');
if (ctReloadBtn) ctReloadBtn.addEventListener('click', loadContentAdmin);

document.addEventListener('click', async e => {
  const qrBtn = e.target.closest ? e.target.closest('[data-ac-qr]') : null;
  if (qrBtn) { showCodeQr(qrBtn.dataset.acQr); return; }
  const copyBtn = e.target.closest ? e.target.closest('[data-ac-copy]') : null;
  if (copyBtn) {
    const val = copyBtn.dataset.acCopy || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(val);
      toast('Kod kopiýa edildi');
    } catch (err) { toast('Kopiýa edip bolmady'); }
    return;
  }
  const revBtn = e.target.closest ? e.target.closest('[data-ac-revoke]') : null;
  if (revBtn) {
    try {
      await api('/api/admin/codes/' + revBtn.dataset.acRevoke, { method: 'DELETE' });
      toast('Kod iptal edildi');
      await loadAdminData();
    } catch (err) { toast(err.message || 'Iptal edilmedi'); }
    return;
  }
  const ctShare = e.target.closest ? e.target.closest('[data-ct-share]') : null;
  if (ctShare) { openShareModal(ctShare.dataset.ctShare); return; }
  const ctEdit = e.target.closest ? e.target.closest('[data-ct-edit]') : null;
  if (ctEdit) {
    const it = ctFind(ctEdit.dataset.ctEdit);
    if (it && it._canEdit !== false) openContentForm(ctKind(), it);
    else toast('Bu ýazgyny üýtgetmek hukugyňyz ýok');
    return;
  }
  const ctDel = e.target.closest ? e.target.closest('[data-ct-del]') : null;
  if (ctDel) {
    try {
      await api('/api/admin/content/' + ctDel.dataset.ctDel, { method: 'DELETE' });
      toast('Pozuldy');
      await refreshContentEverywhere();
    } catch (err) { toast(err.message || 'Pozulmady'); }
    return;
  }
  const upBtn = e.target.closest ? e.target.closest('[data-user-perms]') : null;
  if (upBtn) { openUserPermsModal(upBtn.dataset.userPerms); return; }
  const roleBtn = e.target.closest ? e.target.closest('[data-role-set]') : null;
  if (roleBtn) {
    if (!can('users.role')) { toast('Rol bellemek hukugyňyz ýok'); return; }
    try {
      await api('/api/admin/role', { method: 'POST', body: { id: Number(roleBtn.dataset.roleSet), role: roleBtn.dataset.roleValue } });
      toast('Rol üýtgedildi: ' + roleName(roleBtn.dataset.roleValue));
      await loadAdminData();
      renderTeacher();
    } catch (err) { toast(err.message || 'Rol üýtgedilmedi'); }
    return;
  }
});

if (tCourseForm) {
  tCourseForm.addEventListener('submit', async e => {
    e.preventDefault();
    const titleEl = $('#c-title');
    const modEl = $('#c-modules');
    const title = titleEl.value.trim();
    const modules = Math.round(Number(modEl.value));
    let ok = true;

    const errTitle = $('#err-c-title');
    if (title.length < 3) {
      errTitle.textContent = 'Kursyň ady azyndan 3 nyşan bolmaly.';
      titleEl.setAttribute('aria-invalid', 'true');
      ok = false;
    } else { errTitle.textContent = ''; titleEl.removeAttribute('aria-invalid'); }

    const errMod = $('#err-c-modules');
    if (!Number.isFinite(modules) || modules < 1 || modules > 12) {
      errMod.textContent = 'Modul sany 1–12 aralygynda bolmaly.';
      modEl.setAttribute('aria-invalid', 'true');
      ok = false;
    } else { errMod.textContent = ''; modEl.removeAttribute('aria-invalid'); }

    if (!ok) { toast('Formada ýalňyş bar'); return; }

    const user = currentUser();
    const level = $('#c-level').value;
    const startAt = $('#c-start-date').value;
    const durationMonths = Math.round(Number($('#c-duration-months').value));
    const teacherId = Number($('#c-teacher').value || (user && user.id) || 0);
    if (!startAt || !Number.isFinite(durationMonths) || durationMonths < 1 || durationMonths > 36) {
      toast('Başlangyç senesini we 1–36 aý dowamlylygy saýlaň'); return;
    }
    if (apiState.mode === 'server') {
      try {
        const res = await api('/api/courses', { method: 'POST', body: { title, code: codeOf(title), level, modules, startAt, durationMonths, teacherId } });
        remote.courses = remote.courses.concat([res.course]);
      } catch (err) {
        toast(err.message || 'Kurs goşulmady');
        return;
      }
    } else {
      const list = customCourses();
      list.push({
        id: 'c-' + Date.now().toString(36),
        code: codeOf(title),
        title,
        sub: '(Mugallym kursy)',
        level,
        modules,
        fig: 'book',
        by: sessionEmail(),
        byName: user ? user.name : 'Mugallym',
        teachers: user ? [user.name] : [],
        startDate: startAt.slice(0, 10), startAt, durationMonths
      });
      writeJSON(K_COURSES, list);
    }
    if (typeof tCourseForm.reset === 'function') tCourseForm.reset();
    renderCourses(); renderHome(); renderMyCourses(); renderTeacher();
    toast('Kurs goşuldy: ' + title);
  });
}

if (tEventForm) {
  tEventForm.addEventListener('submit', async e => {
    e.preventDefault();
    const titleEl = $('#e-title');
    const dateEl = $('#e-date');
    const title = titleEl.value.trim();
    const date = dateEl.value.trim();
    let ok = true;

    const errTitle = $('#err-e-title');
    if (title.length < 3) {
      errTitle.textContent = 'Çäräniň ady azyndan 3 nyşan bolmaly.';
      titleEl.setAttribute('aria-invalid', 'true');
      ok = false;
    } else { errTitle.textContent = ''; titleEl.removeAttribute('aria-invalid'); }

    const errDate = $('#err-e-date');
    if (date.length < 3) {
      errDate.textContent = 'Senäni ýazyň (örn. 20 Ýanwar, 2027).';
      dateEl.setAttribute('aria-invalid', 'true');
      ok = false;
    } else { errDate.textContent = ''; dateEl.removeAttribute('aria-invalid'); }

    if (!ok) { toast('Formada ýalňyş bar'); return; }

    const user = currentUser();
    if (apiState.mode === 'server') {
      try {
        const res = await api('/api/events', { method: 'POST', body: { title, date, svg: EVENT_SVG } });
        remote.events = remote.events.concat([res.event]);
      } catch (err) {
        toast(err.message || 'Çäre goşulmady');
        return;
      }
    } else {
      const list = customEvents();
      list.push({
        id: 'e-' + Date.now().toString(36),
        title,
        date,
        svg: EVENT_SVG,
        by: sessionEmail(),
        byName: user ? user.name : 'Mugallym'
      });
      writeJSON(K_EVENTS, list);
    }
    if (typeof tEventForm.reset === 'function') tEventForm.reset();
    renderEvents(); renderTeacher(); renderHome();
    toast('Çäre goşuldy: ' + title);
  });
}

document.addEventListener('click', async e => {
  const delCourse = e.target.closest('[data-del-course]');
  if (delCourse) {
    const id = delCourse.dataset.delCourse;
    if (apiState.mode === 'server') {
      try {
        await api('/api/courses/' + encodeURIComponent(id), { method: 'DELETE' });
        remote.courses = remote.courses.filter(c => c.id !== id);
      } catch (err) { toast('Pozup bolmady'); return; }
    } else {
      writeJSON(K_COURSES, customCourses().filter(c => c.id !== id));
    }
    renderCourses(); renderTeacher(); renderHome(); renderMyCourses();
    toast('Kurs pozuldy');
    return;
  }
  const delEvent = e.target.closest('[data-del-event]');
  if (delEvent) {
    const id = delEvent.dataset.delEvent;
    if (apiState.mode === 'server') {
      try {
        await api('/api/events/' + encodeURIComponent(id), { method: 'DELETE' });
        remote.events = remote.events.filter(ev => ev.id !== id);
      } catch (err) { toast('Pozup bolmady'); return; }
    } else {
      writeJSON(K_EVENTS, customEvents().filter(ev => ev.id !== id));
    }
    renderEvents(); renderTeacher(); renderHome();
    toast('Çäre pozuldy');
  }
});

/* ------------------------------------------------------------
   Canly ýoklama sessiýasy (mugallym/ýönetim) — QR/kod + konum
   ------------------------------------------------------------ */
const attS = { sessions: [], active: null, roster: [], busy: false };
const attSForm = $('#att-s-form');

function attSClassOptions() {
  return (typeof CLASS_OPTIONS !== 'undefined' && Array.isArray(CLASS_OPTIONS)) ? CLASS_OPTIONS : [];
}

function geoposition() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Brauzer konumy goldamaýar'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) }),
      e => reject(new Error(e && e.code === 1 ? 'Konum rugsady berilmedi' : 'Konum anyklanmady')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });
}

function attSStateLabel(st) {
  return st === 'open' ? 'işjeň'
    : st === 'scheduled' ? 'meýilleşdirilen'
      : st === 'expired' ? 'möhleti gutardy' : 'ýapyk';
}

function attSFillForm() {
  const cSel = $('#att-s-course');
  if (cSel) {
    const cur = cSel.value;
    const meId = (remote.user || {}).id;
    const list = allCourses().slice().sort((a, b) => {
      const am = (a._owner && a._owner.id === meId) ? 0 : 1;
      const bm = (b._owner && b._owner.id === meId) ? 0 : 1;
      return am - bm;
    });
    const html = list.map(c => `<option value="${esc(c.id)}">${esc(c.title + (c.sub ? ' ' + c.sub : ''))}</option>`).join('');
    if (cSel.innerHTML !== html) cSel.innerHTML = html;
    if (cur) cSel.value = cur;
  }
  const clSel = $('#att-s-class');
  if (clSel && !clSel.children.length) {
    clSel.innerHTML = attSClassOptions().map(c =>
      `<option value="${esc(c.id)}">${esc(c.name + ' · ' + c.time + ' · ' + c.room)}</option>`).join('');
  }
}

function attSHistoryHtml() {
  const list = attS.sessions || [];
  if (!list.length) return '';
  return `<section class="section">
      <div class="section-head">
        <h2>Sessiýalar</h2>
        <p>Iň soňky 30 sessiýa — işjeňlerini dolandyryp bilersiňiz.</p>
      </div>
      <div class="ac-list">${list.map(s => `
        <article class="ac-row">
          <div class="ac-main">
            <b class="ac-code">${esc(s.courseTitle)}${s.cls ? ' · ' + esc(s.cls) : ''}</b>
            <span class="ac-meta" translate="no">${esc(s.code)} · ${esc(attSStateLabel(s.state))} · ${s.geoOn ? 'konum: ' + s.radiusM + ' m' : 'konumsuz'} · ${esc(s.teacherName || '')}</span>
          </div>
          <div class="ac-actions">
            <button class="btn ghost sm" type="button" data-att-s-view="${s.id}">${s.state === 'open' ? 'Açmak' : 'Görmek'}</button>
          </div>
        </article>`).join('')}</div>
    </section>`;
}

function renderAttLiveBox() {
  const liveCard = $('#att-s-live');
  const box = $('#att-s-live-box');
  if (!liveCard || !box) return;
  const s = attS.active;
  if (!s) { liveCard.hidden = true; box.innerHTML = ''; return; }
  liveCard.hidden = false;
  const url = location.origin + location.pathname + '#att?code=' + encodeURIComponent(s.code);
  const qr = (typeof window !== 'undefined' && window.BILIMQR) ? window.BILIMQR.svg(url, 190) : '';
  const roster = attS.roster || s.roster || [];
  box.innerHTML = `
    <div class="att-live-head">
      ${qr ? `<div class="att-qr">${qr}</div>` : ''}
      <div class="att-live-code">
        <span class="pill">${esc(attSStateLabel(s.state))}</span>
        <b class="att-code-big" translate="no">${esc(s.code)}</b>
        <small>${esc(s.courseTitle)}${s.cls ? ' · ' + esc(s.cls) : ''} · ${s.minutesLeft} minut galdy</small>
        <small>${s.geoOn ? 'Konum mody AÇYK · radius ' + s.radiusM + ' m' : 'Konum mody öçük'}</small>
        <div class="row">
          ${s.status === 'open' ? `
            <button class="btn ghost sm" type="button" data-att-s-geo="${s.geoOn ? '0' : '1'}">${s.geoOn ? 'Konum moduny öçür' : 'Konum moduny aç'}</button>
            <button class="btn ghost sm" type="button" data-att-s-extend="15">+15 minut</button>
            <button class="btn ghost sm" type="button" data-att-s-close="${s.id}">Ýoklamany ýap</button>` : ''}
          <button class="btn ghost sm" type="button" data-att-s-refresh="1">Täzele</button>
        </div>
      </div>
    </div>
    <ul class="att-roster">${roster.map(r => `
      <li class="att-roster-row">
        <span class="att-roster-who"><b>${esc(r.name || r.email)}</b><small>${esc(r.code || r.email)}${r.enrolled ? '' : ' · ýazylmadyk'}</small></span>
        <span class="att-roster-mark">${r.mark
          ? `<span class="att-badge ${esc(r.mark.status)}">${esc(ATT_STATUS[r.mark.status] || r.mark.status)}${r.mark.method === 'manual' ? ' (elle)' : ''}</span>`
          : '<span class="att-badge">—</span>'}</span>
        <span class="att-roster-actions">
          ${['present', 'late', 'absent', 'excused'].map(st => `<button class="btn ghost sm${r.mark && r.mark.status === st ? ' on' : ''}" type="button" data-att-mark="${s.id}" data-att-user="${r.userId}" data-att-status="${st}" title="${esc(ATT_STATUS[st])}">${esc(ATT_STATUS[st])}</button>`).join('')}
        </span>
      </li>`).join('') || '<li class="empty-hint">Okuwçy ýok — kursa ýazylan okuwçy tapylmady.</li>'}</ul>`;
}

async function loadAttSessions() {
  if (apiState.mode !== 'server' || !can('attendance.session')) return;
  attSFillForm();
  try {
    const res = await api('/api/attendance/sessions');
    attS.sessions = res.sessions || [];
  } catch (e) { /* yok */ }
  const keep = attS.active ? attS.sessions.find(s => s.id === attS.active.id) : null;
  const openOnes = attS.sessions.filter(s => s.state === 'open' || s.state === 'scheduled');
  attS.active = keep || openOnes[0] || attS.sessions[0] || null;
  attS.roster = attS.active ? (attS.active.roster || []) : [];
  renderAttLiveBox();
  const hist = $('#att-s-history');
  if (hist) hist.innerHTML = attSHistoryHtml();
}

if (attSForm) {
  attSForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (apiState.mode !== 'server') { toast('Canly ýoklama diňe serwer modunda işleýär'); return; }
    if (attS.busy) return;
    const errEl = $('#err-att-s');
    const courseId = selectVal($('#att-s-course'));
    const clsId = selectVal($('#att-s-class'));
    const cls = attSClassOptions().find(x => x.id === clsId);
    const minutes = Number(selectVal($('#att-s-minutes')) || 45);
    const radiusM = Number(($('#att-s-radius') || {}).value || 80);
    const geoOn = $('#att-s-geo') ? $('#att-s-geo').checked : true;
    if (!courseId) { if (errEl) errEl.textContent = 'Kurs saýlaň.'; return; }
    const body = { courseId, minutes, radiusM, geoOn, cls: cls ? cls.name : '', clsId: cls ? cls.id : '' };
    attS.busy = true;
    try {
      if (geoOn) {
        if (errEl) errEl.textContent = 'Konum alynýar…';
        const p = await geoposition();
        body.lat = p.lat;
        body.lng = p.lng;
      }
      if (errEl) errEl.textContent = '';
      const res = await api('/api/attendance/sessions', { method: 'POST', body });
      toast('Ýoklama açyldy — kod: ' + res.session.code);
      attS.active = res.session;
      attS.roster = res.roster || [];
      await loadAttSessions();
    } catch (err) {
      if (errEl) errEl.textContent = err.message || 'Sessiýa açylmady';
      toast(err.message || 'Sessiýa açylmady');
    }
    attS.busy = false;
  });
}

document.addEventListener('click', async e => {
  if (!e.target.closest) return;
  const geoBtn = e.target.closest('[data-att-s-geo]');
  if (geoBtn) {
    const s = attS.active;
    if (!s) return;
    const on = geoBtn.getAttribute('data-att-s-geo') === '1';
    try {
      const body = { geoOn: on };
      if (on) { const p = await geoposition(); body.lat = p.lat; body.lng = p.lng; }
      const res = await api('/api/attendance/sessions/' + s.id, { method: 'PATCH', body });
      attS.active = res.session;
      attS.roster = res.roster || [];
      toast(on ? 'Konum mody açyldy' : 'Konum mody öçürildi');
      await loadAttSessions();
    } catch (err) { toast(err.message || 'Üýtgedilmedi'); }
    return;
  }
  const extBtn = e.target.closest('[data-att-s-extend]');
  if (extBtn) {
    const s = attS.active;
    if (!s) return;
    try {
      const res = await api('/api/attendance/sessions/' + s.id, { method: 'PATCH', body: { minutes: Number(extBtn.getAttribute('data-att-s-extend') || 15) } });
      attS.active = res.session;
      attS.roster = res.roster || [];
      toast('Sessiýa uzaldyldy');
      await loadAttSessions();
    } catch (err) { toast(err.message || 'Uzaltmaly bolmady'); }
    return;
  }
  const closeBtn = e.target.closest('[data-att-s-close]');
  if (closeBtn) {
    try {
      const res = await api('/api/attendance/sessions/' + closeBtn.getAttribute('data-att-s-close'), { method: 'PATCH', body: { status: 'closed' } });
      toast('Ýoklama ýapyldy');
      attS.active = res.session;
      await loadAttSessions();
    } catch (err) { toast(err.message || 'Ýapyp bolmady'); }
    return;
  }
  const refBtn = e.target.closest('[data-att-s-refresh]');
  if (refBtn) { await loadAttSessions(); return; }
  const viewBtn = e.target.closest('[data-att-s-view]');
  if (viewBtn) {
    const s = attS.sessions.find(x => x.id === Number(viewBtn.getAttribute('data-att-s-view')));
    if (s) { attS.active = s; attS.roster = s.roster || []; renderAttLiveBox(); }
    return;
  }
  const markBtn = e.target.closest('[data-att-mark]');
  if (markBtn) {
    try {
      const res = await api('/api/attendance/sessions/' + markBtn.getAttribute('data-att-mark') + '/mark', {
        method: 'POST',
        body: { userId: Number(markBtn.getAttribute('data-att-user')), status: markBtn.getAttribute('data-att-status') }
      });
      toast('Bellendi: ' + (res.student || '') + ' · ' + (ATT_STATUS[res.status] || res.status));
      await loadAttSessions();
      if (typeof syncAttendance === 'function') syncAttendance();
    } catch (err) { toast(err.message || 'Bellenmedi'); }
    return;
  }
});

/* ------------------------------------------------------------
   Canly sohbet (WebSocket) — merkezi serwer bilen
   ------------------------------------------------------------ */
const chat = {
  room: null, ws: null, connected: false, messages: [],
  online: 0, names: [], retryTimer: null, typingTimer: null, lastTyping: 0,
  reply: null, panel: '', recorder: null, recChunks: [], recTimer: null, recStart: 0
};

/* ---------- Habar kömekçileri: eýesi, wagt, ölçeg ---------- */
const chatMyId = () => (apiState.mode === 'server')
  ? (remote.user ? remote.user.id : null)
  : ((currentUser() || {}).name || null);

function normChatMsg(m, i) {
  const src = m || {};
  return {
    id: (src.id !== undefined && src.id !== null) ? src.id : ('l' + (src.ts || i)),
    user: (src.user !== undefined) ? src.user : null,
    name: src.name || src.who || 'Myhman',
    text: src.text || '',
    ts: Number(src.ts) || 0,
    kind: src.kind || 'text',
    meta: (src.meta && typeof src.meta === 'object') ? src.meta : {}
  };
}

const isMineMsg = m => {
  const me = chatMyId();
  if (me === null || me === undefined) return false;
  return apiState.mode === 'server' ? m.user === me : m.name === me;
};

const fmtClock = ts => {
  if (!ts) return '';
  const d = new Date(Number(ts));
  const now = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (d.toDateString() === now.toDateString()) return hh + ':' + mm;
  return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + hh + ':' + mm;
};

const fmtSize = n => {
  const v = Number(n) || 0;
  if (v < 1024) return v + ' B';
  if (v < 1024 * 1024) return (v / 1024).toFixed(1) + ' KB';
  return (v / (1024 * 1024)).toFixed(1) + ' MB';
};

function wsClose() {
  if (chat.retryTimer) { clearTimeout(chat.retryTimer); chat.retryTimer = null; }
  if (chat.ws) {
    try { chat.ws.onclose = null; chat.ws.close(); } catch (e) { /* yok */ }
  }
  chat.ws = null;
  chat.connected = false;
}

/* ---------- Habar görnüşleri: surat, wideo, faýl, ses, ýerleşim, soragnama ---------- */
const CHAT_ICONS = {
  file: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z"/><path d="M14 4v5h5"/></svg>',
  loc: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 21c4.5-4 7-7.6 7-11a7 7 0 1 0-14 0c0 3.4 2.5 7 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  reply: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 7 4 12l5 5"/><path d="M4 12h9a6 6 0 0 1 6 6v1"/></svg>'
};

function pollHtml(m, meta) {
  const opts = Array.isArray(meta.options) ? meta.options : [];
  const votes = Array.isArray(meta.votes) ? meta.votes : opts.map(() => 0);
  const total = votes.reduce((a, b) => a + (Number(b) || 0), 0);
  const my = (meta.voters || {})[String(chatMyId())];
  return `<div class="poll">
      <b class="poll-q">${esc(m.text)}</b>
      ${opts.map((o, i) => {
        const n = Number(votes[i]) || 0;
        const pct = total ? Math.round(n / total * 100) : 0;
        return `<button class="poll-opt ${my === i ? 'voted' : ''}" type="button" data-vote="${esc(String(m.id))}:${i}">
          <span class="poll-bar" style="width:${pct}%"></span>
          <span class="poll-label">${esc(o)}</span>
          <span class="poll-n">${n}${total ? ' · ' + pct + '%' : ''}</span>
        </button>`;
      }).join('')}
      <small class="poll-total">${total} ses</small>
    </div>`;
}

function msgBody(m) {
  const meta = m.meta || {};
  const cap = m.text ? `<p class="bubble-text">${esc(m.text)}</p>` : '';
  if (m.kind === 'image' && meta.url) {
    return `<a class="bubble-media" href="${esc(meta.url)}" target="_blank" rel="noopener">
        <img src="${esc(meta.url)}" alt="${esc(m.text || 'surat')}" loading="lazy"></a>${cap}`;
  }
  if (m.kind === 'video' && meta.url) {
    return `<video class="bubble-video" src="${esc(meta.url)}" controls preload="metadata" playsinline></video>${cap}`;
  }
  if (m.kind === 'audio' && meta.url) {
    return `<audio class="bubble-audio" src="${esc(meta.url)}" controls preload="metadata"></audio>${cap}`;
  }
  if (m.kind === 'file' && meta.url) {
    return `<a class="bubble-file" href="${esc(meta.url)}" target="_blank" rel="noopener" download="${esc(meta.name || 'fayl')}">
        ${CHAT_ICONS.file}
        <span><b>${esc(meta.name || 'Faýl')}</b><small>${fmtSize(meta.size)}</small></span>
      </a>${cap}`;
  }
  if (m.kind === 'location' && meta.lat !== undefined && meta.lng !== undefined) {
    const lat = Number(meta.lat), lng = Number(meta.lng);
    return `<a class="bubble-loc" href="https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}" target="_blank" rel="noopener">
        ${CHAT_ICONS.loc}
        <span><b>${esc(meta.label || 'Ýerleşim')}</b><small>${lat.toFixed(4)}, ${lng.toFixed(4)}</small></span>
      </a>`;
  }
  if (m.kind === 'poll') return pollHtml(m, meta);
  return `<p class="bubble-text">${esc(m.text)}</p>`;
}

function msgHtml(raw, i) {
  const m = normChatMsg(raw, i);
  const mine = isMineMsg(m);
  const meta = m.meta || {};
  const reply = meta.replyTo
    ? `<div class="bubble-reply"><b>${esc(meta.replyTo.name || '')}</b><span>${esc(String(meta.replyTo.text || '').slice(0, 120))}</span></div>`
    : '';
  return `<div class="msg-row ${mine ? 'mine' : 'theirs'}" data-msg="${esc(String(m.id))}">
      <div class="bubble">
        ${reply}
        ${mine ? '' : `<b class="bubble-name">${esc(m.name)}</b>`}
        ${msgBody(m)}
        <div class="bubble-foot">
          <time>${esc(fmtClock(m.ts))}</time>
          <button class="bubble-act" type="button" data-reply="${esc(String(m.id))}" aria-label="Jogap bermek" title="Jogap bermek">${CHAT_ICONS.reply}</button>
        </div>
      </div>
    </div>`;
}

function renderChatLog(list) {
  const log = $('#chat-log');
  if (!log) return;
  const rows = (list || []).map((m, i) => msgHtml(m, i));
  log.innerHTML = rows.length
    ? rows.join('')
    : '<p class="empty-hint">Bu otagda heniz hat ýok. Ilkinji habary ýazyň.</p>';
  log.scrollTop = log.scrollHeight;
}

function renderChatParts() {
  const presence = $('#chat-presence');
  const log = $('#chat-log');
  if (presence) {
    if (!chat.connected) {
      presence.textContent = apiState.mode === 'server'
        ? 'Baglanýar…'
        : 'Ýerli mod: hatlar diňe şu enjamda saklanýar';
    } else if (chat.names.length) {
      presence.textContent = 'Baglanan · ' + chat.online + ' onlaýn (' + chat.names.join(', ') + ')';
    } else {
      presence.textContent = 'Baglanan…';
    }
  }
  if (log) renderChatLog(chat.messages);
}

function showTyping(name) {
  const el = $('#chat-typing');
  if (!el) return;
  el.textContent = name + ' ýazýar…';
  if (chat.typingTimer) clearTimeout(chat.typingTimer);
  chat.typingTimer = setTimeout(() => {
    const box = $('#chat-typing');
    if (box) box.textContent = '';
  }, 1600);
}

async function wsConnect(room) {
  if (apiState.mode !== 'server' || typeof WebSocket !== 'function' || !apiState.token) return;
  wsClose();
  chat.room = room;
  chat.messages = [];
  chat.online = 0;
  chat.names = [];
  /* Auth: uzak ömürli token URL-de däl — bir gezeklik, gysga ömürli bilet */
  let ticket = '';
  try {
    const tk = await api('/api/ws/ticket', { method: 'POST', body: {} });
    ticket = (tk && tk.ticket) || '';
  } catch (e) { ticket = ''; }
  if (!ticket) {
    chat.connected = false;
    renderChatParts();
    chat.retryTimer = setTimeout(() => { if (chat.room === room) wsConnect(room); }, 3000);
    return;
  }
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const url = proto + '://' + location.host + '/ws?ticket=' + encodeURIComponent(ticket) +
    '&room=' + encodeURIComponent(room);
  let ws;
  try { ws = new WebSocket(url); } catch (e) { chat.connected = false; renderChatParts(); return; }
  chat.ws = ws;
  ws.onopen = () => { chat.connected = true; renderChatParts(); };
  ws.onclose = () => {
    if (chat.ws !== ws) return;
    chat.connected = false;
    renderChatParts();
    chat.retryTimer = setTimeout(() => { if (chat.room === room) wsConnect(room); }, 2500);
  };
  ws.onerror = () => {};
  ws.onmessage = ev => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (msg.type === 'history') { chat.messages = msg.messages || []; renderChatParts(); }
    else if (msg.type === 'message') { chat.messages.push(msg.message); renderChatParts(); }
    else if (msg.type === 'poll') {
      const i = chat.messages.findIndex(m => m.id === msg.message.id);
      if (i >= 0) chat.messages[i] = msg.message; else chat.messages.push(msg.message);
      renderChatLog(chat.messages);
    }
    else if (msg.type === 'presence') { chat.online = msg.online; chat.names = msg.names || []; renderChatParts(); }
    else if (msg.type === 'typing') { showTyping(msg.name); }
  };
}

/* ---------- Jogap bermek, ugratmak, soragnama sesi ---------- */
function replySnippet(m) {
  const meta = m.meta || {};
  if (m.kind === 'poll') return 'Soragnama: ' + m.text;
  if (m.kind === 'image') return 'Surat';
  if (m.kind === 'video') return 'Wideo';
  if (m.kind === 'audio') return 'Ses ýazgy';
  if (m.kind === 'file') return meta.name || 'Faýl';
  if (m.kind === 'location') return meta.label || 'Ýerleşim';
  return m.text || '';
}

function withReply(meta) {
  const base = Object.assign({}, meta || {});
  if (chat.reply) base.replyTo = chat.reply;
  return base;
}

function clearReply() {
  chat.reply = null;
  const bar = $('#chat-reply');
  if (bar) bar.hidden = true;
}

function setReply(id) {
  const list = apiState.mode === 'server'
    ? chat.messages
    : ((getData().chats || {})[chat.room] || []);
  const found = (list || []).map((m, i) => normChatMsg(m, i)).find(m => String(m.id) === String(id));
  if (!found) return;
  chat.reply = { id: found.id, name: found.name, text: replySnippet(found).slice(0, 140) };
  const bar = $('#chat-reply');
  if (bar) {
    bar.hidden = false;
    const n = $('#chat-reply-name'); if (n) n.textContent = found.name;
    const t = $('#chat-reply-text'); if (t) t.textContent = chat.reply.text;
  }
  const input = $('#chat-text');
  if (input && typeof input.focus === 'function') input.focus();
}

/* Bir ýerden ugratmak: text, image, video, file, audio, location, poll */
function sendChatPayload(kind, text, meta) {
  const room = chat.room;
  if (!room) return false;
  const clean = String(text || '').trim();
  const k = kind || 'text';
  if (k === 'text' && !clean) return false;
  const payloadMeta = withReply(meta);

  if (apiState.mode === 'server') {
    if (!(chat.ws && chat.connected)) { toast('Baglanyşyk ýok, täzeden synanyşýarys…'); return false; }
    chat.ws.send(JSON.stringify({ type: 'message', kind: k, text: clean, meta: payloadMeta }));
    clearReply();
    return true;
  }

  const user = currentUser();
  const local = {
    id: 'l' + Date.now() + Math.random().toString(36).slice(2, 5),
    name: user ? user.name : 'Myhman', text: clean, kind: k,
    meta: payloadMeta, ts: Date.now()
  };
  mutate(d => {
    d.chats[room] = d.chats[room] || [];
    d.chats[room].push(local);
  }, false);
  clearReply();
  renderRoomLocal(room);
  renderRooms();
  return true;
}

/* Soragnamada ses bermek */
function votePoll(spec) {
  const parts = String(spec || '').split(':');
  const id = parts[0];
  const idx = Number(parts[1]);
  if (!Number.isFinite(idx)) return;
  if (apiState.mode === 'server') {
    if (chat.ws && chat.connected) chat.ws.send(JSON.stringify({ type: 'vote', id: Number(id), option: idx }));
    else toast('Baglanyşyk ýok');
    return;
  }
  const room = chat.room;
  const me = String(chatMyId());
  mutate(d => {
    const list = d.chats[room] || [];
    const target = list.find((m, i) => String(normChatMsg(m, i).id) === String(id));
    if (!target) return;
    const norm = normChatMsg(target, 0);
    const opts = norm.meta.options || [];
    const votes = Array.isArray(norm.meta.votes) ? norm.meta.votes.slice() : opts.map(() => 0);
    const voters = Object.assign({}, norm.meta.voters || {});
    const prev = voters[me];
    if (prev === idx) return;
    if (typeof prev === 'number' && votes[prev] > 0) votes[prev] -= 1;
    votes[idx] = (votes[idx] || 0) + 1;
    voters[me] = idx;
    target.meta = Object.assign({}, norm.meta, { votes, voters });
    target.kind = 'poll';
  }, false);
  renderRoomLocal(room);
}

function bindChatForm() {
  const form = $('#chat-form');
  const input = $('#chat-text');
  if (!form || form.dataset.bound === '1') return;
  form.dataset.bound = '1';
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!chat.room) return;
    const text = input ? input.value.trim() : '';
    if (!text) return;
    if (sendChatPayload('text', text)) {
      if (input) input.value = '';
      if (apiState.mode === 'server') renderChatLog(chat.messages);
    }
  });
  const cancel = $('#chat-reply-cancel');
  if (cancel) cancel.addEventListener('click', clearReply);
  if (input && apiState.mode === 'server') {
    input.addEventListener('input', () => {
      const now = Date.now();
      if (now - chat.lastTyping < 1200) return;
      chat.lastTyping = now;
      if (chat.ws && chat.connected) chat.ws.send(JSON.stringify({ type: 'typing' }));
    });
  }
}

/* ---------- Goşmaça gurallar: ýükleme, paneller, ses ýazgy ---------- */
const chatPanel = $('#chat-panel');
const chatFile = $('#chat-file');
const chatMediaFile = $('#chat-media-file');
const CHAT_UPLOAD_MAX = 2.5 * 1024 * 1024;
const CHAT_LOCAL_MAX = 90 * 1024;

function closeChatPanel() {
  chat.panel = '';
  if (chatPanel) { chatPanel.hidden = true; chatPanel.innerHTML = ''; }
}

function readFileDataUrl(file) {
  return new Promise((resolve, reject) => {
    try {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(new Error('okunmady'));
      fr.readAsDataURL(file);
    } catch (e) { reject(e); }
  });
}

async function uploadChatFile(file) {
  if (!file) return null;
  const isLocal = apiState.mode !== 'server';
  const limit = isLocal ? CHAT_LOCAL_MAX : CHAT_UPLOAD_MAX;
  if (file.size > limit) {
    toast(isLocal ? 'Ýerli modda faýl çägi 90 KB' : 'Faýl örän uly (2.5 MB çäk)');
    return null;
  }
  let dataUrl;
  try { dataUrl = await readFileDataUrl(file); } catch (e) { toast('Faýl okunmady'); return null; }
  if (isLocal) return { url: dataUrl, name: file.name, size: file.size, type: file.type };
  try {
    const res = await api('/api/upload', {
      method: 'POST', timeout: 60000, body: { name: file.name, type: file.type, data: dataUrl }
    });
    return { url: res.url, name: res.name || file.name, size: res.size || file.size, type: res.type || file.type };
  } catch (err) {
    toast((err && err.message) ? err.message : 'Faýl ýüklenmedi');
    return null;
  }
}

async function sendUploadedFile(file, forceKind) {
  const up = await uploadChatFile(file);
  if (!up) return;
  let kind = forceKind || 'file';
  const t = String(up.type || '');
  if (!forceKind) {
    if (t.indexOf('image/') === 0) kind = 'image';
    else if (t.indexOf('video/') === 0) kind = 'video';
    else if (t.indexOf('audio/') === 0) kind = 'audio';
  }
  const meta = { url: up.url };
  if (kind === 'file' || kind === 'audio') { meta.name = up.name; meta.size = up.size; }
  if (sendChatPayload(kind, '', meta)) {
    closeChatPanel();
    if (apiState.mode === 'server') renderChatLog(chat.messages);
  }
}

/* Soragnama / surat-wideo URL / ýerleşim paneli */
function openChatPanel(kind) {
  if (!chatPanel) return;
  if (chat.panel === kind) { closeChatPanel(); return; }
  chat.panel = kind;
  chatPanel.hidden = false;

  if (kind === 'poll') {
    chatPanel.innerHTML = `
      <form class="chat-panel-form" id="poll-form">
        <input id="poll-q" type="text" placeholder="Sorag…" maxlength="120" aria-label="Soragnama soragy">
        <div class="poll-opts" id="poll-opts">
          <input class="poll-opt-in" type="text" placeholder="Jogap 1" maxlength="80" aria-label="Jogap 1">
          <input class="poll-opt-in" type="text" placeholder="Jogap 2" maxlength="80" aria-label="Jogap 2">
        </div>
        <div class="form-foot">
          <button class="btn ghost sm" type="button" id="poll-add">+ Jogap goş</button>
          <button class="btn primary sm" type="submit">Soragnama iber</button>
        </div>
      </form>`;
    const add = $('#poll-add');
    if (add) add.addEventListener('click', () => {
      const box = $('#poll-opts');
      if (!box) return;
      const count = box.querySelectorAll('.poll-opt-in').length;
      if (count >= 6) { toast('Iň köp 6 jogap'); return; }
      const el = document.createElement('input');
      el.className = 'poll-opt-in';
      el.type = 'text';
      el.setAttribute('maxlength', '80');
      el.setAttribute('placeholder', 'Jogap ' + (count + 1));
      box.appendChild(el);
    });
    const form = $('#poll-form');
    if (form) form.addEventListener('submit', e => {
      e.preventDefault();
      const qEl = $('#poll-q');
      const q = qEl ? qEl.value.trim() : '';
      const opts = $$('.poll-opt-in').map(el => el.value.trim()).filter(Boolean);
      if (!q) { toast('Soragy ýazyň'); return; }
      if (opts.length < 2) { toast('Azyndan 2 jogap gerek'); return; }
      if (sendChatPayload('poll', q, { options: opts })) {
        closeChatPanel();
        if (apiState.mode === 'server') renderChatLog(chat.messages);
      }
    });
    return;
  }

  if (kind === 'media') {
    chatPanel.innerHTML = `
      <form class="chat-panel-form" id="media-form">
        <input id="media-url" type="text" placeholder="Surat ýa-da wideo URL (https://…)" aria-label="Surat ýa-da wideo URL">
        <div class="form-foot">
          <button class="btn ghost sm" type="button" id="media-pick">Faýl saýla</button>
          <button class="btn primary sm" type="submit">Iber</button>
        </div>
      </form>`;
    const pick = $('#media-pick');
    if (pick) pick.addEventListener('click', () => { if (chatMediaFile) chatMediaFile.click(); });
    const form = $('#media-form');
    if (form) form.addEventListener('submit', e => {
      e.preventDefault();
      const el = $('#media-url');
      const url = el ? el.value.trim() : '';
      if (!/^https?:\/\//i.test(url)) { toast('Dogry URL ýazyň (https://…)'); return; }
      const isVideo = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url);
      if (sendChatPayload(isVideo ? 'video' : 'image', '', { url })) {
        closeChatPanel();
        if (apiState.mode === 'server') renderChatLog(chat.messages);
      }
    });
    return;
  }

  if (kind === 'location') {
    chatPanel.innerHTML = `
      <form class="chat-panel-form" id="loc-form">
        <input id="loc-label" type="text" placeholder="Ýeriň ady (örn. Okuw merkezi)" maxlength="80" aria-label="Ýeriň ady">
        <div class="loc-row">
          <input id="loc-lat" type="text" inputmode="decimal" placeholder="Lat (37.95)" aria-label="Latituda">
          <input id="loc-lng" type="text" inputmode="decimal" placeholder="Lng (58.38)" aria-label="Longituda">
        </div>
        <div class="form-foot">
          <button class="btn ghost sm" type="button" id="loc-geo">Meniň ýerim</button>
          <button class="btn primary sm" type="submit">Iber</button>
        </div>
      </form>`;
    const geoBtn = $('#loc-geo');
    if (geoBtn) geoBtn.addEventListener('click', askGeolocation);
    const form = $('#loc-form');
    if (form) form.addEventListener('submit', e => {
      e.preventDefault();
      const la = $('#loc-lat');
      const ln = $('#loc-lng');
      const lat = Number(String(la ? la.value : '').replace(',', '.'));
      const lng = Number(String(ln ? ln.value : '').replace(',', '.'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        toast('Koordinatalary dogry ýazyň'); return;
      }
      const labEl = $('#loc-label');
      const label = (labEl && labEl.value.trim()) || 'Ýerleşim';
      if (sendChatPayload('location', label, { lat, lng, label })) {
        closeChatPanel();
        if (apiState.mode === 'server') renderChatLog(chat.messages);
      }
    });
    return;
  }

  closeChatPanel();
}

function askGeolocation() {
  const geo = (typeof navigator !== 'undefined') && navigator.geolocation;
  if (!geo) {
    openChatPanel('location');
    toast('Ýerleşim elýeterli däl — koordinatalary ýazyp bilersiňiz');
    return;
  }
  toast('Ýerleşim anyklanýar…');
  geo.getCurrentPosition(
    pos => {
      const lat = Number(Number(pos.coords.latitude).toFixed(5));
      const lng = Number(Number(pos.coords.longitude).toFixed(5));
      if (sendChatPayload('location', 'Meniň ýerim', { lat, lng, label: 'Meniň ýerim' })) {
        closeChatPanel();
        if (apiState.mode === 'server') renderChatLog(chat.messages);
      }
    },
    () => {
      toast('Ýerleşim alnmady — koordinatalary el bilen ýazyp bilersiňiz');
      if (chat.panel !== 'location') openChatPanel('location');
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
  );
}

/* ---------- Ses ýazgy (MediaRecorder) ---------- */
function cancelRecording() {
  if (chat.recTimer) { clearInterval(chat.recTimer); chat.recTimer = null; }
  if (chat.recorder) {
    try { chat.recorder.onstop = null; chat.recorder.stop(); } catch (e) { /* yok */ }
    chat.recorder = null;
  }
  chat.recChunks = [];
  const btn = $('#tool-audio'); if (btn) btn.classList.remove('rec');
  const label = $('#tool-audio-label'); if (label) label.textContent = 'Ses ýazgy';
}

async function startRecording() {
  const hasRec = (typeof MediaRecorder !== 'undefined') && typeof navigator !== 'undefined' &&
    navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
  if (!hasRec) { toast('Bu brauzerde ses ýazgy goldanmaýar'); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { toast('Mikrofona rugsat berilmedi'); return; }
  let rec;
  try { rec = new MediaRecorder(stream); }
  catch (e) {
    toast('Ses ýazgy başlamady');
    try { stream.getTracks().forEach(t => t.stop()); } catch (e2) { /* yok */ }
    return;
  }

  chat.recChunks = [];
  chat.recStart = Date.now();
  rec.ondataavailable = ev => { if (ev.data && ev.data.size) chat.recChunks.push(ev.data); };
  rec.onstop = async () => {
    try { stream.getTracks().forEach(t => t.stop()); } catch (e) { /* yok */ }
    const chunks = chat.recChunks.slice();
    chat.recChunks = [];
    if (!chunks.length) return;
    const type = rec.mimeType || 'audio/webm';
    const blob = new Blob(chunks, { type });
    const ext = type.indexOf('ogg') >= 0 ? 'ogg' : (type.indexOf('mp4') >= 0 ? 'm4a' : 'webm');
    const name = 'ses-' + Date.now() + '.' + ext;
    let file;
    try { file = new File([blob], name, { type }); }
    catch (e) { file = blob; file.name = name; }
    const up = await uploadChatFile(file);
    if (!up) return;
    if (sendChatPayload('audio', '', { url: up.url, name: up.name || name, size: up.size || blob.size })) {
      if (apiState.mode === 'server') renderChatLog(chat.messages);
    }
  };
  chat.recorder = rec;
  try { rec.start(); } catch (e) { toast('Ses ýazgy başlamady'); chat.recorder = null; return; }
  const btn = $('#tool-audio'); if (btn) btn.classList.add('rec');
  const label = $('#tool-audio-label'); if (label) label.textContent = 'Dur (0:00)';
  chat.recTimer = setInterval(() => {
    const el = $('#tool-audio-label');
    if (!el || !chat.recorder) return;
    const s = Math.floor((Date.now() - chat.recStart) / 1000);
    el.textContent = 'Dur (' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ')';
  }, 500);
}

function toggleRecording() {
  if (chat.recorder) {
    const rec = chat.recorder;
    chat.recorder = null;
    if (chat.recTimer) { clearInterval(chat.recTimer); chat.recTimer = null; }
    const btn = $('#tool-audio'); if (btn) btn.classList.remove('rec');
    const label = $('#tool-audio-label'); if (label) label.textContent = 'Ses ýazgy';
    try { rec.stop(); } catch (e) { /* yok */ }
    return;
  }
  startRecording();
}

/* ---------- Gurallar paneli + faýl saýlamak + hatlara basmak ---------- */
const chatTools = $('#chat-tools');
if (chatTools) {
  chatTools.addEventListener('click', e => {
    const btn = e.target.closest('[data-tool]');
    if (!btn) return;
    const tool = btn.dataset.tool;
    if (tool === 'poll' || tool === 'media') { openChatPanel(tool); return; }
    if (tool === 'file') { if (chatFile) chatFile.click(); return; }
    if (tool === 'audio') { toggleRecording(); return; }
    if (tool === 'location') { askGeolocation(); return; }
  });
}

if (chatFile) chatFile.addEventListener('change', () => {
  const f = chatFile.files && chatFile.files[0];
  chatFile.value = '';
  if (f) sendUploadedFile(f, 'file');
});

if (chatMediaFile) chatMediaFile.addEventListener('change', () => {
  const f = chatMediaFile.files && chatMediaFile.files[0];
  chatMediaFile.value = '';
  if (f) sendUploadedFile(f);
});

const chatLogEl = $('#chat-log');
if (chatLogEl) {
  chatLogEl.addEventListener('click', e => {
    const replyBtn = e.target.closest('[data-reply]');
    if (replyBtn) { setReply(replyBtn.dataset.reply); return; }
    const voteBtn = e.target.closest('[data-vote]');
    if (voteBtn) votePoll(voteBtn.dataset.vote);
  });
}

/* ------------------------------------------------------------
   Okuwçy: işjeň ýoklama bildirimi + kod/QR bilen bellemek
   ------------------------------------------------------------ */
const attLive = { sessions: [], loaded: false, busy: false };

async function syncAttLive() {
  const u = currentUser() || {};
  if (apiState.mode !== 'server' || !isLoggedIn() || u.role !== 'student') {
    attLive.sessions = [];
    renderAttLive();
    return;
  }
  try {
    const res = await api('/api/attendance/active');
    attLive.sessions = res.sessions || [];
  } catch (e) { /* yok */ }
  attLive.loaded = true;
  renderAttLive();
  if (typeof renderNotifications === 'function') renderNotifications();
}

function renderAttLive() {
  const card = $('#att-live-card');
  const list = $('#att-live-list');
  if (!card || !list) return;
  const rows = attLive.sessions || [];
  card.hidden = !rows.length;
  if (!rows.length) { list.innerHTML = ''; return; }
  list.innerHTML = rows.map(s => `
    <article class="att-live-item" data-att-live="${s.id}">
      <div class="att-live-info">
        <b>${esc(s.courseTitle)}</b>
        <small>${esc(s.teacherName || 'Mugallym')}${s.cls ? ' · ' + esc(s.cls) : ''} · ${s.minutesLeft} minut galdy · ${s.geoOn ? 'konum barlagy açyk' : 'konum barlagy öçük'}</small>
      </div>
      ${s.myMark
        ? `<span class="att-badge ${esc(s.myMark.status)}">${esc(ATT_STATUS[s.myMark.status] || s.myMark.status)}</span>`
        : `<div class="att-live-form">
             <input type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Kod (6 nyşan)" value="${esc(pendingAttCode || '')}" data-att-code="${s.id}" aria-label="Ýoklama kody">
             <button class="btn primary sm" type="button" data-att-checkin="${s.id}">Belle</button>
             <button class="btn ghost sm" type="button" data-att-qr="${s.id}">QR okut</button>
           </div>`}
    </article>`).join('');
}

async function attCheckin(sessionId, code, via) {
  if (attLive.busy) return;
  const s = (attLive.sessions || []).find(x => x.id === Number(sessionId));
  const codeVal = String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (!codeVal) { toast('Kody giriziň'); return; }
  const body = { code: codeVal, via: via || 'code' };
  attLive.busy = true;
  try {
    if (s && s.geoOn) {
      try {
        const p = await geoposition();
        body.lat = p.lat;
        body.lng = p.lng;
      } catch (err) {
        toast((err && err.message) || 'Konum gerek — rugsat beriň');
        attLive.busy = false;
        return;
      }
    }
    const res = await api('/api/attendance/checkin', { method: 'POST', body });
    toast('Ýoklama bellendi: ' + (ATT_STATUS[res.status] || res.status) + ' · ' + (res.course || ''));
    pendingAttCode = '';
    await syncAttLive();
    if (typeof syncAttendance === 'function') syncAttendance();
  } catch (err) {
    toast((err && err.message) || 'Ýoklama bellenmedi');
  }
  attLive.busy = false;
}

/* QR okamak (ýoklama) — giriş ekranyndaky skaneriň şol bir usuly */
let attQrStream = null, attQrTimer = null;

function attStopQr() {
  if (attQrTimer) { clearInterval(attQrTimer); attQrTimer = null; }
  if (attQrStream) {
    try { attQrStream.getTracks().forEach(t => t.stop()); } catch (e) { /* yok */ }
    attQrStream = null;
  }
}

function attCodeFromQr(text) {
  const raw = String(text || '');
  const m = raw.match(/[?&#]code=([A-Za-z0-9-]+)/i);
  if (m) return m[1].replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const plain = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (plain.length >= 4 && plain.length <= 10) ? plain : '';
}

async function attQrScan(sessionId) {
  if (!(typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) {
    toast('Kamera elýeterli däl — kody elle giriziň');
    return;
  }
  openModal('Ýoklama QR kody', `
    <div class="qr-scan">
      <video class="qr-video" id="att-qr-video" playsinline muted></video>
      <p class="login-note" id="att-qr-note">Mugallymyň ekranyndaky QR kody kameranyň öňünde tutuň…</p>
    </div>`);
  const video = $('#att-qr-video');
  try {
    attQrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch (e) {
    toast('Kamera rugsady berilmedi — kody elle giriziň');
    closeModal();
    return;
  }
  if (video) {
    video.srcObject = attQrStream;
    try { await video.play(); } catch (e) { /* yok */ }
  }
  if (typeof window.BarcodeDetector !== 'function') {
    const note = $('#att-qr-note');
    if (note) note.textContent = 'Bu brauzer QR okamagy goldamaýar — kody elle giriziň.';
    return;
  }
  let detector = null;
  try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; }
  if (!detector) return;
  attQrTimer = setInterval(async () => {
    if (!attQrStream) return;
    try {
      const found = await detector.detect(video);
      const raw = found && found.length ? found[0].rawValue : '';
      if (!raw) return;
      const code = attCodeFromQr(raw);
      if (!code) return;
      attStopQr();
      closeModal();
      await attCheckin(sessionId, code, 'qr');
    } catch (e) { /* okaldy */ }
  }, 350);
}

document.addEventListener('click', e => {
  if (!e.target.closest) return;
  const ci = e.target.closest('[data-att-checkin]');
  if (ci) {
    const input = document.querySelector('[data-att-code="' + ci.dataset.attCheckin + '"]');
    attCheckin(ci.dataset.attCheckin, input ? input.value : '', 'code');
    return;
  }
  const qb = e.target.closest('[data-att-qr]');
  if (qb) { attQrScan(qb.dataset.attQr); }
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target || !e.target.closest) return;
  const inp = e.target.closest('[data-att-code]');
  if (!inp) return;
  e.preventDefault();
  attCheckin(inp.dataset.attCode, inp.value, 'code');
});

/* ------------------------------------------------------------
   Hereket loglary (owner/admin) — merkezi aktivite ýazgylary
   ------------------------------------------------------------ */
const logsState = { list: [], total: 0, limit: 50, busy: false };
const LOG_ROLE_NAMES = { student: 'Okuwçy', teacher: 'Mugallym', admin: 'Ýönetim', owner: 'Baş ýönetim', '': '—' };

function logTime(ts) {
  const d = new Date(Number(ts) || 0);
  const p = n => String(n).padStart(2, '0');
  return p(d.getDate()) + '.' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function renderLogs() {
  const box = $('#log-list');
  const hint = $('#log-hint');
  const more = $('#log-more');
  if (!box) return;
  box.innerHTML = logsState.list.length ? logsState.list.map(l => `
    <article class="ac-row log-row">
      <div class="ac-main">
        <b class="ac-code" translate="no">${esc(l.action)}</b>
        <span class="ac-meta">${esc(l.name || l.email || '—')}${l.name && l.email ? ' · ' + esc(l.email) : ''} · ${esc(LOG_ROLE_NAMES[l.role] || l.role || '')}${l.entity ? ' · ' + esc(l.entity) : ''}${l.entityId ? ' #' + esc(String(l.entityId)) : ''}</span>
        <span class="ac-meta log-detail">${esc(JSON.stringify(l.detail || {}).slice(0, 160))}</span>
      </div>
      <span class="ac-badge">${esc(logTime(l.ts))}</span>
    </article>`).join('') : '<p class="empty-hint">Log tapylmady.</p>';
  if (hint) hint.textContent = logsState.total ? (logsState.list.length + ' / ' + logsState.total + ' ýazgy') : '';
  if (more) more.hidden = logsState.list.length >= logsState.total;
}

async function loadLogs(reset) {
  if (apiState.mode !== 'server' || !can('logs.view')) return;
  if (logsState.busy) return;
  logsState.busy = true;
  if (reset) logsState.list = [];
  const qEl = $('#log-q');
  const q = qEl && qEl.value ? qEl.value.trim() : '';
  const actEl = $('#log-action');
  const act = (actEl && typeof actEl.value === 'string') ? actEl.value.trim() : '';
  const params = new URLSearchParams();
  params.set('limit', String(logsState.limit));
  params.set('offset', String(logsState.list.length));
  if (q) params.set('user', q);
  if (act) params.set('action', act);
  try {
    const res = await api('/api/admin/logs?' + params.toString());
    logsState.list = logsState.list.concat(res.logs || []);
    logsState.total = res.total || 0;
    renderLogs();
  } catch (err) {
    const hint = $('#log-hint');
    if (hint) hint.textContent = (err && err.message) || 'Loglar ýüklenmedi';
  }
  logsState.busy = false;
}

const logReloadBtn = $('#log-reload');
if (logReloadBtn) logReloadBtn.addEventListener('click', () => loadLogs(true));
const logMoreBtn = $('#log-more');
if (logMoreBtn) logMoreBtn.addEventListener('click', () => loadLogs(false));
const logActionSel = $('#log-action');
if (logActionSel) logActionSel.addEventListener('change', () => loadLogs(true));
const logQEl = $('#log-q');
if (logQEl) {
  let logQTimer = null;
  logQEl.addEventListener('input', () => {
    if (logQTimer) clearTimeout(logQTimer);
    logQTimer = setTimeout(() => loadLogs(true), 280);
  });
}

/* ------------------------------------------------------------
   Bildirişler — nusgaly bildirişler, okalan/okalmadyk ýagdaýy bilen
   ------------------------------------------------------------ */
const NOTIFS = [
  {
    id: 'n1', kind: 'course', ago: 12, view: 'courses',
    title: 'Kurs moduly açyldy',
    text: '«English — Headway (Beginner)» kursynda 2-nji modul açyldy. Dowam edip bilersiňiz.'
  },
  {
    id: 'n2', kind: 'chat', ago: 45, view: 'chats',
    title: 'Elementary Group otagynda 3 täze hat',
    text: 'Merdan: «Şu gün sapak sagat 18:00-da başlaýar».'
  },
  {
    id: 'n3', kind: 'event', ago: 180, view: 'events',
    title: 'Täze çäre: Halloween Çäresi',
    text: '31 Oktýabrda Esasy zalda geçiriler — ýeriňizi ätiýaç ediň.'
  },
  {
    id: 'n4', kind: 'exam', ago: 1440, view: 'exams',
    title: 'Synag netijesi taýýar',
    text: 'Soňky synagda 8 / 10 topladyňyz (+80 XP).'
  },
  {
    id: 'n5', kind: 'library', ago: 1620, view: 'library',
    title: 'Kitaphana täzelendi',
    text: '«The Little Prince» boýunça täze özet we 2 sahypalyk PDF goşuldy.'
  },
  {
    id: 'n6', kind: 'ai', ago: 4320, view: 'ai',
    title: 'Bilim AI maslahat berýär',
    text: 'Kurs saýlamakda kömek gerek bolsa, AI kömekçiden sorap bilersiňiz.'
  },
  {
    id: 'n7', kind: 'system', ago: 7200, view: 'chats',
    title: 'Portal täzelendi',
    text: 'Çatda indi surat, faýl, ses ýazgy, ýerleşim we soragnama iberip bolýar.'
  }
];

const NOTIF_ICONS = {
  course: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 6c-2-1.6-4.5-2.2-8-2v14c3.5-.2 6 .4 8 2 2-1.6 4.5-2.2 8-2V4c-3.5-.2-6 .4-8 2z"/><path d="M12 6v14"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 5.5h16a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1H9.5L4.5 20V6.5a1 1 0 0 1 1-1z"/><path d="M8 9.5h8M8 12.5h5"/></svg>',
  event: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
  exam: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="6" y="4.5" width="12" height="16.5" rx="2.5"/><path d="M9.5 3h5v3.5h-5zM9.5 11.5h5M9.5 15.5h3.5"/></svg>',
  library: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="m15.5 5 3.5-1 3.7 15-3.5 1z"/></svg>',
  ai: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="8" width="14" height="11" rx="3.5"/><path d="M12 4.5V8M9 13h.01M15 13h.01M9.5 16.2h5"/></svg>',
  system: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v.01M12 11v5"/></svg>'
};

let notifFilter = 'all';

const notifReadIds = () => (isLoggedIn() ? (getData().notifRead || []) : []);

function notifAgo(min) {
  const m = Number(min) || 0;
  if (m < 1) return 'häzir';
  if (m < 60) return m + ' minut öň';
  if (m < 60 * 24) return Math.floor(m / 60) + ' sagat öň';
  return Math.floor(m / (60 * 24)) + ' gün öň';
}

/* Canly ýoklama bildirişleri (okuwçy üçin) — statik NOTIFS bilen birleşdirilýär */
function attNotifs() {
  return (attLive.sessions || []).filter(s => !s.myMark).map(s => ({
    id: 'att-' + s.id, kind: 'system', ago: 0, view: 'attendance', live: true,
    title: 'Ýoklama açyk: ' + s.courseTitle,
    text: (s.teacherName || 'Mugallym') + ' ýoklama sessiýasyny açdy — kodu giriziň ýa-da QR okadyň (' + s.minutesLeft + ' min).'
  }));
}

function renderNotifications() {
  const list = $('#notif-list');
  if (!list) return;
  const read = notifReadIds();
  const live = typeof attNotifs === 'function' ? attNotifs() : [];
  const all = live.concat(NOTIFS);
  const unread = all.filter(n => !read.includes(n.id));

  /* janyň üstündäki okalmadyk san (sidebar menýusynda aýratyn bölüm ýok) */
  const badge = $('#bell-count');
  if (badge) { badge.textContent = String(unread.length); badge.hidden = !isLoggedIn() || unread.length === 0; }

  const sub = $('#notif-sub');
  if (sub) {
    sub.textContent = unread.length
      ? unread.length + ' okalmadyk · jemi ' + all.length + ' bildiriş'
      : 'Ähli bildirişler okaldy · jemi ' + all.length;
  }

  const rows = notifFilter === 'unread' ? unread : all;
  if (!rows.length) {
    list.innerHTML = '<p class="empty-hint">Okalmadyk bildiriş ýok. Ähli zat okaldy.</p>';
    return;
  }

  list.innerHTML = rows.map(n => {
    const isRead = read.includes(n.id);
    return `<button class="notif ${isRead ? '' : 'unread'}" type="button" data-notif="${esc(n.id)}" data-notif-view="${esc(n.view || '')}">
        <span class="notif-ico" aria-hidden="true">${NOTIF_ICONS[n.kind] || NOTIF_ICONS.system}</span>
        <span class="notif-body">
          <b>${esc(n.title)}</b>
          <span>${esc(n.text)}</span>
          <small>${n.live ? 'häzir' : esc(notifAgo(n.ago))}</small>
        </span>
        ${isRead ? '' : '<span class="notif-dot" aria-hidden="true"></span>'}
      </button>`;
  }).join('');
}

/* Bildirişe basmak: okaldy diýip bellemek + degişli ekrana geçmek */
document.addEventListener('click', e => {
  const row = e.target.closest('[data-notif]');
  if (!row) return;
  const id = row.dataset.notif;
  const view = row.dataset.notifView;
  if (isLoggedIn()) {
    mutate(d => {
      d.notifRead = d.notifRead || [];
      if (!d.notifRead.includes(id)) d.notifRead.push(id);
    }, false);
    renderNotifications();
  }
  if (view && VIEW_TITLES[view]) showView(view);
});

const notifReadAll = $('#notif-read-all');
if (notifReadAll) notifReadAll.addEventListener('click', () => {
  if (!isLoggedIn()) return;
  mutate(d => { d.notifRead = NOTIFS.map(n => n.id); }, false);
  renderNotifications();
  toast('Ähli bildirişler okaldy');
});

const notifTabs = $('#notif-tabs');
if (notifTabs) notifTabs.addEventListener('click', e => {
  const tab = e.target.closest('[data-notif-filter]');
  if (!tab) return;
  notifFilter = tab.dataset.notifFilter;
  $$('.tab', notifTabs).forEach(t => {
    const active = t === tab;
    t.classList.toggle('active', active);
    t.setAttribute('aria-selected', String(active));
  });
  renderNotifications();
});

function renderAll() {
  renderUser();
  syncRoleNavigation();
  renderHome();
  renderMyCourses();
  renderCourses();
  renderBooks();
  renderRooms();
  renderEvents();
  renderExams();
  att.records = [];
  att.students = [];
  renderAttendance();
  syncAttendance();
  renderNotifications();
  renderGames();
  renderTeacher();
  if (typeof renderPanel === 'function') renderPanel();
  if (typeof syncAttLive === 'function') syncAttLive();
  loadAi();
  initVideo();
}

/* ------------------------------------------------------------
   PWA: service worker + «programma hökmünde gurmak»
   ------------------------------------------------------------ */
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol || '')) {
  /* Köne işjeň service worker bar bolsa, täzesi işjeňleşende sahypany bir gezek
     täzeläň — gurnalýan programma (PWA) köne CSS/JS bilen galmasyn. */
  const hadController = !!navigator.serviceWorker.controller;
  let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloaded || !hadController) return;
    swReloaded = true;
    try {
      if (sessionStorage.getItem('bilim-sw-reload')) return;
      sessionStorage.setItem('bilim-sw-reload', '1');
    } catch (e) { /* saklanmady */ }
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { scope: '/' }).then(reg => {
      if (reg && typeof reg.update === 'function') reg.update().catch(() => {});
    }).catch(() => {});
  });
}

/* Viewport meta ýok bolsa (köne keşirlenen HTML bilen işleýän bolsa) — goýýarys */
(function ensureViewportMeta() {
  try {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.querySelector('meta[name="viewport"]')) return;
    const m = document.createElement('meta');
    m.setAttribute('name', 'viewport');
    m.setAttribute('content', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
    document.head.appendChild(m);
  } catch (e) { /* yok */ }
})();

/* ------------------------------------------------------------
   Gurnalýan programma (PWA) + elde dokmaýan enjam: viewport
   masaüstü ölçüsünde (520px-den giň) bolsa, sahypany mobil
   giňlige (420 CSS px) getirýäris — PWA hemişe mobil görnüşde
   (app bar + aşakdaky sekmeler) açylýar.
   ------------------------------------------------------------ */
let viewportFix = '';
function normalizeStandaloneViewport() {
  try {
    if (typeof document === 'undefined' || !document.head) return '';
    const mm = q => (typeof window.matchMedia === 'function' && window.matchMedia(q).matches);
    const installed = mm('(display-mode: standalone)') || mm('(display-mode: minimal-ui)') ||
      (typeof navigator !== 'undefined' && navigator.standalone === true);
    if (!installed || !mm('(pointer: coarse)')) return '';
    const wide = document.documentElement.clientWidth || window.innerWidth || 0;
    if (wide <= 520) return '';
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'width=420, viewport-fit=cover');
    return 'width=420';
  } catch (e) { return ''; }
}
viewportFix = normalizeStandaloneViewport();

/* ------------------------------------------------------------
   PWA viewport kurtarmasy: Android «Masaüstü sitesi» açyk bolsa
   Chrome meta viewport-y yok sayýar (viewpoint 980px bolýar), şonda
   sahypa öz-özi device-width (360/420) iframe içine alynýar we
   ekrana scalirlenýär — iframe'iň içinde ähli @media kesimleri
   dogry (mobil) işleýär. `?mobi=1` içeri belgisi gaýtadan
   sarmalamazlyk üçin.
   ------------------------------------------------------------ */
let rescued = false;
const MOBI_FLAG = /[?&]mobi=1(&|$|#)/;

function rescueViewport() {
  try {
    if (MOBI_FLAG.test(location.search)) return false;
    const mm = q => (typeof window.matchMedia === 'function' && window.matchMedia(q).matches);
    const installed = mm('(display-mode: standalone)') || mm('(display-mode: minimal-ui)') ||
      (typeof navigator !== 'undefined' && navigator.standalone === true);
    if (!installed || !mm('(pointer: coarse)')) return false;
    const vw = document.documentElement.clientWidth || window.innerWidth || 0;
    if (vw <= 520) return false;
    const screenW = (window.screen && screen.width) || 420;
    const target = Math.max(300, Math.min(screenW, 480));
    const params = new URLSearchParams(location.search);
    params.set('mobi', '1');
    const frame = document.createElement('iframe');
    frame.className = 'rescue-frame';
    frame.setAttribute('title', 'BILIM');
    frame.setAttribute('allow', 'geolocation; microphone; camera');
    frame.setAttribute('src', location.pathname + '?' + params.toString() + (location.hash || ''));
    const fit = () => {
      const w = document.documentElement.clientWidth || window.innerWidth || vw;
      const h = window.innerHeight || document.documentElement.clientHeight || 600;
      const z = w / target;
      frame.style.width = target + 'px';
      frame.style.height = Math.round(h / z) + 'px';
      frame.style.transform = 'scale(' + z + ')';
    };
    fit();
    document.documentElement.classList.add('is-rescue');
    document.body.textContent = '';
    document.body.appendChild(frame);
    if (typeof window.addEventListener === 'function') window.addEventListener('resize', fit);
    rescued = true;
    return true;
  } catch (e) { return false; }
}
rescued = rescueViewport();

/* ------------------------------------------------------------
   Ekran/viewport diagnostikasy: sahypa bir gezek ýüklenende
   POST /api/diag → serwerde diag.log (diňe öz serwerimizde).
   PWA/mobil görnüşiň nädip ölçelýändigini anyklamak üçin.
   ------------------------------------------------------------ */
function sendDiag() {
  if (typeof fetch !== 'function') return;
  try {
    const diagKey = 'bilim-diag' + (MOBI_FLAG.test(location.search) ? ':mobi' : '');
    if (sessionStorage.getItem(diagKey)) return;
    sessionStorage.setItem(diagKey, '1');
  } catch (e) { /* saklanmady */ }
  const metaEl = document.querySelector('meta[name="viewport"]');
  const disp = sel => {
    const el = document.querySelector(sel);
    return el && window.getComputedStyle ? window.getComputedStyle(el).display : '';
  };
  const mm = q => (typeof window.matchMedia === 'function' ? window.matchMedia(q).matches : false);
  const payload = {
    ua: String((typeof navigator !== 'undefined' && navigator.userAgent) || '').slice(0, 200),
    vw: window.innerWidth || 0, vh: window.innerHeight || 0,
    cw: document.documentElement.clientWidth || 0, ch: document.documentElement.clientHeight || 0,
    sw: (window.screen && screen.width) || 0, sh: (window.screen && screen.height) || 0,
    dpr: window.devicePixelRatio || 1,
    coarse: mm('(pointer: coarse)'), fine: mm('(pointer: fine)'),
    standalone: mm('(display-mode: standalone)'), minimal: mm('(display-mode: minimal-ui)'),
    meta: metaEl ? String(metaEl.getAttribute('content') || '') : null,
    fix: viewportFix, rescue: rescued ? 'iframe' : '',
    side: disp('.side'), bar: disp('.mobi-bar'), tabs: disp('.mobi-tabs'),
    tview: document.documentElement.classList.contains('is-tabview'),
    swctl: (navigator.serviceWorker && navigator.serviceWorker.controller) ? 'controlled' : 'none',
    px: Math.min(window.innerWidth || 0, window.innerHeight || 0),
    href: String(location.href).slice(0, 80)
  };
  const send = keys => {
    payload.caches = keys;
    fetch('/api/diag', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    }).catch(() => {});
  };
  if (typeof caches !== 'undefined' && caches && typeof caches.keys === 'function') {
    caches.keys().then(send).catch(() => send([]));
  } else send([]);
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  /* boot() gutarandan soň ölçäris: is-tabview we mobil sekmeler şonda belli bolýar */
  window.addEventListener('load', () => { setTimeout(sendDiag, 900); });
}

const isStandalone = () =>
  (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
  (typeof navigator !== 'undefined' && navigator.standalone === true);
const isIOS = () => /iphone|ipad|ipod/i.test((typeof navigator !== 'undefined' && navigator.userAgent) || '');
let installPrompt = null;

function showInstallButtons(show) {
  $$('#install-btn, #install-btn-welcome, #install-btn-mobi').forEach(b => { b.hidden = !show || isStandalone(); });
}

window.addEventListener('beforeinstallprompt', e => {
  if (e.preventDefault) e.preventDefault();
  installPrompt = e;
  showInstallButtons(true);
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  showInstallButtons(false);
  toast('BILIM programmasy gurnaldy');
});

async function promptInstall() {
  if (isStandalone()) { toast('Programma eýýäm gurnaldy'); return; }
  if (installPrompt) {
    const ev = installPrompt;
    installPrompt = null;
    try {
      ev.prompt();
      if (ev.userChoice && ev.userChoice.then) { try { await ev.userChoice; } catch (e2) { /* yok */ } }
    } catch (e) { /* yok */ }
    showInstallButtons(false);
    return;
  }
  if (isIOS()) { toast('Safari: Paýlaş → «Ekrana goş»'); return; }
  toast('Brauzer menýusyndan «Programma hökmünde gurmak» saýlaň');
}

document.addEventListener('click', e => {
  if (e.target.closest('#install-btn, #install-btn-welcome, #install-btn-mobi')) promptInstall();
});

/* iOS-da beforeinstallprompt bolmaýar — düwmäni el bilen görkezýäris */
if (isIOS() && !isStandalone()) showInstallButtons(true);

/* Başlatma */
let sessionRetryTimer = null;
let sessionRetryCount = 0;
let serverProbeTimer = null;
let serverProbeCount = 0;

/* Sessiýa hakyky gutaryldy (401/403) — token, keş we ulanyjy pozulýar */
function dropSession() {
  apiState.token = '';
  remote.user = null;
  remote.data = null;
  localStorage.removeItem(K_TOKEN);
  storeUser(null);
  pendingView = '';
}

/* `/api/me` tor ýalňyşlygy bilen şowsuz bolsa — yzyna synanyşyk (sessiýa saklanýar) */
function scheduleSessionRetry() {
  if (sessionRetryTimer || sessionRetryCount >= 4) return;
  const delays = [2000, 5000, 10000, 20000];
  const delay = delays[Math.min(sessionRetryCount, delays.length - 1)];
  sessionRetryCount++;
  sessionRetryTimer = setTimeout(async () => {
    sessionRetryTimer = null;
    if (apiState.mode !== 'server' || !apiState.token) return;
    try {
      const me = await api('/api/me');
      remote.user = me.user;
      remote.data = me.data;
      storeUser(me.user);
      localStorage.setItem(K_SESSION, me.user.email);
      sessionRetryCount = 0;
      if (typeof renderAll === 'function') renderAll();
      /* Sessiýa yzyna gelse-de welcome-da galan bolsa — esasy ekrana geç */
      const cur = $$('.view').find(v => v.classList && v.classList.contains('active'));
      const curName = cur ? String(cur.id || '').replace(/^view-/, '') : '';
      if (curName === 'welcome' && isLoggedIn()) {
        const target = pendingView || 'home';
        pendingView = '';
        showView(target);
      }
    } catch (e) {
      if (e && (e.status === 401 || e.status === 403)) {
        dropSession();
        if (typeof renderAll === 'function') renderAll();
        showView('welcome');
        return;
      }
      if (e && e.status === 404) { apiState.mode = 'local'; return; }
      scheduleSessionRetry();
    }
  }, delay);
}

/* Local režime düşen bolsak-da, token bar bolsa — serweriň yzyna gelmegini garaýarys */
function scheduleServerRecovery() {
  if (serverProbeTimer || serverProbeCount >= 4 || !apiState.token || !canServer()) return;
  const delays = [2000, 5000, 10000, 20000];
  const delay = delays[Math.min(serverProbeCount, delays.length - 1)];
  serverProbeCount++;
  serverProbeTimer = setTimeout(async () => {
    serverProbeTimer = null;
    if (apiState.mode === 'server') return;
    try {
      await api('/api/health', { timeout: 6000 });
    } catch (e) { scheduleServerRecovery(); return; }
    apiState.mode = 'server';
    serverProbeCount = 0;
    await syncFromServer();
    if (typeof loadPermCatalog === 'function') await loadPermCatalog();
    const cur = $$('.view').find(v => v.classList && v.classList.contains('active'));
    const curName = cur ? String(cur.id || '').replace(/^view-/, '') : '';
    const hv = hashViewAndCode();
    if (typeof renderAll === 'function') renderAll();
    if (curName === 'welcome' && isLoggedIn()) {
      showView(hv.view && VIEW_TITLES[hv.view] && hv.view !== 'welcome' ? hv.view : 'home');
    }
  }, delay);
}

async function syncFromServer() {
  try { remote.courses = (await api('/api/courses')).courses || []; } catch (e) { /* yok */ }
  try { remote.events = (await api('/api/events')).events || []; } catch (e) { /* yok */ }
  try { remote.rooms = (await api('/api/rooms')).rooms || []; } catch (e) { /* yok */ }
  if (apiState.token) {
    /* Keşdäki ulanyjy — tor gijä galanda hem UI sessiýada galýar */
    if (!remote.user) { const cu = cachedUser(); if (cu) remote.user = cu; }
    try {
      const me = await api('/api/me');
      remote.user = me.user;
      remote.data = me.data;
      storeUser(me.user);
      localStorage.setItem(K_SESSION, me.user.email);
      sessionRetryCount = 0;
    } catch (e) {
      if (e && (e.status === 401 || e.status === 403)) dropSession();
      else if (e && e.status === 404) { apiState.mode = 'local'; remote.user = null; remote.data = null; }
      else scheduleSessionRetry();   // tor ýalňyşlygy: token we keş saklanýar
    }
  }
  if (remote.user) {
    try { remote.summary = await api('/api/users/summary'); } catch (e) { /* yok */ }
    try { remote.ranking = await api('/api/ranking'); } catch (e) { /* yok */ }
  }
}

/* Serwer barmy? (2 synanyşyk; HTTP jogap bolsa derrew karar) */
async function probeServer() {
  for (let i = 0; i < 2; i++) {
    try { await api('/api/health', { timeout: 6000 }); return true; }
    catch (e) {
      if (e && typeof e.status === 'number') return false;   // 404 = /api ýok (statik hosting)
      if (i === 0) await new Promise(r => setTimeout(r, 500));
    }
  }
  return false;
}

async function boot() {
  if (rescued) return;
  if (goDesign(location.hash)) return;
  if (canServer()) {
    const ok = await probeServer();
    if (ok) apiState.mode = 'server';
    else if (apiState.token) apiState.mode = 'server';   // tor çökmegi bolup biler: sessiýany saklaýarys
    else apiState.mode = 'local';
  }
  if (apiState.mode === 'server') { await syncFromServer(); if (typeof loadPermCatalog === 'function') await loadPermCatalog(); }
  else scheduleServerRecovery();

  renderAll();
  /* Canly ýoklama: okuwçy üçin 20 sekuntlyk synag (bildiriş), mugallym paneli üçin 20 sekunt */
  if (typeof setInterval === 'function') {
    setInterval(() => {
      if (apiState.mode !== 'server' || !isLoggedIn()) return;
      const u = currentUser() || {};
      if (u.role === 'student') { if (typeof syncAttLive === 'function') syncAttLive(); }
      else if (typeof panelTab !== 'undefined' && panelTab === 'attendance' && $('#view-teacher') && $('#view-teacher').classList.contains('active')) {
        if (typeof loadAttSessions === 'function') loadAttSessions();
      }
    }, 20000);
  }
  setupDrawObserver();

  /* #room / #book / #course / #event boş kontekstde açylmaly däl */
  const hv0 = hashViewAndCode();
  let startView = hv0.view;
  const guarded = startView === 'room' ? 'chats'
    : startView === 'book' ? 'library'
      : startView === 'course' ? 'courses'
        : startView === 'event' ? 'events'
          : startView === 'exam' ? 'exams' : startView;
  /* Girişsiz ulanyjy diňe welcome ekranynda galýar */
  let first = VIEW_TITLES[guarded] ? guarded : (isLoggedIn() ? 'home' : 'welcome');
  const attLink = hv0.view === 'attendance' && hv0.code;
  const loginCodeLink = !!hv0.code && hv0.view === 'login';
  if (attLink) pendingAttCode = hv0.code;
  if (attLink) { first = isLoggedIn() ? 'attendance' : 'welcome'; if (!isLoggedIn()) pendingView = 'attendance'; }
  else if (loginCodeLink && !isLoggedIn()) first = 'login';
  else if (loginCodeLink && isLoggedIn()) first = 'home';   // giren ulanyjy giriş ekranyna düşmez
  showView(PUBLIC_VIEWS.includes(first) || isLoggedIn() ? first : 'welcome', true);
  if (attLink) { document.documentElement.setAttribute('data-boot', '1'); if (isLoggedIn()) { if (typeof renderAttLive === 'function') renderAttLive(); } return; }
  if (loginCodeLink && !isLoggedIn()) { showView('login'); if (typeof applyScannedCode === 'function') applyScannedCode(hv0.code); }
  document.documentElement.setAttribute('data-boot', '1');
}

boot();

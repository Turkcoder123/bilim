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


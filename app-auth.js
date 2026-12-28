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
  book: '<svg viewBox="0 0 120 60" fill="none"><path d="M60 18c-8-6-18-8-30-7v30c12-1 22 1 30 7 8-6 18-8 30-7V11c-12-1-22 1-30 7z"/><path d="M60 18v30"/><path class="ln-dim" d="M38 25h14M38 33h14M68 25h14M68 33h14"/><path class="ln-blue" d="M60 18V8l9 4-9 4"/></svg>',
  chat: '<svg viewBox="0 0 120 60" fill="none"><rect x="6" y="8" width="44" height="28" rx="11"/><path d="M18 36v10l10-10"/><circle class="ln-blue" cx="17" cy="22" r="3"/><circle class="ln-blue" cx="27" cy="22" r="3"/><circle class="ln-blue" cx="37" cy="22" r="3"/><path d="M58 22h48a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H84l-10 8v-8H58a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6z"/><path class="ln-dim" d="M62 33h36M62 43h22"/></svg>',
  bridge: '<svg viewBox="0 0 120 60" fill="none"><path d="M8 46h104"/><path d="M18 46V24M102 46V24"/><path d="M18 27c22-16 62-16 84 0"/><path d="M40 46V22M60 46V19M80 46V22"/><path class="ln-dim" d="M8 54h18M36 54h16M66 54h20M100 54h12"/><path class="ln-blue" d="M60 19V8l10 4-10 4"/></svg>',
  columns: '<svg viewBox="0 0 120 60" fill="none"><path d="M14 52h92M20 46h80"/><path d="M24 46V26l36-16 36 16v20"/><path d="M36 46V28M48 46V28M72 46V28M84 46V28"/><path class="ln-dim" d="M34 21h52"/><path class="ln-blue" d="M54 46V32a6 6 0 0 1 12 0v14"/></svg>',
  dome: '<svg viewBox="0 0 120 60" fill="none"><path d="M12 52h96"/><path d="M26 46V32a34 20 0 0 1 68 0v14"/><path d="M42 46V34a18 12 0 0 1 36 0v12"/><path class="ln-dim" d="M18 46h84"/><path d="M60 12V5"/><circle class="ln-blue" cx="60" cy="4" r="3"/></svg>',
  calc: '<svg viewBox="0 0 120 60" fill="none"><rect x="40" y="4" width="40" height="52" rx="9"/><rect x="47" y="11" width="26" height="11" rx="3"/><path class="ln-blue" d="M53 16h14"/><path class="ln-dim" d="M40 27h40M71 34h4M71 44h4"/><path d="M49 34h6M59 34h6M49 44h6M59 44h6"/></svg>',
  none: '<svg viewBox="0 0 120 80" fill="none"><rect x="24" y="6" width="54" height="62" rx="6"/><path class="ln-dim" d="M34 22h32M34 34h24M34 46h30"/><circle class="ln-blue" cx="76" cy="50" r="14"/><path class="ln-blue" d="M86 60l10 10"/></svg>'
};

const MOTIFS = {
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9 6.7 19.7l1.1-5.9L3.5 9.7l5.9-.8z"/>',
  bolt: '<path d="M13.4 2.6 6 13.4h4.6L10 21.4l7.4-11H12.6z"/>',
  leaf: '<path d="M20 4c-9 0-14 4-14 10a6 6 0 0 0 6 6c6 0 8-7 8-16z"/><path d="M6 20c2-5 6-8 11-10"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17-3-3-3-14 0-17z"/><path d="M4.9 8.2c2.2 1 4.6 1.5 7.1 1.5s4.9-.5 7.1-1.5M4.9 15.8c2.2-1 4.6-1.5 7.1-1.5s4.9.5 7.1 1.5"/>',
  stripes: '<path d="M6 7c4 2 8 2 12 0M6 12c4 2 8 2 12 0M6 17c4 2 8 2 12 0"/>',
  bar: '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M12 6v12M4 12h16"/>',
  dolphin: '<path d="M3 13c4-1 6-5 10-5 3 0 5 2 5 5s-2 5-5 5-6-2-10-5z"/><path d="m18 8 3-2-1 4"/><path d="M2.5 19.5c2.2 1.1 4.9 1.1 7.1 0s4.9-1.1 7.1 0"/>',
  rocket: '<path d="M12 3c3 2 4 6 4 10l-4 3-4-3c0-4 1-8 4-10z"/><path d="m8 16-2 5 4-2M16 16l2 5-4-2"/><circle cx="12" cy="10" r="1.6"/>',
  fish: '<path d="M3 12c4-5 9-5 13 0-4 5-9 5-13 0z"/><path d="m16 12 5-3v6z"/><circle cx="7" cy="11" r="1"/><circle cx="5" cy="6.5" r="1"/><circle cx="8.5" cy="4.5" r=".8"/>',
  rose: '<circle cx="12" cy="10" r="4"/><path d="M12 14v7M9 18c1.5-1 4.5-1 6 0"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.4A4 4 0 0 1 12 8a4 4 0 0 1 7 2.6C19 15.6 12 20 12 20z"/>',
  robot: '<rect x="5" y="8" width="14" height="11" rx="3.5"/><path d="M12 4.5V8M9 13h.01M15 13h.01M9.5 16.2h5"/>',
  eye: '<path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/>',
  crown: '<path d="M4 18h16M4 18 6 8l4 4 2-6 2 6 4-4 2 10"/><circle cx="12" cy="13.5" r="1.3"/>',
  urn: '<path d="M8 5h8M9 5c0 4-2 5-2 9a5 5 0 0 0 10 0c0-4-2-5-2-9"/><path d="M9 21h6"/><path d="M9.5 12h5M9.5 15.5h5"/>',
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
  if (Array.isArray(c.events)) { remote.events = c.events; }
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
/* Hakyky çäre bar bolsa diňe hakyky ýazgylary görkez; ýok bolsa demo nusgalaryny görkez. */
const allEvents = () => {
  const actual = customEvents();
  const source = actual.length ? actual : EVENTS.map(event => Object.assign({}, event, { _mock: true }));
  const merged = new Map();
  source.forEach(event => {
    if (!event) return;
    const title = String(event.title || event.name || '').trim().toLocaleLowerCase();
    const date = String(event.date || '').trim().toLocaleLowerCase();
    const id = event._id || event.id || '';
    const key = id ? 'id:' + id : title + '|' + date;
    if (title) merged.set(key, event);
  });
  return Array.from(merged.values());
};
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
    location.replace(pendingView === 'attendance' && pendingAttCode ? 'attendance.html?code=' + encodeURIComponent(pendingAttCode) : 'home.html');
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
  location.replace(pendingView === 'attendance' && pendingAttCode ? 'attendance.html?code=' + encodeURIComponent(pendingAttCode) : 'home.html');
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
  location.replace('welcome.html');
  toast('Hasabyňyzdan çykdyňyz');
});

/* Hoş geldiňiz ekranyndaky baş düwme: girişsiz -> Giriş ekrany, girişli -> esas sahypa */
if (welcomeEnter) welcomeEnter.addEventListener('click', () => {
  if (!isLoggedIn()) {
    const params = new URLSearchParams(location.search);
    const next = params.get('next');
    const code = params.get('attcode');
    location.href = next === 'attendance' && code
      ? 'login.html?next=attendance&attcode=' + encodeURIComponent(code)
      : 'login.html';
    return;
  }
  const target = pendingView || 'home';
  pendingView = '';
  showView(target);
});


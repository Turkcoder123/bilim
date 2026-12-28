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
  const emptyPanel = $('#panel-empty');
  if (emptyPanel) emptyPanel.hidden = tabs.length > 0;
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


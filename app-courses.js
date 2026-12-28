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

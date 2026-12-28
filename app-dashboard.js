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
  $('.auth-only').forEach(el => { el.hidden = !logged; });
  $('.guest-only').forEach(el => { el.hidden = logged; });
  if (!logged) return;

  const data = getData();
  const teacher = isStaff();
  const user = currentUser() || {};
  const dashboardTitle = $('#dashboard-title');
  const dashboardRole = $('#dashboard-role');
  const dashboardSub = $('#dashboard-sub');
  const dashboardActions = $('#dashboard-actions');
  if (dashboardTitle) dashboardTitle.textContent = (user.name ? 'Salam, ' + user.name : 'Hoş geldiňiz');
  if (dashboardRole) dashboardRole.textContent = teacher
    ? (isManager() ? 'Dolandyryş merkezi' : 'Mugallym paneli')
    : 'Okuwçy paneli';
  if (dashboardSub) dashboardSub.textContent = teacher
    ? 'Mazmuny, okuwçylary we okuw merkeziniň işlerini dolandyryň.'
    : 'Okuw ösüşiňizi yzarlaň we indiki ädimiňizi saýlaň.';
  if (dashboardActions) dashboardActions.innerHTML = teacher
    ? '<button class="btn primary" type="button" data-goto="teacher">Dolandyryş panelini aç</button><button class="btn ghost" type="button" data-goto="events">Çäreleri gör</button>'
    : '<button class="btn primary" type="button" data-goto="courses">Kurslary gözden geçir</button><button class="btn ghost" type="button" data-goto="exams">Synaglara geç</button>';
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


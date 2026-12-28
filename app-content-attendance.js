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


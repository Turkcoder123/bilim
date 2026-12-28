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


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


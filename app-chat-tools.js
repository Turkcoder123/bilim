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


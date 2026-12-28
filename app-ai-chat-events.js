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

function newMemory(serverCards) {
  const source = Array.isArray(serverCards) && serverCards.length === 8
    ? serverCards : shuffle(MEM_KEYS.concat(MEM_KEYS)).map((key, i) => ({ id: i, key }));
  const deck = source.slice().sort((a, b) => Number(a.id) - Number(b.id))
    .map(card => ({ id: Number(card.id), key: card.key, open: false, matched: false }));
  mem = { deck, first: null, lock: false, moves: 0, flips: [], won: false };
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

async function openMemory() {
  if (apiState.mode === 'server') {
    xpSessions.memory = '';
    const sid = await xpStart('memory');
    const challenge = xpSessions.memoryChallenge;
    if (!sid || !challenge || !Array.isArray(challenge.cards)) {
      toast('Hafiza oýny serwerden ýüklenmedi. Täzeden synanyşyň.');
      return;
    }
    xpSessions.memory = sid;
    newMemory(challenge.cards);
  } else {
    newMemory();
  }
  renderMemory();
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
  xpComplete({ kind: 'memory', flips: mem.flips.slice(), sid: xpSessions.memory }).then(res => {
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
  mem.flips.push(id);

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
  const challenge = mathGame && mathGame.questions;
  if (Array.isArray(challenge) && challenge[mathGame.round]) {
    const item = challenge[mathGame.round];
    const answer = item.op === '+' ? item.a + item.b : item.op === '-' ? item.a - item.b : item.a * item.b;
    mathGame.q = { ...item, answer };
    return;
  }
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
  if (g.loading || g.error) {
    openModal('Mental arifmetik', `
      <p class="empty-hint">${g.loading ? 'Synag taýýarlanýar…' : esc(g.error)}</p>
      <div class="form-foot"><button class="btn ghost sm" type="button" id="math-restart">Täzeden</button></div>`);
    return;
  }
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
  const serverChallenge = apiState.mode === 'server' && !!apiState.token;
  mathGame = {
    round: 0, total: 10, score: 0, locked: false, q: null,
    answers: [], questions: null, loading: serverChallenge, error: ''
  };
  if (!serverChallenge) {
    nextMathQuestion();
    renderMath();
    return;
  }
  renderMath();
  const activeGame = mathGame;
  xpStart('math').then(sid => {
    if (mathGame !== activeGame) return;
    xpSessions.math = sid;
    if (sid && Array.isArray(xpSessions.mathChallenge) && xpSessions.mathChallenge.length === 10) {
      mathGame.questions = xpSessions.mathChallenge;
      mathGame.total = mathGame.questions.length;
      mathGame.round = 0;
      mathGame.loading = false;
      nextMathQuestion();
    } else {
      mathGame.loading = false;
      mathGame.error = 'Synagy serwerden alyp bolmady. Täzeden synanyşyň.';
    }
    renderMath();
  });
}

function mathAnswer(value) {
  const g = mathGame;
  if (!g || g.locked || !g.q) return;
  g.locked = true;
  const ok = value === g.q.answer;
  g.answers.push(value);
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
  xpComplete({ kind: 'math', answers: g.answers, sid: xpSessions.math }).then(res => {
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
    eventTools.innerHTML = ev._mock
      ? '<span class="pill">Demo çäre · gatnaşmak elýeterli däl</span>'
      : joined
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
          <p>${ev._mock ? 'Bu diňe interfeýsi görkezmek üçin demo çäresidir. Hakyky çäre döredilende şu ýerde görkeziler.' : joined ? 'Bu çärä ýazyldyňyz. Ýatlatma portalda görkeziler.' : 'Ýeriňizi ätiýaç ediň — çäre sanawy çäkli.'}</p>
          ${joined || ev._mock ? '' : `<button class="btn primary sm" type="button" data-event="${esc(title)}">Goşulmak</button>`}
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
        ${ev._mock
          ? '<span class="pill demo-event-label">Demo</span>'
          : `<button class="btn ${joined ? 'ghost' : 'primary'} sm join-event ${joined ? 'joined' : ''}" type="button" data-event="${esc(ev.title)}" ${joined ? 'disabled' : ''}>${joined ? 'Goşuldy' : 'Goşulmak'}</button>`}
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
  const selectedEvent = eventByTitle(title);
  if (selectedEvent && selectedEvent._mock) return;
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


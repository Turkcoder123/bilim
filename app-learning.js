/* ---------- Kitabyň özeti (books.js maglumatlary + PDF) ---------- */
const bookPage = $('#book-page');
const bookTitleEl = $('#book-title');
const bookAuthorEl = $('#book-author');
const bookTools = $('#book-tools');
let currentBook = '';

function bookInfo(title) {
  return (typeof BOOK_INFO !== 'undefined' && BOOK_INFO[title]) || null;
}

function bookLevelOf(title) {
  return Object.keys(BOOKS).find(lvl => BOOKS[lvl].some(b => b.title === title)) || '';
}

function openBook(title) {
  const info = bookInfo(title);
  const meta = ALL_BOOKS().find(b => b.title === title);
  if (!info || !meta) { showView('library'); return; }
  currentBook = title;
  const level = bookLevelOf(title);
  const data = isLoggedIn() ? getData() : defaultData();
  const has = (data.collection || []).includes(title);

  if (bookTitleEl) bookTitleEl.textContent = title;
  if (bookAuthorEl) bookAuthorEl.textContent = meta.author + ' · ' + level;
  if (bookTools) bookTools.innerHTML = `
    <a class="btn primary sm" href="${esc(info.pdf)}" target="_blank" rel="noopener">PDF aç</a>
    <button class="btn ghost sm join-book ${has ? 'joined' : ''}" type="button" data-collect="${esc(title)}">
      ${has ? 'Kolleksiýada' : 'Kolleksiýa goş'}
    </button>`;

  if (bookPage) bookPage.innerHTML = `
    <div class="book-side">
      <div class="book-cover book-cover-lg" aria-hidden="true">
        <span class="book-cover-title">${esc(meta.cover)}</span>
        <span class="book-cover-art">${motifSvg(meta.motif)}</span>
      </div>
      <dl class="book-meta">
        <div><dt>Dereje</dt><dd>${esc(level)}</dd></div>
        <div><dt>Awtor</dt><dd>${esc(meta.author)}</dd></div>
        <div><dt>PDF</dt><dd>${info.pages} sahypa</dd></div>
      </dl>
    </div>
    <div class="book-main">
      <p class="book-lead">${esc(info.lead)}</p>
      <section class="book-block">
        <h2>Mazmuny</h2>
        ${info.summary.map(p => `<p>${esc(p)}</p>`).join('')}
      </section>
      <section class="book-block">
        <h2>Esasy pikirler</h2>
        <ul class="book-points">${info.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
      </section>
      <section class="book-block">
        <h2>${esc(info.castLabel)}</h2>
        <ul class="book-points">${info.cast.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      </section>
      <section class="book-block">
        <h2>Peýdaly sözler</h2>
        <table class="book-words">
          <thead><tr><th scope="col">Iňlisçe</th><th scope="col">Türkmençe</th></tr></thead>
          <tbody>${info.words.map(w => `<tr><td>${esc(w.en)}</td><td>${esc(w.tk)}</td></tr>`).join('')}</tbody>
        </table>
      </section>
      <section class="book-block">
        <h2>Soraglar</h2>
        <ol class="book-asks">${info.ask.map(q => `<li>${esc(q)}</li>`).join('')}</ol>
      </section>
      <section class="book-block">
        <h2>PDF gollanma</h2>
        <p>${esc(title)} boýunça ${info.pages} sahypalyk okuw gollanmasy: mazmuny, esasy pikirler, söz baýlygy we soraglar.</p>
        <div class="form-foot">
          <a class="btn primary" href="${esc(info.pdf)}" target="_blank" rel="noopener">PDF aç</a>
        </div>
      </section>
    </div>`;

  showView('book');
}

/* «Özet» düwmesi: kitap karty, gözleg netijeleri we kitap sahypasy üçin umumy */
document.addEventListener('click', e => {
  const openBtn = e.target.closest('[data-open-book]');
  if (openBtn) openBook(openBtn.dataset.openBook);
});

/* Kolleksiýa: kartda-da, özet sahypasynda-da işleýär */
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-collect]');
  if (!btn) return;
  if (!isLoggedIn()) { showView('library'); return; }
  const title = btn.dataset.collect;
  let added = false;
  const local = apiState.mode !== 'server';
  mutate(d => {
    d.collection = d.collection || [];
    const i = d.collection.indexOf(title);
    if (i >= 0) { d.collection.splice(i, 1); if (local) d.xp = Math.max(0, d.xp - XP.collect); }
    else { d.collection.push(title); if (local) d.xp += XP.collect; added = true; }
  });
  renderBooks();
  if (currentBook && $('#view-book') && $('#view-book').classList.contains('active')) openBook(currentBook);
  if (!added) { toast('«' + title + '» kolleksiýadan aýryldy'); return; }
  if (local) { toast('«' + title + '» kolleksiýa goşuldy · +' + XP.collect + ' XP'); return; }
  xpComplete({ kind: 'collect', id: title }).then(res => {
    if (res && res.awarded) toast('«' + title + '» kolleksiýa goşuldy · +' + res.awarded + ' XP');
    else toast('«' + title + '» kolleksiýa goşuldy');
  });
});

/* ------------------------------------------------------------
   Synaglar — ýakynlaşýan synag tertibi, güvenlik kody bilen.
   Her synag öz sorag bankyndan 10 sorag alýar.
   ------------------------------------------------------------ */
let EXAM_BANKS = {
  english: [
    { q: 'Which word is the article?', options: ['a', 'the', 'is', 'are'], correct: 1 },
    { q: 'Choose the correct sentence.', options: ['I am a student.', 'I is a student.', 'I are a student.', 'I be a student.'], correct: 0 },
    { q: 'What is the plural of "child"?', options: ['childs', 'children', 'childes', 'childrens'], correct: 1 },
    { q: 'She ___ to school every day.', options: ['go', 'goes', 'going', 'gone'], correct: 1 },
    { q: 'Which word is a preposition?', options: ['quickly', 'in', 'and', 'she'], correct: 1 },
    { q: 'What is the past tense of "go"?', options: ['goed', 'gone', 'went', 'going'], correct: 2 },
    { q: 'We use "an" before…', options: ['a consonant sound', 'a vowel sound', 'a number', 'a plural noun'], correct: 1 },
    { q: 'Choose the correct question.', options: ['Where you live?', 'Where do you live?', 'Where you do live?', 'You live where?'], correct: 1 },
    { q: 'They ___ playing football now.', options: ['am', 'is', 'are', 'be'], correct: 2 },
    { q: 'A synonym of "happy" is…', options: ['sad', 'angry', 'glad', 'tired'], correct: 2 }
  ],
  math: [
    { q: '7 + 8 = ?', options: ['15', '14', '16', '17'], correct: 0 },
    { q: '12 × 4 = ?', options: ['44', '46', '48', '52'], correct: 2 },
    { q: '81 ÷ 9 = ?', options: ['7', '8', '9', '11'], correct: 2 },
    { q: '25 − 9 = ?', options: ['14', '16', '15', '18'], correct: 1 },
    { q: 'Haýsy san jübüt (even)?', options: ['17', '23', '34', '45'], correct: 2 },
    { q: 'Bir sagatda näçe minut bar?', options: ['45', '60', '30', '90'], correct: 1 },
    { q: '3² + 4 = ?', options: ['10', '12', '13', '14'], correct: 2 },
    { q: '80-iň 50 %-i näçe?', options: ['30', '35', '40', '45'], correct: 2 },
    { q: '4, 8, 12, 16, … nobatdaky san?', options: ['18', '20', '22', '24'], correct: 1 },
    { q: 'Üçburçlugyň burçlarynyň jemi näçe gradus?', options: ['180', '90', '270', '360'], correct: 0 }
  ],
  web: [
    { q: 'HTML-de sahypanyň ady haýsy elementde ýazylýar?', options: ['<title>', '<head>', '<h1>', '<meta>'], correct: 0 },
    { q: 'CSS-de zemin reňkini haýsy häsiýet berýär?', options: ['color', 'background-color', 'font-color', 'fill'], correct: 1 },
    { q: 'Haýsy teg sahypada sözbaşy döredýär?', options: ['<div>', '<span>', '<h1>', '<br>'], correct: 2 },
    { q: 'Baglanyşygy täze penjiredäki açýan häsiýet haýsy?', options: ['target="_blank"', 'rel="noopener"', 'href="#new"', 'open="new"'], correct: 0 },
    { q: 'Flex konteýneri haýsy häsiýet bilen döredilýär?', options: ['display: grid', 'display: flex', 'position: flex', 'align: flex'], correct: 1 },
    { q: 'Haýsy ýazgy dogry CSS-ä?', options: ['p { color: red; }', 'p = { color: red }', 'p(color: red)', 'p: color(red)'], correct: 0 },
    { q: 'JavaScript-de üýtgemez baha haýsy söz bilen yglan edilýär?', options: ['let', 'var', 'const', 'define'], correct: 2 },
    { q: 'Sahypanyň esasy mazmunynyň konteýneri haýsy teg bolýar?', options: ['<main>', '<body>', '<section>', '<article>'], correct: 0 },
    { q: 'Tekstiň ölçegini haýsy häsiýet belleýär?', options: ['text-width', 'font-size', 'text-size', 'size'], correct: 1 },
    { q: 'Elementiň içindäki boşlugy haýsy häsiýet artdyrýar?', options: ['margin', 'padding', 'border', 'outline'], correct: 1 }
  ],
  python: [
    { q: 'Ekrana çykarmak üçin haýsy funksiýa ulanylýar?', options: ['echo()', 'print()', 'console.log()', 'write()'], correct: 1 },
    { q: 'Bitin sanlaryň tipi haýsy?', options: ['int', 'num', 'integer', 'digit'], correct: 0 },
    { q: 'len("BILIM") näçe gaýtarýar?', options: ['4', '5', '6', '7'], correct: 1 },
    { q: 'Sanawyň (list) nähili ýazylýar?', options: ['(1, 2, 3)', '{1, 2, 3}', '[1, 2, 3]', '<1, 2, 3>'], correct: 2 },
    { q: 'Şertiň (if) dogry ýazgysy haýsy?', options: ['if x > 5:', 'if (x > 5) {', 'if x > 5 then', 'if x > 5 {'], correct: 0 },
    { q: 'Teswir (comment) haýsy nyşan bilen başlaýar?', options: ['//', '#', '/*', '--'], correct: 1 },
    { q: '"bilim".upper() näme gaýtarýar?', options: ['BILIM', 'bilim', 'Bilim', 'bILIM'], correct: 0 },
    { q: 'Haýsy söz Python-da açar söz däl?', options: ['def', 'class', 'fun', 'while'], correct: 2 },
    { q: '2 ** 3 näçe bolar?', options: ['6', '8', '9', '16'], correct: 1 },
    { q: 'Sanawyň elementleriniň sanyny haýsy funksiýa berýär?', options: ['size()', 'count()', 'len()', 'length()'], correct: 2 }
  ]
};

/* Ýakynlaşýan synaglar: her biriniň öz güvenlik kody bar (mugallym berýär) */
const EXAM_CATS = [
  { id: 'en', name: 'Iňlis dili' },
  { id: 'math', name: 'Matematika' },
  { id: 'web', name: 'Web design' },
  { id: 'py', name: 'Python' }
];

let EXAMS = [
  {
    id: 'ex-en-basic', cat: 'en', bank: 'english', code: '4821', motif: 'globe',
    title: 'English — Başlangyç synag', sub: 'Headway Beginner · modul 1–5',
    date: '5 Ýanwar, 2027', time: '10:00 – 10:30', room: 'Room 1', minutes: 20,
    lead: 'Başlangyç derejäniň esas grammatikasy: artikllar, işlik zamanlary we söz tertibi.',
    what: ['10 sorag · her soragda 4 jogapdan biri dogry', 'Dowamlylygy: 20 minut', 'Her dogry jogap: +10 XP']
  },
  {
    id: 'ex-math-mental', cat: 'math', bank: 'math', code: '7315', motif: 'bolt',
    title: 'Matematika — Mental hasap', sub: 'Arifmetik türgenleşik · 1-nji tapgyr',
    date: '7 Ýanwar, 2027', time: '11:00 – 11:20', room: 'Room 2', minutes: 15,
    lead: 'Goşmak, aýyrmak, köpeltmek we göterim hasaplary boýunça çalt pikir synagy.',
    what: ['10 sorag · san hasaplary', 'Dowamlylygy: 15 minut', 'Her dogry jogap: +10 XP']
  },
  {
    id: 'ex-web-basics', cat: 'web', bank: 'web', code: '2468', motif: 'bar',
    title: 'Web design — Esaslar', sub: 'HTML we CSS sintaksisi',
    date: '9 Ýanwar, 2027', time: '14:00 – 14:25', room: 'Room 3', minutes: 25,
    lead: 'HTML tegmekleri, CSS häsiýetleri we sahypa gurluşy boýunça esasy soraglar.',
    what: ['10 sorag · HTML/CSS', 'Dowamlylygy: 25 minut', 'Her dogry jogap: +10 XP']
  },
  {
    id: 'ex-py-start', cat: 'py', bank: 'python', code: '9034', motif: 'robot',
    title: 'Python — Başlangyç', sub: 'Sintaksis we esas düşünjeler',
    date: '12 Ýanwar, 2027', time: '09:30 – 09:55', room: 'Room 1', minutes: 25,
    lead: 'Python sintaksisi, üýtgeýänler, sanawlar we ýönekeý funksiýalar.',
    what: ['10 sorag · Python esaslary', 'Dowamlylygy: 25 minut', 'Her dogry jogap: +10 XP']
  }
];
const examById = id => EXAMS.find(e => e.id === id) || null;
const examBank = exam => (EXAM_BANKS[exam.bank] || []);
/* Sorag sany: server modunda dogry jogaplar gelmeýär — diňe `questionCount` bolýar */
const examCount = ex => {
  if (!ex) return 0;
  if (typeof ex.questionCount === 'number') return ex.questionCount;
  if (Array.isArray(ex.questions) && ex.questions.length) return ex.questions.length;
  return examBank(ex).length;
};
const examResults = () => (isLoggedIn() ? (getData().exams || {}) : {});

let quizBank = [];
let quizExamId = '';
let quizIndex = 0;
let quizScore = 0;
let quizLocked = false;
/* Server modundaky synag sessiýasy: {id, questions, ends, total} */
let quizAttempt = null;

function renderQuiz() {
  const card = $('#quiz-card');
  if (!card) return;
  quizLocked = false;
  const item = quizBank[quizIndex];
  if (!item) return;
  card.innerHTML = `
    <div class="quiz-progress">${quizIndex + 1} / ${quizBank.length}</div>
    <div class="quiz-bar"><span style="width:${Math.round(quizIndex / quizBank.length * 100)}%"></span></div>
    <h3>${esc(item.q)}</h3>
    <div class="quiz-options">
      ${item.options.map((opt, i) => `
        <button class="quiz-opt" type="button" data-index="${i}" style="animation-delay:${i * 50}ms">
          <span class="radio" aria-hidden="true"></span>${esc(opt)}
        </button>`).join('')}
    </div>
    <div class="quiz-foot">
      <span id="quiz-feedback" aria-live="polite"></span>
      <button class="btn primary" id="quiz-next" type="button">Dowam et</button>
    </div>
  `;
  const bar = card.querySelector('.quiz-bar span');
  if (bar) raf(() => { bar.style.width = Math.round((quizIndex + 1) / quizBank.length * 100) + '%'; });
}

async function renderQuizResult() {
  const card = $('#quiz-card');
  if (!card) return;
  const exam = examById(quizExamId);
  let total = quizBank.length;
  let score = quizScore;
  let gained = score * XP.quizPer;
  let best = 0;
  let serverMode = false;
  let review = null;

  if (apiState.mode === 'server' && quizAttempt) {
    /* Server mody: netije we XP diňe serwerden (dogaplar serwerde barlanýar) */
    serverMode = true;
    try {
      const fin = await api('/api/exams/attempt/' + quizAttempt.id + '/finish', { method: 'POST', body: {} });
      score = Number(fin.score || 0);
      total = Number(fin.total || total);
      gained = Number(fin.xp || 0);
      best = Number(fin.best || score);
      review = Array.isArray(fin.review) ? fin.review : null;
      if (remote.data) {
        remote.data.exams = remote.data.exams || {};
        remote.data.exams[quizExamId] = {
          best: best, last: score, plays: Number(fin.plays || 1), at: Date.now()
        };
        if (typeof fin.xpTotal === 'number') remote.data.xp = fin.xpTotal;
        remote.data.quiz = remote.data.quiz || { best: 0, last: 0, plays: 0 };
        remote.data.quiz.plays = (remote.data.quiz.plays || 0) + 1;
        remote.data.quiz.last = score;
        remote.data.quiz.best = Math.max(remote.data.quiz.best || 0, score);
      }
    } catch (err) {
      if (k_fb(card)) k_fb(card).textContent = (err && err.message) || '';
    }
    quizAttempt = null;
  } else {
    mutate(d => {
      d.exams = d.exams || {};
      const prev = d.exams[quizExamId] || { best: 0, last: 0, plays: 0 };
      d.exams[quizExamId] = {
        best: Math.max(prev.best || 0, score), last: score,
        plays: (prev.plays || 0) + 1, at: Date.now()
      };
      d.quiz = d.quiz || { best: 0, last: 0, plays: 0 };
      d.quiz.plays += 1;
      d.quiz.last = score;
      d.quiz.best = Math.max(d.quiz.best || 0, score);
      d.xp += gained;
      best = d.exams[quizExamId].best;
    });
  }

  const note = score >= 8
    ? 'Ajaýyp! Siz hakyky bilimdar!'
    : score >= 5
      ? 'Gowy! Has öňe gitmek üçin ýene synanyşyň.'
      : 'Başlangyç üçin gowy! Täzeden türgenleşiň.';

  card.innerHTML = `
    <div class="quiz-result">
      <span class="quiz-progress">Netije · ${esc(exam ? exam.title : 'Synag')}</span>
      <div class="score">${score} / ${total}</div>
      <p>${esc(note)}</p>
      <p>Iň gowy netije: ${best} / ${total} · +${gained} XP</p>
      ${review ? `<p class="quiz-review">${review.map(r => `<span class="${r.correct ? 'ok' : 'no'}">${r.i + 1}${r.correct ? ' ✓' : (r.answered ? ' ✗' : ' —')}</span>`).join(' ')}</p>` : ''}
      <div class="form-foot">
        <button class="btn primary" id="quiz-restart" type="button">Täzeden başla</button>
        <button class="btn ghost" type="button" data-goto="exams">Synaglar</button>
      </div>
    </div>
  `;

  const restart = $('#quiz-restart', card);
  if (restart) restart.addEventListener('click', () => {
    quizIndex = 0;
    quizScore = 0;
    if (serverMode) { quizAttempt = null; gateExam(quizExamId); return; }  // täze synag sessiýasy (kod bilen)
    renderQuiz();
  });
  if (serverMode && typeof renderHome === 'function') renderHome();
  renderExams();
}

function k_fb(card) {
  return card ? card.querySelector('#quiz-feedback') : null;
}

/* Synag soraglaryndaky basyşlar: jogap saýlamak we indiki sorag */
document.addEventListener('click', async e => {
  const opt = e.target.closest('#quiz-card .quiz-opt');
  const nextBtn = e.target.closest('#quiz-card #quiz-next');
  if (!opt && !nextBtn) return;

  if (opt && !quizLocked) {
    quizLocked = true;
    const item = quizBank[quizIndex];
    if (!item) return;
    const picked = Number(opt.dataset.index);
    const opts = $$('#quiz-card .quiz-opt');
    opts.forEach(o => o.classList.add('disabled'));
    const fb = $('#quiz-feedback');

    if (apiState.mode === 'server' && quizAttempt) {
      /* Server mody: jogap serwerde barlanýar (dogry indeks jogapdan soň gelýär) */
      try {
        const res = await api('/api/exams/attempt/' + quizAttempt.id + '/answer', {
          method: 'POST', body: { index: (item.i !== undefined ? item.i : quizIndex), option: picked }
        });
        if (res && res.saved) {
          /* Resmi synag: dogry jogap synag gutarýança görkezilmeýär */
          opt.classList.add('selected');
          if (fb) fb.textContent = 'Jogap ýazga alyndy';
          return;
        }
        const right = Number(res.correctIndex);
        if (opts[right]) opts[right].classList.add('correct');
        if (res.correct) {
          quizScore++;
          if (fb) fb.textContent = 'Dogry!';
        } else {
          opt.classList.add('wrong');
          if (fb) fb.textContent = 'Ýalňyş. Dogry jogap: ' + (item.options[right] || '');
        }
      } catch (err) {
        if (fb) fb.textContent = (err && err.message) || 'Jogap iberilmedi';
        opts.forEach(o => o.classList.remove('disabled'));
        opt.classList.remove('wrong');
        quizLocked = false;
      }
      return;
    }

    if (!item.correct && item.correct !== 0) return;
    opts[item.correct].classList.add('correct');
    if (picked === item.correct) {
      quizScore++;
      if (fb) fb.textContent = 'Dogry!';
    } else {
      opt.classList.add('wrong');
      if (fb) fb.textContent = 'Ýalňyş. Dogry jogap: ' + item.options[item.correct];
    }
    return;
  }

  if (nextBtn) {
    if (!quizLocked) { toast('Ilki bilen jogap saýlaň'); return; }
    quizIndex++;
    if (quizIndex >= quizBank.length) renderQuizResult();
    else renderQuiz();
  }
});

/* ---------- Synag sanawy (kitaphana ýaly: sekmeler + kartlar) ---------- */
const examTabs = $('#exam-tabs');
const examCards = $('#exam-cards');
const examProgress = $('#exam-progress');
const examPage = $('#exam-page');
const examTitleEl = $('#exam-title');
const examSubEl = $('#exam-sub');
const examTools = $('#exam-tools');
let examCat = 'all';
let currentExamId = '';

function renderExamTabs() {
  if (!examTabs) return;
  const res = examResults();
  const done = Object.keys(res).length;
  const rows = [{ id: 'all', label: 'Ähli', n: EXAMS.length }]
    .concat(EXAM_CATS.map(c => ({ id: c.id, label: c.name, n: EXAMS.filter(x => x.cat === c.id).length })))
    .concat([{ id: 'results', label: 'Netijelerim' + (done ? ' (' + done + ')' : ''), n: 0 }]);
  examTabs.innerHTML = rows.map(t => `
    <button class="tab ${t.id === examCat ? 'active' : ''}" type="button" role="tab"
      aria-selected="${t.id === examCat}" data-exam-cat="${esc(t.id)}">
      ${esc(t.label)}${t.n ? ` <span class="cat-n">${t.n}</span>` : ''}
    </button>`).join('');
}

function renderExams() {
  if (!examCards) return;
  renderExamTabs();
  const res = examResults();
  const list = examCat === 'results'
    ? EXAMS.filter(ex => res[ex.id])
    : (examCat === 'all' ? EXAMS : EXAMS.filter(ex => ex.cat === examCat));

  if (!list.length) {
    examCards.innerHTML = `<p class="empty-hint">${examCat === 'results'
      ? 'Heniz synag tabşyrylmady. Islän synagyňyzy saýlap başlaň.'
      : 'Bu bölümde ýakynlaşýan synag ýok.'}</p>`;
  } else {
    examCards.innerHTML = list.map((ex, i) => {
      const r = res[ex.id];
      const cat = EXAM_CATS.find(c => c.id === ex.cat);
      const total = examCount(ex);
      return `
        <article class="exam-card${r ? ' passed' : ''}" data-exam-card="${esc(ex.id)}" style="animation-delay:${i * 45}ms">
          <div class="exam-cover">
            <span class="exam-cover-art" aria-hidden="true">${motifSvg(ex.motif)}</span>
            <span class="exam-cover-date">${esc(ex.date)}</span>
          </div>
          <span class="exam-cat">${esc(cat ? cat.name : '')}</span>
          <h3>${esc(ex.title)}</h3>
          <p class="author">${esc(ex.sub)}</p>
          <p class="exam-meta">${esc(ex.time)} · ${esc(ex.room)} · ${total} sorag</p>
          ${r ? `<p class="exam-best">Iň gowy: ${r.best} / ${total} · ${r.plays} synanyşyk</p>` : ''}
          <div class="exam-actions">
            <button class="btn primary sm" type="button" data-exam-start="${esc(ex.id)}">Başla</button>
            <button class="btn ghost sm" type="button" data-open-exam="${esc(ex.id)}">Maglumat</button>
          </div>
        </article>`;
    }).join('');
  }

  if (examProgress) {
    const done = Object.keys(res).length;
    examProgress.textContent = done
      ? done + ' / ' + EXAMS.length + ' synag tabşyryldy · netijeler «Netijelerim» sekmesinde'
      : EXAMS.length + ' ýakynlaşýan synag · güvenlik kody mugallymdan alynýar';
  }
}

if (examTabs) {
  examTabs.addEventListener('click', e => {
    const tab = e.target.closest('[data-exam-cat]');
    if (!tab) return;
    examCat = tab.dataset.examCat;
    renderExams();
  });
}

/* ---------- Güvenlik kody derwezesi + synag sahypasy ---------- */
const examGate = { id: '', fails: 0, until: 0 };

function examCodeOk(exam, value) {
  const digits = String(value || '').replace(/\D+/g, '');
  return !!exam && digits === exam.code;
}

function gateExam(id) {
  const ex = examById(id);
  if (!ex) return;
  if (!isLoggedIn()) { showView('login'); return; }
  if (Date.now() < examGate.until) {
    toast('Köp synanyşyk boldy. ' + Math.ceil((examGate.until - Date.now()) / 1000) + ' sekuntdan soň synanyşyň');
    return;
  }
  examGate.id = id;
  openModal('Güvenlik kody — ' + ex.title, `
    <p>«${esc(ex.title)}» synagyna girmek üçin güvenlik koduny giriziň. Kod diňe mugallymdan alynýar — şeýdip diňe hakly okuwçylar synaga girýär.</p>
    <form id="exam-code-form" novalidate>
      <div class="field">
        <label for="exam-code">Güvenlik kody</label>
        <input id="exam-code" type="text" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="4 sanly kod" aria-describedby="err-exam-code">
        <p class="err" id="err-exam-code" aria-live="polite"></p>
      </div>
      <div class="form-foot">
        <button class="btn primary" type="submit">Barla we başla</button>
        <button class="btn ghost" type="button" id="exam-code-cancel">Ýatyr</button>
      </div>
    </form>`);
  const input = $('#exam-code');
  if (input && input.focus) input.focus();
}

function examCodeFail(errEl, input, msg) {
  examGate.fails += 1;
  if (examGate.fails >= 3) {
    examGate.fails = 0;
    examGate.until = Date.now() + 30000;
    closeModal();
    toast('Kod 3 gezek nädogry. 30 sekuntdan soň synanyşyň');
    return;
  }
  if (errEl) errEl.textContent = msg;
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.value = '';
    if (input.focus) input.focus();
  }
}

async function checkExamCode(e) {
  if (e) e.preventDefault();
  const ex = examById(examGate.id);
  if (!ex) { closeModal(); return; }
  const input = $('#exam-code');
  const errEl = $('#err-exam-code');
  const value = input ? input.value : '';
  if (apiState.mode === 'server') {
    /* Server mody: kod serverde barlanýar, soraglar (jogapsyz) şol ýerden gelýär */
    try {
      const res = await api('/api/exams/' + encodeURIComponent(ex.id) + '/start', {
        method: 'POST', body: { id: ex.id, code: value }
      });
      examGate.fails = 0;
      closeModal();
      toast('Kod dogry — synag başlaýar');
      quizAttempt = { id: res.attemptId, questions: res.questions || [], ends: res.ends, total: res.total || 0, mode: res.mode || 'formal' };
      openExam(ex.id, true);
    } catch (err) {
      if (err && err.status === 403) { examCodeFail(errEl, input, 'Güvenlik kody nädogry. Mugallymyňyzdan takykladyň.'); return; }
      if (errEl) errEl.textContent = (err && err.message) || 'Synag başlamady';
    }
    return;
  }
  if (examCodeOk(ex, value)) {
    examGate.fails = 0;
    closeModal();
    toast('Kod dogry — synag başlaýar');
    openExam(ex.id, true);
    return;
  }
  examCodeFail(errEl, input, 'Güvenlik kody nädogry. Mugallymyňyzdan takykladyň.');
}

if (modalBody) {
  modalBody.addEventListener('submit', e => {
    if (e.target && e.target.id === 'exam-code-form') checkExamCode(e);
  });
  modalBody.addEventListener('click', e => {
    if (e.target.closest('#exam-code-cancel')) closeModal();
  });
}

/* Synag kartyndaky basyşlar: «Başla» -> kod derwezesi, «Maglumat» -> sahypa */
document.addEventListener('click', e => {
  const startBtn = e.target.closest('[data-exam-start]');
  if (startBtn) { gateExam(startBtn.dataset.examStart); return; }
  const openBtn = e.target.closest('[data-open-exam]');
  if (openBtn) { openExam(openBtn.dataset.openExam); return; }
  const cardEl = e.target.closest('[data-exam-card]');
  if (cardEl) gateExam(cardEl.dataset.examCard);
});

function openExam(id, start) {
  const ex = examById(id);
  if (!ex) { showView('exams'); return; }
  currentExamId = id;
  const total = examCount(ex);
  const res = examResults()[id];
  const cat = EXAM_CATS.find(c => c.id === ex.cat);
  if (examTitleEl) examTitleEl.textContent = ex.title;
  if (examSubEl) examSubEl.textContent = [cat ? cat.name : '', ex.date, ex.time, ex.room].filter(Boolean).join(' · ');
  if (examTools) {
    examTools.innerHTML = res
      ? `<span class="pill">Iň gowy netije: ${res.best} / ${total}</span>`
      : '<span class="pill">Heniz tabşyrylmady</span>';
  }
  if (examPage) {
    examPage.innerHTML = `
      <aside class="book-side">
        <div class="exam-cover exam-cover-lg" aria-hidden="true">
          <span class="exam-cover-art">${motifSvg(ex.motif)}</span>
          <span class="exam-cover-date">${esc(ex.date)}</span>
        </div>
        <dl class="book-meta">
          <div><dt>Sene</dt><dd>${esc(ex.date)}</dd></div>
          <div><dt>Wagt</dt><dd>${esc(ex.time)}</dd></div>
          <div><dt>Ýer</dt><dd>${esc(ex.room)}</dd></div>
          <div><dt>Sorag</dt><dd>${total} sorag</dd></div>
          <div><dt>Dowamlylygy</dt><dd>${ex.minutes} minut</dd></div>
        </dl>
        <div class="card enroll-card" id="exam-start-card">
          <h3>Güvenlik kody</h3>
          <p>Synaga girmek üçin mugallymdan alnan kody giriziň. Dogry kod girizilenden soň soraglar açylýar.</p>
          <button class="btn primary sm" type="button" data-exam-start="${esc(ex.id)}">Synaga başla</button>
        </div>
      </aside>
      <div class="book-main">
        <p class="book-lead">${esc(ex.lead)}</p>
        <section class="book-block">
          <h2>Nämä garaşmaly</h2>
          <ul class="book-points">${(ex.what || []).map(w => `<li>${esc(w)}</li>`).join('')}</ul>
        </section>
        <section class="book-block" id="exam-run" hidden>
          <h2>Synag soraglary</h2>
          <div class="quiz" id="quiz-card"></div>
        </section>
      </div>`;
  }
  showView('exam');
  if (start) startExam(id);
}

function startExam(id) {
  const ex = examById(id);
  if (!ex) return;
  if (apiState.mode === 'server') {
    /* Server mody: soraglar diňe synag sessiýasyndan (attempt) gelýär */
    if (!quizAttempt || !Array.isArray(quizAttempt.questions) || !quizAttempt.questions.length) {
      toast('Ilki bilen güvenlik kodyny giriziň');
      gateExam(id);
      return;
    }
    quizBank = quizAttempt.questions.map((q, k) => ({
      q: q.q, options: q.options || [], i: (q.i !== undefined ? q.i : k)
    }));
  } else {
    quizBank = examBank(ex).slice();
    quizAttempt = null;
  }
  quizExamId = id;
  quizIndex = 0;
  quizScore = 0;
  const run = $('#exam-run');
  if (run) run.hidden = false;
  const startCard = $('#exam-start-card');
  if (startCard) startCard.hidden = true;
  renderQuiz();
  if (run && typeof run.scrollIntoView === 'function') {
    run.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
}

/* ------------------------------------------------------------
   Wideo sapaklar — hakyky oynatıjy + sapak sanawy
   ------------------------------------------------------------ */
let LESSONS = [
  { id: 'l1', title: 'A / The', sub: 'in English', webm: 'video/flower.webm', mp4: 'video/flower.mp4' },
  { id: 'l2', title: 'Prepositions', sub: 'in / on / at', mp4: 'video/friday.mp4' }
];
const lessonVideo = $('#lesson-video');
const lessonList = $('#lesson-list');
const lessonCards = $('#lesson-cards');
const playerWrap = $('#player-wrap');
const playerBack = $('#player-back');
let playerOpen = false;
const lessonTitle = $('#lesson-title');
const lessonSub = $('#lesson-sub');
const lessonState = $('#lesson-state');
const videoProgress = $('#video-progress');
let currentLessonId = LESSONS[0].id;
let videoSaveTick = 0;

const lessonById = id => LESSONS.find(l => l.id === id) || LESSONS[0];

const fmtTime = sec => {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  return Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
};

function lessonData(id) {
  const d = isLoggedIn() ? getData() : defaultData();
  return (d.video && d.video[id]) || { pos: 0, done: false };
}

function posterFor(lesson) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">' +
    '<rect width="640" height="360" fill="#ebebeb"/>' +
    '<rect x="24" y="24" width="592" height="312" rx="14" fill="none" stroke="#111111" stroke-width="3"/>' +
    '<path d="M24 62h592" fill="none" stroke="#c9c9c9" stroke-width="2" stroke-dasharray="6 10"/>' +
    '<path d="M56 84h52M56 100h30" fill="none" stroke="#c9c9c9" stroke-width="2"/>' +
    '<text x="56" y="196" font-family="system-ui,sans-serif" font-size="82" font-weight="700" fill="#111111">' + esc(lesson.title) + '</text>' +
    '<path d="M56 218h96" fill="none" stroke="#0a3bd1" stroke-width="4"/>' +
    '<text x="56" y="264" font-family="system-ui,sans-serif" font-size="32" fill="#4c4c4c">' + esc(lesson.sub) + '</text>' +
    '<path d="M56 314h180M384 314h96" fill="none" stroke="#c9c9c9" stroke-width="2"/>' +
    '<circle cx="556" cy="288" r="26" fill="none" stroke="#0a3bd1" stroke-width="4"/>' +
    '<path d="M546 276l18 12-18 12z" fill="#0a3bd1"/></svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function renderLessons() {
  const d = isLoggedIn() ? getData() : defaultData();
  const stOf = l => ((d.video || {})[l.id] || {});

  /* Kitaphana ýaly kart sanawy */
  if (lessonCards) {
    lessonCards.innerHTML = LESSONS.map((l, i) => {
      const st = stOf(l);
      return `
        <article class="lesson-card" style="animation-delay:${i * 45}ms">
          <div class="lesson-cover">
            <img src="${posterFor(l)}" alt="" width="640" height="360" loading="lazy">
            ${st.done ? '<span class="done-badge">Gutardy</span>' : ''}
          </div>
          <h3>${esc(l.title)}</h3>
          <p class="author">${esc(l.sub)} · wideo sapak</p>
          <div class="book-actions">
            <button class="btn primary sm" type="button" data-lesson="${l.id}">Oýnat</button>
          </div>
        </article>`;
    }).join('');
  }

  /* Pleýeriň gapdalyndaky sanaw */
  if (lessonList) {
    lessonList.innerHTML = LESSONS.map(l => {
      const st = stOf(l);
      const active = l.id === currentLessonId;
      return `
        <button class="lesson ${active ? 'active' : ''}" type="button" data-lesson="${l.id}" aria-pressed="${active}">
          <span class="lesson-thumb" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5 18 12 8 18.5z"/></svg></span>
          <span><b>${esc(l.title)}</b><small>${esc(l.sub)}</small></span>
          ${st.done ? '<span class="done-badge">Gutardy</span>' : ''}
        </button>`;
    }).join('');
  }

  if (videoProgress) {
    const doneCount = LESSONS.filter(l => stOf(l).done).length;
    videoProgress.textContent = isLoggedIn()
      ? doneCount + ' / ' + LESSONS.length + ' sapak gutardy · birine basyp wideo açyň'
      : 'Ösüşi saklamak üçin giriş ediň.';
  }
}

function updateLessonState() {
  if (!lessonState) return;
  const st = lessonData(currentLessonId);
  const cur = lessonVideo && Number.isFinite(lessonVideo.currentTime) ? lessonVideo.currentTime : (st.pos || 0);
  const dur = lessonVideo && Number.isFinite(lessonVideo.duration) ? lessonVideo.duration : 0;
  const label = st.done ? 'Gutardy' : (cur > 1 ? 'Kaldygyn ýerden' : 'Başlamadyk');
  lessonState.textContent = label + ' · ' + fmtTime(cur) + (dur ? ' / ' + fmtTime(dur) : '');
}

function saveVideoProgress() {
  if (!isLoggedIn() || !lessonVideo) return;
  const pos = Number(lessonVideo.currentTime) || 0;
  mutate(d => {
    d.video = d.video || {};
    d.video[currentLessonId] = Object.assign({ done: false }, d.video[currentLessonId], { pos });
    d.videoCurrent = currentLessonId;
  }, false);
}

function finishLesson() {
  let first = false;
  const local = apiState.mode !== 'server';
  mutate(d => {
    d.video = d.video || {};
    const prev = d.video[currentLessonId] || { done: false };
    d.video[currentLessonId] = { pos: lessonVideo ? (lessonVideo.duration || 0) : 0, done: true };
    if (!prev.done && local) { d.xp += XP.video; first = true; }
  }, false);
  renderHome(); renderMyCourses(); renderCourses();
  renderLessons(); updateLessonState();
  if (local) { toast(first ? 'Sapak gutardy · +' + XP.video + ' XP' : 'Sapak gutardy'); return; }
  const sid = xpSessions.lessonId === currentLessonId ? xpSessions.lesson : '';
  const watched = Math.round(lessonVideo ? (lessonVideo.currentTime || 0) : 0);
  xpComplete({ kind: 'video', id: currentLessonId, sid, watched }).then(res => {
    if (res && res.awarded) toast('Sapak gutardy · +' + res.awarded + ' XP');
    else if (res && res.error) toast('Sapak gutardy · ' + res.error);
    else toast('Sapak gutardy');
  });
}

function loadLesson(id, autoplay) {
  const lesson = lessonById(id);
  currentLessonId = lesson.id;
  if (apiState.mode === 'server') {
    xpStart('lesson', lesson.id).then(sid => { xpSessions.lesson = sid; xpSessions.lessonId = lesson.id; });
  }
  if (lessonTitle) lessonTitle.textContent = lesson.title;
  if (lessonSub) lessonSub.textContent = lesson.sub;

  if (lessonVideo) {
    lessonVideo.setAttribute('poster', posterFor(lesson));
    while (lessonVideo.firstChild) lessonVideo.removeChild(lessonVideo.firstChild);
    const sources = lesson.webm
      ? [[lesson.webm, 'video/webm'], [lesson.mp4, 'video/mp4']]
      : [[lesson.mp4, 'video/mp4']];
    sources.forEach(pair => {
      const el = document.createElement('source');
      el.setAttribute('src', pair[0]);
      el.setAttribute('type', pair[1]);
      lessonVideo.appendChild(el);
    });
    if (typeof lessonVideo.load === 'function') lessonVideo.load();

    const st = lessonData(lesson.id);
    if (st.pos && typeof lessonVideo.addEventListener === 'function') {
      lessonVideo.addEventListener('loadedmetadata', function seek() {
        try { lessonVideo.currentTime = Math.min(st.pos, lessonVideo.duration || st.pos); } catch (e) { /* yok */ }
      }, { once: true });
    }
    if (autoplay && typeof lessonVideo.play === 'function') {
      const p = lessonVideo.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  updateLessonState();
  renderLessons();
}

/* Kartdan wideo açmak: sahypa boýunça ýekeje pleýer */
function openLesson(id, autoplay) {
  playerOpen = true;
  if (playerWrap) playerWrap.hidden = false;
  if (lessonCards) lessonCards.hidden = true;
  loadLesson(id, autoplay !== false);
}

function closeLesson() {
  if (!playerOpen) return;
  if (lessonVideo && typeof lessonVideo.pause === 'function') {
    try { lessonVideo.pause(); } catch (e) { /* yok */ }
  }
  saveVideoProgress();
  playerOpen = false;
  if (playerWrap) playerWrap.hidden = true;
  if (lessonCards) lessonCards.hidden = false;
  renderLessons();
}

/* Başda wideo açylmaýar: diňe kart sanawy görkezilýär */
function initVideo() {
  playerOpen = false;
  if (playerWrap) playerWrap.hidden = true;
  if (lessonCards) lessonCards.hidden = false;
  renderLessons();
}

if (lessonCards) {
  lessonCards.addEventListener('click', e => {
    const btn = e.target.closest('[data-lesson]');
    if (!btn) return;
    openLesson(btn.dataset.lesson, true);
  });
}

if (playerBack) playerBack.addEventListener('click', closeLesson);

if (lessonList) {
  lessonList.addEventListener('click', e => {
    const btn = e.target.closest('[data-lesson]');
    if (!btn) return;
    const id = btn.dataset.lesson;
    if (id === currentLessonId) {
      if (lessonVideo && typeof lessonVideo.play === 'function') {
        const p = lessonVideo.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      return;
    }
    saveVideoProgress();
    loadLesson(id, true);
    toast('«' + lessonById(id).title + '» sapagy saýlandy');
  });
}

if (lessonVideo) {
  lessonVideo.addEventListener('timeupdate', () => {
    videoSaveTick++;
    if (videoSaveTick % 25 === 0) saveVideoProgress();
    updateLessonState();
  });
  lessonVideo.addEventListener('pause', saveVideoProgress);
  lessonVideo.addEventListener('ended', finishLesson);
  lessonVideo.addEventListener('loadedmetadata', updateLessonState);
}

/* ------------------------------------------------------------
   AI Kömekçi — sohbet kişi başına saklanýar
   ------------------------------------------------------------ */
const aiMsgs = $('#ai-msgs');
const aiForm = $('#ai-form');
const aiText = $('#ai-text');
const BOT_AVA = '<span class="bot-ava" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="8" width="14" height="11" rx="3.5"/><path d="M12 4.5V8M9 13h.01M15 13h.01M9.5 16.2h5"/></svg></span>';
const AI_GREETING = { from: 'bot', text: 'Salam! Meniň adym Bilim AI. Kurslar, kitaplar, synaglar ýa-da karta barada sorap bilersiňiz.' };

let aiHistory = [];
let aiTyping = false;

function loadAi() {
  const d = isLoggedIn() ? getData() : null;
  aiHistory = d && Array.isArray(d.ai) && d.ai.length ? d.ai.slice() : [AI_GREETING];
  aiTyping = false;
  renderAi();
}

function saveAi() {
  if (!isLoggedIn()) return;
  mutate(d => { d.ai = aiHistory.slice(-60); }, false);
}

function renderAi() {
  if (!aiMsgs) return;
  const rows = aiHistory.map(m => (
    m.from === 'bot'
      ? '<div class="msg bot">' + BOT_AVA + '<div class="bubble">' + esc(m.text) + '</div></div>'
      : '<div class="msg user"><div class="bubble">' + esc(m.text) + '</div></div>'
  ));
  if (aiTyping) {
    rows.push('<div class="msg bot" data-typing="1">' + BOT_AVA +
      '<div class="bubble typing" aria-label="Ýazýar"><i></i><i></i><i></i></div></div>');
  }
  aiMsgs.innerHTML = rows.join('');
  aiMsgs.scrollTop = aiMsgs.scrollHeight;
}


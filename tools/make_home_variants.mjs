// ============================================================
// BILIM — home sahypasynyň 9 dizaýn varyanty (index1..index9.html)
// 10 dildiň 9-y şu skriptden öndürilýär; #10 (Sheet and biro) = index.html
// Çeşme diller: hallmark themes (kiln, newsprint, riso, terrazzo, blueprint, arcade),
// ui-ux-pro-max styles (Swiss, Neubrutalism, Claymorphism)
//   node tools/make_home_variants.mjs
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- ortak içerik (ähtimal dillerde bir meňzeş) ---------- */
const CONTENT = `
<header class="topbar">
  <a class="brand" href="index.html#home" aria-label="BILIM Education Center">
    <svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="3" width="26" height="26" rx="7"/><path d="M11.5 9.5v13M11.5 9.5h5.2a3.2 3.2 0 0 1 0 6.5h-5.2M11.5 16h5.8a3.2 3.2 0 0 1 0 6.5h-5.8"/></svg>
    <span class="brand-text"><b translate="no">BILIM</b><small translate="no">Education Center</small></span>
  </a>
  <nav class="topnav" aria-label="Bölümler">
    <a href="index.html#courses">Kurslar</a>
    <a href="index.html#library">Kitaphana</a>
    <a href="index.html#exams">Synaglar</a>
    <a href="index.html#attendance">Gatnaşyk</a>
    <a href="index.html#chats">Çat</a>
    <a href="index.html#ai">AI</a>
  </nav>
  <a class="account" href="index.html#login">Giriş</a>
</header>

<main class="wrap">
  <section class="hero">
    <div class="hero-copy">
      <span class="pill">Bilim dünýäsine hoş geldiňiz!</span>
      <h1>Öwren. Ös.<br>Üstünlik gazan.</h1>
      <p class="lede">Täze bilimleri öwreniň, başarnyklaryňyzy ösdüriň, geljegiňize maýa goýuň!</p>
      <p class="actions">
        <a class="btn btn-primary" href="index.html#courses">Kurslara ýazylmak</a>
        <a class="btn btn-quiet" href="index.html#library">Has köp öwren</a>
      </p>
    </div>
    <figure class="plate">
      <img src="img/notebook-desk-1200.webp" width="1200" height="800" loading="eager" decoding="async"
           alt="Ak stoluň üstünde spiral depder, gara galam, kagyz gysgyç we çyzgyç; arka tarapda noutbuk we ak käse.">
    </figure>
  </section>

  <section class="counts" aria-label="Portalda nämeler bar">
    <dl class="sheet">
      <div><dt>Kurs</dt><dd>23</dd></div>
      <div><dt>Kitap</dt><dd>16</dd></div>
      <div><dt>Ekran</dt><dd>21</dd></div>
    </dl>
  </section>

  <section class="growth" aria-label="Seniň ösüşiň">
    <div class="ring">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle class="ring-track" cx="32" cy="32" r="26"/>
        <circle class="ring-fill" cx="32" cy="32" r="26" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:.6"/>
      </svg>
      <span class="ring-num">40%</span>
    </div>
    <div class="growth-copy">
      <small>Seniň ösüşiň</small>
      <h2>Dowam et: English — Headway</h2>
      <p>2 / 5 modul · Başlangyç</p>
    </div>
    <dl class="stats">
      <div><dt>Tamamlanan sapak</dt><dd>2</dd></div>
      <div><dt>Toplanan XP</dt><dd>45</dd></div>
      <div><dt>Reýtingde</dt><dd>#11</dd></div>
    </dl>
  </section>

  <section class="courses" aria-labelledby="myc">
    <header class="sec-head">
      <h2 id="myc">Mening kurslarym</h2>
      <p>Ýazyldyň kurslar we modullaryňyzyň ösüşi.</p>
    </header>
    <article class="course">
      <div class="course-top"><h3>English — Headway (Beginner)</h3><span class="num">2 / 5 modul</span></div>
      <p class="meta">Mugallym: Aýna Myradowa · Synp B · 11:00 - 12:20</p>
      <div class="bar" role="img" aria-label="40 göterim gutardy"><span style="width:40%"></span></div>
      <p class="course-act"><a class="btn btn-small" href="index.html#courses">Modullary aç</a></p>
    </article>
    <article class="course">
      <div class="course-top"><h3>Дорого в Россию (Başlangyç A1)</h3><span class="num">0 / 5 modul</span></div>
      <p class="meta">Mugallym: Olga Kowalýowa · Synp A · 09:00 - 10:20</p>
      <div class="bar" role="img" aria-label="0 göterim gutardy"><span style="width:0%"></span></div>
      <p class="course-act"><a class="btn btn-small" href="index.html#courses">Modullary aç</a></p>
    </article>
  </section>

  <section class="path" aria-labelledby="path-h">
    <header class="sec-head">
      <h2 id="path-h">Öwreniş ýoly</h2>
      <p>Dört basgançak: başlangyçdan synaglara çenli.</p>
    </header>
    <ol class="levels">
      <li><b>Başlangyç</b><span>Beginner – Elementary · A1</span></li>
      <li><b>Orta</b><span>Pre-Intermediate – Intermediate · A2–B1</span></li>
      <li><b>Ýokary</b><span>Upper-Intermediate – Advanced · B2–C1</span></li>
      <li><b>Synag</b><span>Netijäni barlamak</span></li>
    </ol>
  </section>

  <section class="sections" aria-labelledby="sec-h">
    <header class="sec-head">
      <h2 id="sec-h">Bölümler</h2>
      <p>Ähli ekranlar bir ýerden.</p>
    </header>
    <ul class="tiles">
      <li><a href="index.html#library"><b>Kitaphana</b><span>16 kitap, 4 dereje</span></a></li>
      <li><a href="index.html#exams"><b>Synaglar</b><span>4 synag · güvenlik kody</span></a></li>
      <li><a href="index.html#videos"><b>Wideo sapaklar</b><span>Gysga sapaklar</span></a></li>
      <li><a href="index.html#ai"><b>AI kömekçi</b><span>Soraglara jogap</span></a></li>
      <li><a href="index.html#chats"><b>Çat otagları</b><span>4 otağa goşul</span></a></li>
      <li><a href="index.html#map"><b>Karta</b><span>3 gat, 4 otag</span></a></li>
      <li><a href="index.html#games"><b>Kiçi oýunlar</b><span>6 oýun</span></a></li>
      <li><a href="index.html#events"><b>Çäreler</b><span>2 waka</span></a></li>
      <li><a href="index.html#attendance"><b>Gatnaşyk</b><span>Ýoklama · gatnaşyk %</span></a></li>
    </ul>
  </section>

  <footer class="foot">
    <p>Suratlar: Oli Dale, Jan Kahánek, Breather (CC0 1.0) · Alejandro Escamilla (Unsplash License) — Wikimedia Commons</p>
  </footer>
</main>
`;

/* ---------- mobil navbar + dizaýn geçiş şeridi ---------- */
const MOBILE = (n) => `
<nav class="mobnav" aria-label="Esasy bölümler">
  <a class="on" href="index${n}.html" aria-current="page">Baş sahypa</a>
  <a href="index.html#chats">Çat</a>
  <a href="index.html#library">Kitaphana</a>
  <button type="button" id="menuBtn" aria-expanded="false" aria-controls="mobmenu">Menýu</button>
</nav>
<div class="mobmenu" id="mobmenu" hidden>
  <a href="index.html#courses">Kurslar</a>
  <a href="index.html#exams">Synaglar</a>
  <a href="index.html#attendance">Gatnaşyk</a>
  <a href="index.html#ai">AI kömekçi</a>
  <a href="index.html#events">Çäreler</a>
  <a href="index.html#videos">Wideo sapaklar</a>
  <a href="index.html#map">Okuw merkeziniň kartasy</a>
  <a href="index.html#games">Kiçi oýunlar</a>
  <a href="index.html#notifications">Bildirişler</a>
  <a href="index.html#login">Hasabym</a>
  <a href="dizayn.html">Ähli dizaýnlar</a>
</div>
<script>
  (function () {
    var b = document.getElementById('menuBtn');
    var m = document.getElementById('mobmenu');
    if (!b || !m) return;
    b.addEventListener('click', function () {
      var open = m.hidden;
      m.hidden = !open;
      b.setAttribute('aria-expanded', String(open));
    });
  })();
</script>
`;

const SWITCHER = (n) => `
<nav class="dznav" aria-label="Dizaýn saýlawy">
  <span>Dizaýn</span>
${[1,2,3,4,5,6,7,8,9].map(i => `  <a href="index${i}.html"${i === n ? ' class="on" aria-current="page"' : ''}>${i}</a>`).join('\n')}
  <a href="index.html#home">#10</a>
</nav>
`;

/* ---------- ortak taban CSS (tokenlar her dilde üýtgeýär) ---------- */
const BASE_CSS = `
*, *::before, *::after { box-sizing: border-box; }
html, body { overflow-x: clip; }
body { margin: 0; background: var(--paper); color: var(--ink); font-family: var(--body); font-size: 16px; line-height: 1.55; -webkit-font-smoothing: antialiased; }
img { display: block; max-width: 100%; height: auto; }
a { color: inherit; }
button { font: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; border-radius: 2px; }
h1, h2, h3 { font-family: var(--display); line-height: 1.06; margin: 0; font-weight: 700; }
p { margin: 0; }
dl, dd, dt, ul, ol, figure { margin: 0; padding: 0; }
ul, ol { list-style: none; }

.wrap { max-width: 1120px; margin: 0 auto; padding: 22px 20px 96px; display: grid; gap: 46px; }

/* üst bar */
.topbar { display: flex; align-items: center; gap: 16px; padding: 14px 20px; border-bottom: 1px solid var(--rule); background: var(--paper); }
.brand { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; }
.mark { width: 30px; height: 30px; fill: none; stroke: var(--ink); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.mark rect { fill: var(--paper-2); }
.mark path { stroke: var(--accent); }
.brand-text { display: grid; line-height: 1.1; }
.brand-text b { font-family: var(--display); font-size: 17px; letter-spacing: -.01em; }
.brand-text small { font-size: 11px; color: var(--muted); }
.topnav { display: flex; gap: 18px; margin-left: auto; flex-wrap: wrap; }
.topnav a { text-decoration: none; font-size: 14px; color: var(--ink-2); padding: 4px 0; border-bottom: 1px solid transparent; }
.topnav a:hover { border-color: var(--accent); color: var(--ink); }
.account { text-decoration: none; font-size: 13px; padding: 7px 12px; border: 1px solid var(--rule-2); border-radius: var(--radius); }

/* hero */
.hero { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr); gap: 30px; align-items: end; }
.hero-copy { display: grid; gap: 14px; }
.pill { justify-self: start; display: inline-flex; padding: 5px 12px; border: 1px solid var(--rule-2); border-radius: 999px; font-size: 13px; color: var(--muted); }
h1 { font-size: clamp(34px, 6vw, 62px); letter-spacing: -.03em; }
.lede { color: var(--ink-2); font-size: 17px; max-width: 44ch; }
.actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 4px; }
.btn { display: inline-flex; align-items: center; justify-content: center; text-decoration: none; font-size: 15px; font-weight: 600; padding: 11px 18px; border: 1px solid var(--rule-2); border-radius: var(--radius); background: var(--plate); color: var(--ink); transition: border-color .16s ease, background .16s ease, transform .14s ease, box-shadow .16s ease; }
.btn:hover { border-color: var(--ink); }
.btn-primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.btn-primary:hover { filter: brightness(1.05); }
.btn-small { padding: 8px 14px; font-size: 13.5px; }
.plate { border: 1px solid var(--rule); background: var(--paper-2); border-radius: var(--radius); overflow: hidden; }
.plate img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; filter: saturate(.8) contrast(1.02); }

/* künye */
.sheet { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid var(--rule); border-radius: var(--radius); background: var(--plate); }
.sheet div { padding: 14px 16px; display: grid; gap: 2px; }
.sheet div + div { border-left: 1px solid var(--rule); }
.sheet dt { font-size: 12px; color: var(--muted); }
.sheet dd { font-family: var(--display); font-size: 26px; font-variant-numeric: tabular-nums; }

/* ösüş */
.growth { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 16px 18px; align-items: center; padding: 18px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--plate); }
.ring { position: relative; width: 66px; height: 66px; }
.ring svg { width: 66px; height: 66px; transform: rotate(-90deg); }
.ring-track { fill: none; stroke: var(--rule); stroke-width: 6; }
.ring-fill { fill: none; stroke: var(--accent); stroke-width: 6; stroke-linecap: round; }
.ring-num { position: absolute; inset: 0; display: grid; place-items: center; font-family: var(--display); font-size: 14px; font-variant-numeric: tabular-nums; }
.growth-copy { display: grid; gap: 2px; }
.growth-copy small { font-size: 12px; color: var(--muted); }
.growth-copy h2 { font-size: 19px; }
.growth-copy p { font-size: 13px; color: var(--muted); }
.stats { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; border-top: 1px solid var(--rule); padding-top: 14px; }
.stats div { display: grid; gap: 2px; }
.stats dt { font-size: 12px; color: var(--muted); }
.stats dd { font-family: var(--display); font-size: 22px; font-variant-numeric: tabular-nums; }

/* bölüm başlygy */
.sec-head { display: grid; gap: 4px; margin-bottom: 14px; }
.sec-head h2 { font-size: clamp(20px, 2.6vw, 26px); }
.sec-head p { color: var(--muted); font-size: 14px; }

/* kurslar */
.courses { display: grid; gap: 12px; }
.courses .sec-head { margin-bottom: 4px; }
.course { display: grid; gap: 8px; padding: 16px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--plate); }
.course-top { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.course-top h3 { font-size: 16px; }
.course .num { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.course .meta { font-size: 12.5px; color: var(--muted); }
.bar { height: 6px; border-radius: 3px; background: var(--rule); overflow: hidden; }
.bar span { display: block; height: 100%; background: var(--accent); }
.course-act { margin-top: 2px; }

/* ýol */
.levels { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.levels li { display: grid; gap: 2px; padding: 14px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--plate); }
.levels b { font-family: var(--display); font-size: 15px; }
.levels span { font-size: 12.5px; color: var(--muted); }

/* bölüm karolary */
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(212px, 1fr)); gap: 10px; }
.tiles a { display: grid; gap: 3px; padding: 14px; text-decoration: none; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--plate); transition: border-color .16s ease, transform .16s ease, box-shadow .16s ease; }
.tiles b { font-family: var(--display); font-size: 15px; }
.tiles span { font-size: 12.5px; color: var(--muted); }
.tiles a:hover { border-color: var(--ink); }

.foot { border-top: 1px solid var(--rule); padding-top: 14px; }
.foot p { font-size: 12px; color: var(--muted); }

/* dizaýn geçiş şeridi */
.dznav { position: fixed; right: 12px; bottom: 86px; z-index: 30; display: flex; align-items: center; gap: 4px; padding: 5px 7px; background: var(--plate); border: 1px solid var(--rule-2); border-radius: 999px; font-size: 12px; box-shadow: var(--shadow); }
.dznav span { color: var(--muted); padding-right: 2px; }
.dznav a { display: inline-grid; place-items: center; min-width: 22px; height: 22px; padding: 0 4px; text-decoration: none; border-radius: 999px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.dznav a.on { background: var(--accent); color: var(--accent-ink); }

.mobnav, .mobmenu { display: none; }

@media (max-width: 900px) {
  .wrap { padding: 16px 16px 98px; gap: 34px; }
  .topbar { padding: 12px 16px; }
  .topnav, .account { display: none; }
  .hero { grid-template-columns: 1fr; gap: 18px; }
  .plate { order: -1; }
  h1 { font-size: clamp(32px, 10vw, 44px); }
  .lede { font-size: 16px; }
  .levels { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tiles { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .dznav { bottom: 78px; right: 8px; font-size: 11px; padding: 4px 6px; }
  .dznav span { display: none; }
  .dznav a { min-width: 24px; height: 24px; }

  .mobnav { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; padding: 6px 4px calc(6px + env(safe-area-inset-bottom)); background: var(--plate); border-top: 1px solid var(--rule); }
  .mobnav a, .mobnav button { display: grid; place-items: center; gap: 2px; min-height: 46px; font: inherit; font-size: 12px; font-weight: 600; text-decoration: none; color: var(--muted); background: none; border: 0; border-radius: var(--radius); cursor: pointer; }
  .mobnav .on { color: var(--ink); background: var(--paper-2); }
  .mobmenu:not([hidden]) { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; position: fixed; left: 10px; right: 10px; bottom: calc(64px + env(safe-area-inset-bottom)); z-index: 45; padding: 12px; background: var(--plate); border: 1px solid var(--rule-2); border-radius: calc(var(--radius) * 1.4); box-shadow: var(--shadow); }
  .mobmenu a { text-decoration: none; font-size: 14px; padding: 10px 12px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--paper); }
}

@media (max-width: 560px) {
  .sheet dd { font-size: 22px; }
  .stats { gap: 8px; }
  .stats dd { font-size: 19px; }
  .levels { grid-template-columns: 1fr; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}
`;
import { DESIGNS } from './variants_designs.mjs';

/* ---------- bir varyantyň doly HTML-i ---------- */
function buildHtml(d) {
  return `<!DOCTYPE html>
<html lang="tk" data-design="${d.n}" data-name="${d.name}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="${d.theme}">
<title>BILIM — Baş sahypa · Dizaýn ${d.n} (${d.name})</title>
<meta name="description" content="BILIM Education Center — home sahypasynyň ${d.n}-nji dizaýn tejribesi: ${d.desc}. Çeşme: ${d.source}.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${d.fonts}" rel="stylesheet">
<style>
${BASE_CSS}${d.css}
</style>
</head>
<body data-design="${d.slug}">
${CONTENT}${MOBILE(d.n)}${SWITCHER(d.n)}
</body>
</html>
`;
}

/* ---------- deňeşdirme galereýasy (dizayn.html) ---------- */
function galleryHtml() {
  const items = [
    ...DESIGNS.map((d) => ({ href: d.file, n: d.n, name: d.name, source: d.source, desc: d.desc, theme: d.theme })),
    { href: 'index.html#home', n: 10, name: 'Sheet and biro', source: 'design-taste · palettes.json — häzirki esas dizaýn', desc: 'kagyz zemin, mürekkep çyzgy, ýekeje biro mawisi', theme: '#ffffff' },
  ];
  const cards = items.map((it) => `
    <article class="card">
      <header>
        <span class="n">${it.n}</span>
        <div><h2>${it.name}</h2><p>${it.desc}</p></div>
      </header>
      <p class="src">${it.source}</p>
      <iframe src="${it.href}" loading="lazy" title="Dizaýn ${it.n}: ${it.name}" height="520"></iframe>
      <p class="act"><a class="btn" href="${it.href}">Doly aç</a><span class="swatch" style="background:${it.theme}" aria-hidden="true"></span></p>
    </article>`).join('\n');
  return `<!DOCTYPE html>
<html lang="tk">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#ffffff">
<title>BILIM — 10 dizaýn (home sahypa)</title>
<style>
*, *::before, *::after { box-sizing: border-box; }
html, body { overflow-x: clip; }
body { margin: 0; background: #ffffff; color: #111; font-family: ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif; line-height: 1.5; }
a { color: inherit; }
:focus-visible { outline: 2px solid #0a3bd1; outline-offset: 2px; }
.wrap { max-width: 1120px; margin: 0 auto; padding: 22px 20px 60px; }
header.top { display: flex; align-items: baseline; gap: 14px; flex-wrap: wrap; border-bottom: 1px solid #e2e2e2; padding-bottom: 14px; margin-bottom: 22px; }
header.top h1 { font-size: 22px; margin: 0; letter-spacing: -.02em; }
header.top p { margin: 0; color: #4c4c4c; font-size: 14px; }
header.top a { margin-left: auto; font-size: 14px; font-weight: 600; color: #0a3bd1; }
.card { border: 1px solid #e2e2e2; border-radius: 10px; padding: 14px; margin-bottom: 18px; }
.card header { display: flex; gap: 12px; align-items: flex-start; }
.card .n { flex: none; width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid #111; border-radius: 6px; font-weight: 700; font-size: 13px; font-variant-numeric: tabular-nums; }
.card h2 { font-size: 16px; margin: 0 0 2px; }
.card p { margin: 0; font-size: 13.5px; color: #4c4c4c; }
.card .src { font-size: 12px; margin: 6px 0 10px; }
.card iframe { display: block; width: 100%; border: 1px solid #e2e2e2; border-radius: 8px; background: #fff; }
.card .act { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.btn { display: inline-flex; align-items: center; padding: 8px 14px; border-radius: 8px; border: 1px solid #c9c9c9; text-decoration: none; font-size: 13.5px; font-weight: 600; }
.btn:hover { border-color: #111; }
.swatch { width: 22px; height: 22px; border-radius: 6px; border: 1px solid #c9c9c9; }
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <h1>BILIM — 10 dizaýn</h1>
    <p>Home sahypasynyň 10 dilde tejribesi (#1–#9 täze, #10 häzirki esas)</p>
    <a href="index.html#home">Portala git →</a>
  </header>
${cards}
</div>
</body>
</html>
`;
}

/* ---------- ýaz ---------- */
console.log('BILIM — home dizaýn varyantlary:');
for (const d of DESIGNS) {
  const html = buildHtml(d);
  fs.writeFileSync(path.join(ROOT, d.file), html);
  console.log('  ' + d.file.padEnd(13) + d.name.padEnd(15) + String(html.length).padStart(6) + ' baýt · ' + d.source);
}
fs.writeFileSync(path.join(ROOT, 'dizayn.html'), galleryHtml());
console.log('  dizayn.html   — 10 dizaýnyň galereýasy');

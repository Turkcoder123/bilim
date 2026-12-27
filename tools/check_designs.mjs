// ============================================================
// BILIM — home dizaýn varyantlarynyň statik barlagy (index1..9 + dizayn.html)
//   node tools/check_designs.mjs
// Barlaýar: gurluş, tokenlar, kontrast, erişilebilirlik, mobil navbar, linkler, üýtgeşiklik.
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? ' — ' + extra : '')); }
};

/* ---------- reňk kömekçileri ---------- */
const hexToRgb = (h) => {
  let s = String(h || '').trim().replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
};
const lum = (rgb) => {
  const c = rgb.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return 0;
  const la = lum(ra);
  const lb = lum(rb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/* ---------- token çykaryş ---------- */
function tokensOf(css) {
  const block = (css.match(/:root\s*\{([^}]*)\}/) || [, ''])[1];
  const out = {};
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/* ---------- faýl barlagy ---------- */
const REQUIRED_TOKENS = ['--paper', '--paper-2', '--plate', '--ink', '--ink-2', '--muted', '--rule', '--rule-2',
  '--accent', '--accent-ink', '--focus', '--display', '--body', '--radius', '--shadow'];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F0FF}\u{2600}-\u{27BF}]/u;
const names = new Set();
const themes = new Set();
const fonts = new Set();

for (let n = 1; n <= 9; n++) {
  const file = `index${n}.html`;
  const abs = path.join(ROOT, file);
  console.log(`--- ${file} ---`);
  if (!fs.existsSync(abs)) { check(`${file} bar`, false); continue; }
  const html = fs.readFileSync(abs, 'utf8');
  const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [, ''])[1];
  const tk = tokensOf(css);

  check('DOCTYPE + lang="tk"', /^<!DOCTYPE html>/i.test(html.trim()) && html.includes('<html lang="tk"'));
  check('data-design / data-name', new RegExp(`data-design="${n}"`).test(html) && /data-name="[A-Za-z]+"/.test(html));
  check('title + description + theme-color', html.includes('<title>BILIM') && html.includes('name="description"') && /name="theme-color" content="#[0-9a-fA-F]{6}"/.test(html));
  check('Google Fonts link', html.includes('https://fonts.googleapis.com/css2?family='));
  check('ätiýaçlyk tokenlary doly', REQUIRED_TOKENS.every((t) => t in tk), REQUIRED_TOKENS.filter((t) => !(t in tk)).join(','));

  const cInk = contrast(tk['--ink'], tk['--paper']);
  const cInk2 = contrast(tk['--ink-2'], tk['--paper']);
  const cMuted = contrast(tk['--muted'], tk['--paper']);
  const cBtn = contrast(tk['--accent-ink'], tk['--accent']);
  const cPlate = contrast(tk['--ink'], tk['--plate']);
  check(`kontrast: ink/paper ${cInk.toFixed(2)} ≥ 7`, cInk >= 7);
  check(`kontrast: ink-2/paper ${cInk2.toFixed(2)} ≥ 4.5`, cInk2 >= 4.5);
  check(`kontrast: muted/paper ${cMuted.toFixed(2)} ≥ 4.5`, cMuted >= 4.5);
  check(`kontrast: düwme ýazgysy ${cBtn.toFixed(2)} ≥ 4.5`, cBtn >= 4.5);
  check(`kontrast: ink/plate ${cPlate.toFixed(2)} ≥ 7`, cPlate >= 7);

  check('focus-visible + reduced-motion + overflow-x: clip', css.includes(':focus-visible') && css.includes('prefers-reduced-motion') && css.includes('overflow-x: clip'));
  check('transition: all ýok', !/transition:\s*all/.test(css));
  check('emoji ýok', !EMOJI.test(html));

  const mob = (html.match(/<nav class="mobnav"[\s\S]*?<\/nav>/) || [''])[0];
  check('mobil navbar: 4 element (Baş sahypa · Çat · Kitaphana · Menýu)',
    mob.includes('Baş sahypa') && mob.includes('Çat') && mob.includes('Kitaphana') && mob.includes('Menýu') &&
    (mob.match(/<a |<button /g) || []).length === 4, String((mob.match(/<a |<button /g) || []).length));
  // Skript daşky faýla geçirildi (CSP: inline <script> ýok) — panel + faýl salgysy barlanýar
  check('mobil «Menýu» paneli + skript',
    html.includes('id="mobmenu"') && /<script src="mobmenu\.js"><\/script>/.test(html)
    && !/<script>(?!\s*src)/.test(html));

  const dzn = (html.match(/<nav class="dznav"[\s\S]*?<\/nav>/) || [''])[0];
  const dzLinks = (dzn.match(/href="index\d\.html"/g) || []).length;
  check('dizaýn geçiş şeridi: 9 + #10', dzLinks === 9 && dzn.includes('index.html#home') && dzn.includes('aria-current="page"'), String(dzLinks));
  check('portala gidýän linkler (index.html#…) ≥ 12', (html.match(/href="index\.html#/g) || []).length >= 12, String((html.match(/href="index\.html#/g) || []).length));

  check('home mazmuny: h1 + iki hereket', /<h1>Öwren\. Ös\.<br>Üstünlik gazan\.<\/h1>/.test(html) && html.includes('Kurslara ýazylmak') && html.includes('Has köp öwren'));
  check('künye: 23 · 16 · 21', html.includes('<dd>23</dd>') && html.includes('<dd>16</dd>') && html.includes('<dd>21</dd>'));
  check('bölümler: kurslar, ýol, karolar', html.includes('Mening kurslarym') && html.includes('Öwreniş ýoly') && html.includes('Bölümler') && (html.match(/<li><a href="index\.html#/g) || []).length === 9);
  check('foto plakasy + CC0 kredisi', html.includes('img/notebook-desk-1200.webp') && html.includes('CC0 1.0'));
  check('öz faýlyna link (aktif sekme)', html.includes(`href="index${n}.html"`));

  let balanced = true;
  const badTags = [];
  for (const tag of ['div', 'section', 'ul', 'li', 'article', 'nav', 'figure']) {
    const open = (html.match(new RegExp(`<${tag}[ >]`, 'g')) || []).length;
    const close = (html.match(new RegExp(`</${tag}>`, 'g')) || []).length;
    if (open !== close) { balanced = false; badTags.push(`${tag}:${open}/${close}`); }
  }
  check('tag balansy (div/section/ul/li/article/nav/figure)', balanced, badTags.join(' '));

  names.add((html.match(/data-name="([^"]+)"/) || [, ''])[1]);
  themes.add((html.match(/name="theme-color" content="([^"]+)"/) || [, ''])[1]);
  fonts.add((html.match(/family=([^"&]+)/) || [, ''])[1]);
}

console.log('--- üýtgeşiklik ---');
check('9 sany dürli dil ady', names.size === 9, [...names].join(','));
check('9 sany dürli tema reňki', themes.size === 9, [...themes].join(','));
check('9 sany dürli baş font', fonts.size === 9, [...fonts].join(','));

console.log('--- dizayn.html ---');
const gal = path.join(ROOT, 'dizayn.html');
if (fs.existsSync(gal)) {
  const g = fs.readFileSync(gal, 'utf8');
  check('galereýa: 10 iframe', (g.match(/<iframe /g) || []).length === 10, String((g.match(/<iframe /g) || []).length));
  check('galereýa: 1..9 + esas dizaýn linkleri', [1, 2, 3, 4, 5, 6, 7, 8, 9].every((i) => g.includes(`href="index${i}.html"`)) && g.includes('index.html#home'));
  check('galereýa: portal linki', g.includes('Portala git'));
} else {
  check('dizayn.html bar', false);
}

console.log(`\n==== DIZAÝN BARLAGY: ${pass} PASS / ${fail} FAIL ====`);
process.exit(fail ? 1 : 0);

// ============================================================
// BILIM — home sahypasynyň 9 dizaýn dili (tokenlar + karakter CSS)
// Çeşme: hallmark references/themes/{kiln,newsprint,riso,terrazzo,blueprint,arcade}.md,
//        ui-ux-pro-max data/styles.csv → Swiss · Neubrutalism · Claymorphism
// Tokenlar öňki lab varyantlaryndan (oturum 1798095016022_64mnl) kabul edildi.
// ============================================================
const G = 'https://fonts.googleapis.com/css2?family=';

export const DESIGNS = [
  {
    n: 1, file: 'index1.html', name: 'Kiln', slug: 'kiln',
    source: 'hallmark · themes/kiln.md',
    desc: 'koyu ocak: ýokary kontrast serif, kor/amber ýekeje ýyly nokat',
    theme: '#0b0605',
    fonts: G + 'Bodoni+Moda:opsz,wght@6..96,400..900&family=Hanken+Grotesk:wght@400;500;600;700&display=swap',
    css: `
:root {
  --paper: #0b0605; --paper-2: #170e0b; --plate: #120a08;
  --ink: #f2eadd; --ink-2: #d5c8b9; --muted: #b3a192;
  --rule: rgba(242, 234, 221, .16); --rule-2: rgba(242, 234, 221, .36);
  --accent: #fe6a00; --accent-ink: #100704; --focus: #ff8a00;
  --display: "Bodoni Moda", Georgia, serif; --body: "Hanken Grotesk", system-ui, sans-serif;
  --radius: 2px; --shadow: none;
}
h1 { font-weight: 700; letter-spacing: -.022em; }
h1::after { content: ""; display: block; width: 68px; height: 2px; background: var(--accent); margin-top: 18px; }
.lede { font-size: 17.5px; }
.pill { border-radius: 0; border-color: var(--rule-2); font-size: 12px; }
.account { border-radius: 0; border-color: var(--accent); color: var(--accent); }
.btn { border-radius: 0; }
.btn-quiet { background: none; border: 0; border-bottom: 1px solid var(--rule-2); border-radius: 0; padding: 0 0 4px; }
.btn-quiet:hover { border-color: var(--accent); color: var(--accent); }
.plate { border-radius: 0; border-color: var(--rule); box-shadow: inset 0 0 0 1px rgba(254, 106, 0, .07), 0 0 70px rgba(254, 106, 0, .07); }
.sheet, .growth, .course, .levels li, .tiles a { border-radius: 0; border-color: var(--rule); }
.sheet dd, .stats dd { color: var(--ink); }
.ring-num { color: var(--accent); }
.bar { border-radius: 0; background: rgba(242, 234, 221, .12); }
.tiles a:hover { border-color: var(--accent); }
`,
  },
  {
    n: 2, file: 'index2.html', name: 'Newsprint', slug: 'newsprint',
    source: 'hallmark · themes/newsprint.md',
    desc: 'gazete: kagyz + mürekkep, inçe çyzyk ritmi, iki gezekli çyzgylar',
    theme: '#eeebe3',
    fonts: G + 'Zilla+Slab:wght@400;500;600;700&family=Spectral:wght@400;600&family=Libre+Franklin:wght@500;600&display=swap',
    css: `
:root {
  --paper: #eeebe3; --paper-2: #e4dfd5; --plate: #f4f1ea;
  --ink: #130e0a; --ink-2: #2b2521; --muted: #5e5650;
  --rule: #9e978e; --rule-2: #4a443e;
  --accent: #8c2f1f; --accent-ink: #f6f2ea; --focus: #a8260f;
  --display: "Zilla Slab", Georgia, serif; --body: "Spectral", Georgia, serif;
  --radius: 0px; --shadow: none;
}
.topbar { border-bottom: 3px double var(--rule-2); }
.brand-text b { font-size: 21px; }
.topnav { font-family: "Libre Franklin", system-ui, sans-serif; font-size: 12.5px; gap: 14px; }
.topnav a { border-bottom: 0; }
.topnav a:hover { text-decoration: underline; color: var(--accent); }
h1 { font-size: clamp(32px, 5.6vw, 58px); text-wrap: balance; }
.lede { font-size: 17.5px; line-height: 1.5; }
.pill { border: 0; border-bottom: 1px solid var(--accent); border-radius: 0; padding: 0 0 3px; color: var(--accent); font-family: "Libre Franklin", system-ui, sans-serif; font-size: 11.5px; }
.btn { border-radius: 0; border: 1px solid var(--ink); background: transparent; }
.btn-primary { background: var(--ink); color: var(--paper); border-color: var(--ink); }
.btn:hover { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.plate { border-radius: 0; border-color: var(--rule-2); }
.plate img { filter: grayscale(1) contrast(1.08); }
.sheet { border-radius: 0; border: 0; border-top: 1px solid var(--rule-2); border-bottom: 1px solid var(--rule-2); }
.sheet div + div { border-left: 1px solid var(--rule); }
.sheet dt { font-family: "Libre Franklin", system-ui, sans-serif; font-size: 11px; }
.sheet dd { font-size: 28px; }
.growth { border-radius: 0; border: 0; border-top: 1px solid var(--rule-2); border-bottom: 1px solid var(--rule-2); background: transparent; }
.course { border-radius: 0; border: 0; border-top: 1px solid var(--rule-2); background: transparent; padding: 14px 0; }
.bar { border-radius: 0; height: 8px; background: repeating-linear-gradient(90deg, var(--rule-2) 0 1px, transparent 1px 6px); }
.levels li { border-radius: 0; border: 0; border-top: 2px solid var(--accent); background: transparent; padding: 12px 0; }
.tiles { display: block; column-count: 2; column-gap: 26px; }
.tiles li { break-inside: avoid; border-bottom: 1px solid var(--rule); }
.tiles a { border: 0; border-radius: 0; background: none; padding: 10px 0; }
.tiles a:hover { color: var(--accent); }
@media (max-width: 900px) { .tiles { column-count: 1; } }
`,
  },
  {
    n: 3, file: 'index3.html', name: 'Riso', slug: 'riso',
    source: 'hallmark · themes/riso.md',
    desc: '2 reňk bindirme: biro gök + pink, ýeňil süýşme (misregistration)',
    theme: '#f8f5ed',
    fonts: G + 'Bricolage+Grotesque:wght@400;600;800&family=Literata:wght@400;600&display=swap',
    css: `
:root {
  --paper: #f8f5ed; --paper-2: #fee1ea; --plate: #fbf8f1;
  --ink: #1a3c9f; --ink-2: #2b4ea7; --muted: #4360a4;
  --rule: #bfceec; --rule-2: #8fa6dd;
  --accent: #fe419d; --accent-ink: #061b64; --focus: #1a41be;
  --display: "Bricolage Grotesque", system-ui, sans-serif; --body: "Literata", Georgia, serif;
  --radius: 2px; --shadow: 3px 3px 0 var(--accent);
}
h1 { font-weight: 800; letter-spacing: -.03em; text-shadow: 3px 3px 0 rgba(254, 65, 157, .5); }
.brand-text b { font-family: var(--display); font-weight: 800; }
.pill { border: 1px solid var(--ink); border-radius: 0; background: var(--paper-2); color: var(--ink); font-size: 12.5px; }
.btn { border-radius: 0; border: 2px solid var(--ink); box-shadow: 3px 3px 0 var(--accent); }
.btn:hover { transform: translate(-1px, -1px); box-shadow: 4px 4px 0 var(--accent); }
.btn-primary { background: var(--accent); color: var(--accent-ink); border-color: var(--ink); }
.plate { border: 2px solid var(--ink); border-radius: 0; box-shadow: 4px 4px 0 var(--accent); }
.plate img { filter: saturate(1.1) contrast(1.04); }
.sheet, .growth, .course, .levels li, .tiles a { border: 2px solid var(--ink); border-radius: 0; background: var(--plate); box-shadow: 3px 3px 0 rgba(254, 65, 157, .35); }
.sheet div + div { border-left: 2px solid var(--ink); }
.sheet dd, .stats dd, .ring-num { color: var(--ink); }
.bar { height: 8px; border: 1px solid var(--ink); border-radius: 0; background: var(--paper-2); }
.bar span { background: var(--accent); }
.tiles a:hover { box-shadow: 4px 4px 0 var(--accent); }
.foot { border-color: var(--rule-2); }
`,
  },
  {
    n: 4, file: 'index4.html', name: 'Terrazzo', slug: 'terrazzo',
    source: 'hallmark · themes/terrazzo.md',
    desc: 'açyk zemin, material duýgusy: yumşak karty, monohli bellikler, terrakota',
    theme: '#f5f1eb',
    fonts: G + 'Syne:wght@600;700;800&family=Onest:wght@400;500;600&family=JetBrains+Mono:wght@500&display=swap',
    css: `
:root {
  --paper: #f5f1eb; --paper-2: #e9e4dc; --plate: #fefdfb;
  --ink: #0f0d0b; --ink-2: #292624; --muted: #5c5753;
  --rule: #c5c0b8; --rule-2: #8d8780;
  --accent: #b14420; --accent-ink: #fdf6f2; --focus: #b14420;
  --display: "Syne", system-ui, sans-serif; --body: "Onest", system-ui, sans-serif;
  --radius: 14px; --shadow: 0 1px 0 rgba(15, 13, 11, .04), 0 10px 26px rgba(15, 13, 11, .06);
}
.topbar { background: var(--paper-2); background-image: radial-gradient(#c0afa4 1.3px, transparent 1.3px); background-size: 15px 15px; }
.brand-text b { font-weight: 800; }
h1 { font-weight: 800; letter-spacing: -.028em; }
.pill { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 10.5px; background: var(--plate); box-shadow: var(--shadow); }
.btn { border-radius: 999px; box-shadow: var(--shadow); }
.btn-primary { background: var(--accent); border-color: var(--accent); }
.plate { border-radius: 18px; box-shadow: var(--shadow); }
.sheet, .growth, .course, .levels li, .tiles a { border-radius: 18px; box-shadow: var(--shadow); }
.sheet dt, .levels span, .course .meta, .tiles span, .stats dt, .growth-copy small { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 10.5px; }
.sheet dd, .stats dd, .ring-num, .course .num { font-family: var(--display); font-weight: 700; }
.tiles a:hover { transform: translateY(-2px); }
`,
  },
  {
    n: 5, file: 'index5.html', name: 'Blueprint', slug: 'blueprint',
    source: 'hallmark · themes/blueprint.md',
    desc: 'tehniki çyzgy: gök tor, kesik ölçeg çyzgylary, monohli ýazgylar',
    theme: '#0d3970',
    fonts: G + 'Chakra+Petch:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap',
    css: `
:root {
  --paper: #0d3970; --paper-2: #062f61; --plate: #0b3468;
  --ink: #eef6fd; --ink-2: #d0e1ee; --muted: #9dc0de;
  --rule: rgba(238, 246, 253, .28); --rule-2: rgba(238, 246, 253, .62);
  --accent: #eef6fd; --accent-ink: #062f61; --focus: #eef6fd;
  --display: "Chakra Petch", system-ui, sans-serif; --body: "IBM Plex Sans", system-ui, sans-serif;
  --radius: 0px; --shadow: none;
}
body { background-image: linear-gradient(rgba(238, 246, 253, .07) 1px, transparent 1px), linear-gradient(90deg, rgba(238, 246, 253, .07) 1px, transparent 1px); background-size: 28px 28px; }
.topbar { border-bottom: 1px dashed var(--rule-2); background: transparent; }
.brand-text b { font-family: "IBM Plex Mono", ui-monospace, monospace; letter-spacing: .06em; }
h1 { font-weight: 700; letter-spacing: -.012em; }
.pill { border-style: dashed; border-radius: 0; color: var(--ink-2); font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 11.5px; }
.btn { border-radius: 0; border: 1px solid var(--rule-2); background: transparent; font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 13px; }
.btn-primary { background: var(--ink); color: var(--accent-ink); border-color: var(--ink); }
.plate { border: 1px dashed var(--rule-2); border-radius: 0; background: rgba(6, 47, 97, .6); }
.sheet, .growth, .course, .levels li, .tiles a { border: 1px dashed var(--rule-2); border-radius: 0; background: rgba(6, 47, 97, .55); }
.sheet dt, .stats dt, .levels span, .course .meta, .tiles span, .growth-copy small { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 10.5px; }
.bar { border: 1px dashed var(--rule-2); border-radius: 0; height: 9px; background: transparent; }
.bar span { background: var(--ink); }
.tiles a:hover { border-color: var(--ink); background: rgba(238, 246, 253, .08); }
`,
  },
  {
    n: 6, file: 'index6.html', name: 'Arcade', slug: 'arcade',
    source: 'hallmark · themes/arcade.md',
    desc: 'parlak, oýunçy: galyň çarçeve, ember + acid, CRT çyzyklar',
    theme: '#0f0415',
    fonts: G + 'Bungee&family=Chivo:wght@400;700;900&display=swap',
    css: `
:root {
  --paper: #0f0415; --paper-2: #190d20; --plate: #170b1e;
  --ink: #f2ecf5; --ink-2: #d9d1dd; --muted: #a79dac;
  --rule: #3a2547; --rule-2: #5a3a6d;
  --accent: #d5e51b; --accent-ink: #0f0415; --focus: #d5e51b;
  --ember: #f85200; --acid: #d5e51b;
  --display: "Bungee", system-ui, sans-serif; --body: "Chivo", system-ui, sans-serif;
  --radius: 6px; --shadow: 0 5px 0 #000;
}
body::after { content: ""; position: fixed; inset: 0; z-index: 50; pointer-events: none; opacity: .3; background: repeating-linear-gradient(180deg, rgba(0, 0, 0, .5) 0 2px, transparent 2px 4px); }
.topbar { border-bottom: 3px solid var(--ink); background: var(--paper-2); }
.brand-text b { font-family: var(--display); font-weight: 400; }
h1 { font-weight: 400; letter-spacing: -.01em; text-shadow: 4px 4px 0 var(--ember); }
.pill { border: 3px solid var(--ink); border-radius: 999px; background: var(--ember); color: #fff; font-weight: 700; }
.btn { border: 3px solid var(--ink); border-radius: var(--radius); box-shadow: 0 5px 0 #000; background: var(--paper-2); font-weight: 700; }
.btn:active { transform: translateY(3px); box-shadow: 0 2px 0 #000; }
.btn-primary { background: var(--acid); color: #0f0415; border-color: var(--ink); }
.plate { border: 3px solid var(--ink); border-radius: var(--radius); box-shadow: 0 6px 0 #000; }
.sheet, .growth, .course, .levels li, .tiles a { border: 3px solid var(--ink); border-radius: var(--radius); background: var(--plate); box-shadow: 0 5px 0 #000; }
.sheet div + div { border-left: 3px solid var(--ink); }
.sheet dd, .stats dd, .ring-num { font-family: var(--display); font-weight: 400; color: var(--acid); }
.ring-fill { stroke: var(--acid); }
.bar { height: 12px; border: 2px solid var(--ink); border-radius: 0; background: var(--paper-2); }
.bar span { background: var(--acid); }
.tiles a:hover { border-color: var(--acid); }
.dznav { border: 2px solid var(--ink); box-shadow: 0 4px 0 #000; }
`,
  },
  {
    n: 7, file: 'index7.html', name: 'Swiss', slug: 'swiss',
    source: 'ui-ux-pro-max · Minimalism & Swiss Style',
    desc: 'tor + sıkı tipografi: ak-gara, inçe çyzgylar, reňksiz',
    theme: '#ffffff',
    fonts: G + 'Archivo:wght@400;500;700;800;900&display=swap',
    css: `
:root {
  --paper: #ffffff; --paper-2: #f4f4f4; --plate: #ffffff;
  --ink: #000000; --ink-2: #2b2b2b; --muted: #5a5a5a;
  --rule: #d7d7d7; --rule-2: #000000;
  --accent: #000000; --accent-ink: #ffffff; --focus: #000000;
  --display: "Archivo", system-ui, sans-serif; --body: "Archivo", system-ui, sans-serif;
  --radius: 0px; --shadow: none;
}
.topbar { border-bottom: 2px solid #000; }
.brand-text b { font-weight: 900; letter-spacing: -.02em; }
h1 { font-weight: 900; letter-spacing: -.045em; font-size: clamp(36px, 7vw, 72px); }
.topnav a { font-size: 13px; border-bottom: 0; color: #000; }
.topnav a:hover { text-decoration: underline; }
.account { border-radius: 0; border: 2px solid #000; }
.pill { border: 0; border-bottom: 2px solid #000; border-radius: 0; padding: 0 0 3px; font-size: 12px; color: #000; }
.btn { border-radius: 0; border: 2px solid #000; font-weight: 700; }
.btn-primary { background: #000; color: #fff; }
.btn:hover { background: #000; color: #fff; }
.plate { border: 0; border-radius: 0; background: var(--paper-2); }
.plate img { filter: grayscale(1) contrast(1.06); }
.sheet { border: 0; border-radius: 0; border-top: 2px solid #000; border-bottom: 1px solid var(--rule); background: none; }
.sheet div { padding: 16px 0; }
.sheet div + div { border-left: 1px solid var(--rule); padding-left: 16px; }
.sheet dd { font-weight: 900; font-size: 30px; }
.growth { border-radius: 0; border: 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); background: none; padding: 18px 0; }
.course { border-radius: 0; border: 0; border-top: 1px solid var(--rule); background: none; padding: 16px 0; }
.levels { gap: 0 24px; }
.levels li, .tiles a { border-radius: 0; border: 0; border-top: 1px solid var(--rule); background: none; padding: 14px 0; }
.tiles { gap: 0 24px; }
.tiles a:hover { border-top-color: #000; padding-left: 6px; }
.ring-track { stroke: #d7d7d7; } .ring-fill { stroke: #000; }
.bar { border-radius: 0; background: #d7d7d7; } .bar span { background: #000; }
`,
  },
  {
    n: 8, file: 'index8.html', name: 'Neubrutalism', slug: 'neubrutalism',
    source: 'ui-ux-pro-max · Neubrutalism',
    desc: 'galyň çarçeve + ofset gyşarnyksyz gölge, sary/gyzyl/gök aksentler',
    theme: '#fffdf4',
    fonts: G + 'Archivo+Black&family=Archivo:wght@400;600;700;800&display=swap',
    css: `
:root {
  --paper: #fffdf4; --paper-2: #ffffff; --plate: #ffffff;
  --ink: #000000; --ink-2: #1a1a1a; --muted: #4a4a4a;
  --rule: #000000; --rule-2: #000000;
  --accent: #ffeb3b; --accent-ink: #000000; --focus: #ff5252;
  --display: "Archivo Black", system-ui, sans-serif; --body: "Archivo", system-ui, sans-serif;
  --radius: 4px; --shadow: 6px 6px 0 #000;
}
.topbar { border-bottom: 3px solid #000; }
.brand-text b { font-family: var(--display); font-weight: 400; }
h1 { font-weight: 400; letter-spacing: -.02em; }
.topnav a { font-weight: 700; border-bottom: 0; color: #000; }
.topnav a:hover { background: var(--accent); padding: 4px 6px; margin: 0 -6px; }
.pill { border: 3px solid #000; border-radius: 999px; background: #2196f3; color: #fff; font-weight: 700; }
.account { border: 3px solid #000; border-radius: var(--radius); box-shadow: 3px 3px 0 #000; font-weight: 700; }
.btn { border: 3px solid #000; border-radius: var(--radius); box-shadow: 5px 5px 0 #000; background: #fff; font-weight: 800; }
.btn:active { transform: translate(3px, 3px); box-shadow: 2px 2px 0 #000; }
.btn-primary { background: var(--accent); color: #000; }
.plate { border: 3px solid #000; border-radius: var(--radius); box-shadow: var(--shadow); }
.sheet, .growth, .course, .levels li, .tiles a { border: 3px solid #000; border-radius: var(--radius); box-shadow: var(--shadow); background: var(--plate); }
.sheet div + div { border-left: 3px solid #000; }
.sheet dd, .stats dd, .ring-num { color: #000; font-weight: 400; }
.levels li:nth-child(2) { background: #ffeb3b; }
.levels li:nth-child(4) { background: #ff5252; color: #fff; }
.ring-fill { stroke: #ff5252; }
.bar { height: 14px; border: 2px solid #000; border-radius: 0; background: #fff; }
.bar span { background: #2196f3; }
.tiles a:hover { transform: translate(-2px, -2px); box-shadow: 8px 8px 0 #000; }
.dznav { border: 2px solid #000; box-shadow: 4px 4px 0 #000; }
`,
  },
  {
    n: 9, file: 'index9.html', name: 'Clay', slug: 'clay',
    source: 'ui-ux-pro-max · Claymorphism',
    desc: 'ýumşak göwrüm, ýagtylykly üst: uly burçlar, pastel reňkler',
    theme: '#ecebf8',
    fonts: G + 'Baloo+2:wght@600;700&family=Nunito:wght@400;600;700&display=swap',
    css: `
:root {
  --paper: #ecebf8; --paper-2: #f7f6ff; --plate: #fdfcff;
  --ink: #221b3a; --ink-2: #3d3559; --muted: #5c5578;
  --rule: #dcd9f2; --rule-2: #c9c4ee;
  --accent: #5b4bd6; --accent-ink: #ffffff; --focus: #5b4bd6;
  --display: "Baloo 2", system-ui, sans-serif; --body: "Nunito", system-ui, sans-serif;
  --radius: 22px; --shadow: 10px 10px 24px rgba(70, 58, 140, .16), -8px -8px 20px rgba(255, 255, 255, .75);
}
.topbar { background: var(--plate); box-shadow: 0 6px 18px rgba(70, 58, 140, .1); border-bottom: 0; }
.brand-text b { font-weight: 700; }
h1 { font-weight: 700; letter-spacing: -.015em; color: var(--ink); }
.pill { background: #cfd6ff; border: 0; border-radius: 999px; color: #2b2360; font-weight: 700; }
.btn { border: 0; border-radius: 999px; box-shadow: 6px 6px 14px rgba(70, 58, 140, .18), -4px -4px 10px rgba(255, 255, 255, .85); background: var(--plate); font-weight: 700; }
.btn-primary { background: var(--accent); color: #fff; }
.plate { border: 0; border-radius: 28px; box-shadow: var(--shadow); }
.sheet, .growth, .course, .levels li, .tiles a { border: 0; border-radius: 24px; box-shadow: var(--shadow); background: var(--plate); }
.sheet div + div { border-left: 0; }
.levels li:nth-child(1) { background: #cfd6ff; }
.levels li:nth-child(2) { background: #b9f2d0; }
.levels li:nth-child(3) { background: #ffd8cf; }
.ring-track { stroke: #dcd9f2; } .ring-fill { stroke: #5b4bd6; }
.bar { height: 10px; border-radius: 999px; background: #e3e0f7; }
.bar span { border-radius: 999px; background: #5b4bd6; }
.tiles a:hover { transform: translateY(-3px); }
.mobnav .on { background: #cfd6ff; }
`,
  },
];

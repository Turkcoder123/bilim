# BILIM — home sahypasynyň 10 dizaýn dili

`index.html` (`#home`) — **#10 Sheet and biro** (esas dizaýn).
Onuň ýanynda home sahypasynyň 9 sany gözleg dizaýny: **`index1.html` … `index9.html`**,
hersi öz dilinde (`#home1` … `#home9`). Içerik ähli 9-sinde **bir meňzeş we gerçek**
(statik nusgaly sanlar: `Kurs 23 · Kitap 16 · Ekran 21`, XP 45, reýting #11, 2 / 5 modul).

## Nädip açmaly

| Ýol | Netije |
| --- | --- |
| `http://localhost:1234/#home1` … `/#home9` | `app.js` `location.replace` bilen `index1.html` … `index9.html` açýar |
| `http://localhost:1234/index1.html` … `index9.html` | göni varyant sahypasy (`<title>`-de „Dizaýn N (Ad)“) |
| `http://localhost:1234/#dizayn` ýa-da `/dizayn.html` | 10 dizaýnyň galereýasy (iframe kartlar) |
| `http://localhost:1234/#home` | esas dizaýn (Sheet and biro) |

Her variantyň sag aşagynda **„Dizaýn 1…9 · #10“** geçiş şeridi bar; mobil menýuda hem „Ähli dizaýnlar“ linki.

## Diller

| # | Faýl | Dil | Çeşme (skill) | Zemin / aksent | Font | `#homeN` |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `index1.html` | **Kiln** — koyu ocak, ýokary kontrast serif, kor/amber | hallmark `references/themes/kiln.md` | `#0b0605` / `#fe6a00` | Bodoni Moda · Hanken Grotesk | `#home1` |
| 2 | `index2.html` | **Newsprint** — gazete: kagyz + mürekkep, iki gezekli çyzgy, gazetafonlar | hallmark `themes/newsprint.md` | `#eeebe3` / `#8c2f1f` | Zilla Slab · Spectral · Libre Franklin | `#home2` |
| 3 | `index3.html` | **Riso** — 2 reňk bindirme (biro gök + pink), misregistration | hallmark `themes/riso.md` | `#f8f5ed` / `#fe419d` | Bricolage Grotesque · Literata | `#home3` |
| 4 | `index4.html` | **Terrazzo** — açyk zemin, material duýgusy, monohli bellikler | hallmark `themes/terrazzo.md` | `#f5f1eb` / `#b14420` | Syne · Onest · JetBrains Mono | `#home4` |
| 5 | `index5.html` | **Blueprint** — tehniki çyzgy: gök tor, kesik ölçeg çyzgylary | hallmark `themes/blueprint.md` | `#0d3970` / `#eef6fd` | Chakra Petch · IBM Plex Sans/Mono | `#home5` |
| 6 | `index6.html` | **Arcade** — oýunçy: galyň çarçeve, ember + acid, CRT çyzyklar | hallmark `themes/arcade.md` | `#0f0415` / `#d5e51b` + `#f85200` | Bungee · Chivo | `#home6` |
| 7 | `index7.html` | **Swiss** — tor + sıkı tipografi, ak-gara, reňksiz | ui-ux-pro-max `styles.csv` → Minimalism & Swiss | `#ffffff` / `#000000` | Archivo | `#home7` |
| 8 | `index8.html` | **Neubrutalism** — galyň çärçeve + ofset gyşarnyksyz gölge | ui-ux-pro-max → Neubrutalism | `#fffdf4` / `#ffeb3b`·`#ff5252`·`#2196f3` | Archivo Black · Archivo | `#home8` |
| 9 | `index9.html` | **Clay** — ýumşak göwrüm, ýagtylykly üst, pastel | ui-ux-pro-max → Claymorphism | `#ecebf8` / `#5b4bd6` | Baloo 2 · Nunito | `#home9` |
| 10 | `index.html` | **Sheet and biro** (esas) | design-taste `palettes.json` → `white-link-blue` | `#ffffff` / `#0a3bd1` | Host Grotesk | `#home` |

Tokenlar öňki lab varyantlaryndan (oturum `1798095016022_64mnl`) alyndy; her dil öz postüründe:
Kiln, Blueprint, Arcade — koyu; galanlary — açyk.

## Her varyantyň düzülişi

- **App bar / topbar:** marka (BILIM · Education Center), bölüm linkleri, „Giriş“.
- **Hero:** pill, `h1` „Öwren. Ös. Üstünlik gazan.“, lede, iki hereket, foto plakasy (`img/notebook-desk-1200.webp`).
- **Künye:** `Kurs 23 · Kitap 16 · Ekran 21`.
- **Ösüş:** 40% halka + „Dowam et: English — Headway“ + 3 san (2 sapak · 45 XP · #11).
- **Mening kurslarym:** English — Headway (Beginner) 2/5, Дорого в Россию (A1) 0/5.
- **Öwreniş ýoly:** 4 basgançak · **Bölümler:** 9 karo.
- **Mobil (< 900px):** aşakdaky navbar — **Baş sahypa · Çat · Kitaphana · Menýu** (Menýu → bölümler paneli).
- **Linkler:** ähli hereketler hakyky portala gidýär (`index.html#courses`, `index.html#exams` …);
  foto kredisi (CC0) satyry bar; `:focus-visible`, `prefers-reduced-motion`, `overflow-x: clip` ähli variantda.

## Täzelemek / barlamak

```bash
node tools/make_home_variants.mjs   # index1..9.html + dizayn.html (içerik: şu skriptiň CONTENT bölümi)
node tools/check_designs.mjs        # 213 barlag: gurluş, token, kontrast (ink/paper ≥ 7, muted ≥ 4.5…),
                                    # erişilebilirlik, mobil navbar, linkler, 9 dil üýtgeşikligi
```

- Dilleriň token/karakter CSS-i: `tools/variants_designs.mjs`, ortak taban: `tools/make_home_variants.mjs` (`BASE_CSS`).
- Fontlar Google Fonts-dan (ýokary gatlak, ähli aile `200 OK`); offline üçin soňra özüňizde saklap bolýar.
- Varyantlar PWA service worker-yň app shell keşine girmeýär (diňe onlaýn, `navigate` tor ileri).

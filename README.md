# 🎓 BILIM Education Center

Sıfır bağımlılıklı SPA — Türkmençe arayüz, **Sheet and biro** tasarım dili
(kâğıt zemin, mürekkep çizgi, tek biro mavisi), **sol sidebar** ve 19 ekran.

AI kömekçi **DeepSeek** (`deepseek-chat`) bilen işleýär — açary diňe serwerde (`server.py`), brauzere iberilmeýär.

Tasarım dili: `design-taste-frontend` (Taste Skill) → `white-link-blue` / «Sheet and biro» paleti.

Tasarım sistemi: [`DESIGN.md`](DESIGN.md).

## Dizaýn varyantlary (home sahypasy)

`#home` (index.html) — esas dizaýn **Sheet and biro** (#10). Onuň ýanynda 9 sany gözleg dizaýny:
`index1.html` … `index9.html`, her biri öz dilinde we `#home1` … `#home9` bilen açylýar
(`/#home1` → `index1.html`). Galereýa: `/#dizayn` ýa-da `dizayn.html`.
Diller: Kiln · Newsprint · Riso · Terrazzo · Blueprint · Arcade (hallmark) · Swiss · Neubrutalism ·
Clay (ui-ux-pro-max). Jikme-jik tablo: [`DESIGN-VARYANTLAR.md`](DESIGN-VARYANTLAR.md).

- Ýasaýyş: `node tools/make_home_variants.mjs` · barlag: `node tools/check_designs.mjs` (213 barlag)
- `app.js` hash ýöneltmesi: `/^home[1-9]$/` → `indexN.html`, `#dizayn` → `dizayn.html`

## Ekranlar (21)

| # | Ekran | İçerik |
| --- | --- | --- |
| 0 | **Hoş geldiňiz** | Girişsiz ulanyjynyň **ýeke ekrany** (sidebar-syz, `is-auth`): giriş edilmezden beýleki bölümler açylmaýar; portalyň 10 bölüminiň gysga özeti we **«Giriş / Hasap döret»** düwmesi (Giriş ekranyny açar). Täze hasap döredilenden soň hem şu ekran görkezilýär, düwme «Giriş» bolup esas sahypa geçirýär |
| 1 | **Giriş** | **E-poçta ýa-da ID** (`2026xxxxxx` / `xxxxxx`) + parol + **rol saýlawy (Okuwçy / Mugallym / Ýönetim)**. Mugallym/Ýönetim saýlansa **Access code** meýdançasy açylýar; okuwçy kodsuz giriş edip bilýär. **QR kod bilen gir** düwmeleri (kamera skaneri kody meýdança geçirýär), **Google / Microsoft** (häzirlikçe işlewsiz). 2-nji ädim: e-poçta 6 sanly kody |
| 1c | **Hasabym** | Girişli ulanyjy üçin panel: avatar + e-poçta + **ulanyjy ID-si (kopiýa düwmesi)** + rol + hasabyň senesi, 8 san blozy (XP, reýting, modul, wideo, kurs, kolleksiýa, synag, hafiza), **ady üýtgetmek**, "Meniň kurslarym" (mugallym + synp bilen) we kolleksiýa çipleri. Rol özbaşdak üýtgedilmeýär (diňe Dolandyryş panelinden) |
| 1b | **Dolandyryş paneli** | Mugallym / Ýönetim / Baş ýönetim (`#panel` ýa-da `#teacher`) görýär, sekmeler **rol + izin** boýunça: **Mazmun** (7 görnüş: kurs, wideo sapak, synag, çäre, kitap, oýun, otag — täze goşmak, üýtgetmek, pozmak, paýlaşmak; öňki «Kurs döretmek»/«Çäre döretmek» çalt formalary, «Döredilen kurslar/çäreler», hasaplar, synag kodlary) · **Ýoklama** (canly sessiýa: QR + kod, konum mody, +15 minut, ýapmak, okuwçy sanawyndan elle bellemek, sessiýalar taryhy) · **Kodlar** (access code döretmek — izin kutulary + ortak erişim mazmunlary, 5–60 minut, ulanyş sany; kod listesi + QR + iptal) · **Ulanyjylar** (ID · e-poçta · rol · izin sany; rol atamak — Baş ýönetim → Ýönetim, ikisi hem → Mugallym; «Izinler» düwmeleri) · **Loglar** (merkezi hereket loglary: ulanyjy/hereket süzgüji, sahypalama) |
| 2 | **Baş sahypa** | Hero + fotoğraf plakası, künye sayfası, ilerleme halkası (%30), sayaçlar (12 / 350 / #1), "Öwreniş ýoly" figürü + 4 derece, 8 bölüm karosu |
| 3 | **Kurslar** | **23 kurs, 5 kategoriýa**: Iňlis dili (Headway + English File × 6 dereje), Rus dili (Дорого в Россию, Русский сувенир × 3 dereje), Hytaý dili (HSK 1–3), Web design, Python programming. Kategoriýa taplary + **Başlangyç / Orta / Ýokary** süzgüji + arama; kartda kategoriýa, dereje, mugallym/synp we modul ösüşi |
| 3b | **Kursyň özeti** | Kitap özeti ýaly sahypa: «Kurs barada», «Nämeleri öwrenersiňiz», **modullar** (diňe ýazylan kursda işjeň), mugallymlar sanawy, synp kartasy; **«Ýazylmak» → mugallym + synp saýlawy** (modal), soňra ösüş çuby |
| 4 | **Kitaphana** | 4 derece sekmesi × 4 kitap = 16 kitap + **Meniň kolleksiýam** sekmesi; her kartda **«Özet»** we «Kolleksiýa» düwmeleri (+10 XP), sekme sayacı, çizilmiş kapak motifleri |
| 4b | **Kitabyň özeti** | Her kitap üçin aýratyn sahypa: mazmuny, esasy pikirler, baş gahrymanlar/temalar, 5 sözlik jübüt, 3 sorag + **2 sahypalyk PDF gollanma** («PDF aç» — täze penjirede) |
| 5 | **Synaglar** | Kitaphana ýaly **ýakynlaşýan synag sanawy**: bölüm sekmeleri (Ähli / Iňlis dili / Matematika / Web design / Python / **Netijelerim**) + kartlar (senesi, wagty, otagy, sorag sany, iň gowy netije). Karta basmak **güvenlik kody** soragyny açýar (ýalňyş adamlar girmesin) — dogry kod bilen synag başlaýar; 3 ýalňyş synanyşykdan soň 30 sekuntlyk çäk |
| 5b | **Synag sahypasy** | «Maglumat» düwmesinden açylýar: senesi / wagty / ýeri / sorag sany / dowamlylygy, «Nämä garaşmaly» sanawy we «Synaga başla» düwmesi (ýene kod soraýar). Başlanda 10 soraglyk test: `1 / 10`, ilerleme çubuğu, dogry/ýalňyş geri bildirimi, netije + «Täzeden başla». Netije `exams[id]` → `{ best, last, plays, at }` |
| 5c | **Gatnaşyk (ýoklama)** | Okuwçynyň sapaklara gatnaşygy: 5 san blozy (gatnaşyk derejesi % · Gatnaşdy · Giç geldi · Gelmedi · Rugsatly), ýagdaý süzgüjileri we güne görä ýazgylar (kurs, sene, bellik, ýagdaý nyşany). **Işjeň ýoklama kartasy** (`#att-live-card`): mugallym sessiýa açan bolsa (we okuwçy şol kursa ýazylan bolsa) bildiriş jaňynda «Ýoklama açyk: <kurs>» peýda bolýar; kartada **kod meýdançasy + «Belle» + «QR okut»** — kod ýa-da QR (we konum mody açyk bolsa koordinata) bilen ýoklama bellenýär. Mugallym / Ýönetim şol ekrandan **okuwçynyň ýoklamasyny elle hem belläp** bilýär (e-poçta + kurs + sene + ýagdaý) — ýazgy `attendance` tablisasyna düşýär |
| 6 | **Wideo sapaklar** | Kitaphana ýaly **kart sanawy** (poster suraty, ady, `Gutardy` rozeti). Başda **wideo açylmaýar**; kart baslanda pleýer açylýar (webm + mp4, poster SVG, kaldan ýerden dowam, gutaranda +25 XP), «← Ähli sapaklar» bilen yzyna |
| 7 | **AI Kömekçi** | "Bilim AI" — **hakyky model** (DeepSeek) arkaly sorag-jogap: kurs/kitap/synag/çäre maglumatlary kontekst hökmünde iberilýär, «ýazýar» görkezijisi, öneri çipleri, söhbet ulanyjyda saklanýar; model elýetmez bolsa ýerli taýýar jogaplar |
| 8 | **Çat otagları** | 4 oda (134/98/67/203 agza), "Goşul" / "Goşuldy", "Täze otag" |
| 8a | **Bildirişler** | Sidebar aşaky **jaň düwmesi** bilen açylýar (menýuda aýratyn bölüm ýok): 7 nusgaly bildiriş (kurs, çat, çäre, synag, kitaphana, AI, ulgam), ikon + wagt ("12 minut öň"), **okalmadyk** belgisi, "Ähli / Okalmadyk" süzgüji, "Hemmesini okaldy belle", okalmadyk sany jaňyň üstündäki `.bell-count` belgisinde; bildiriş baslanda okaldy bellenýär we degişli ekrana geçýär |
| 8b | **Çat otagy** | «Aç» → **tam sahypa, sidebar-syz** (`is-room`): oda ady + agza/onlaýn sany, **balonly hatlar** (öz hatlar sagda, beýlekiler çepde, at + wagt), **jogap bermek (reply)**, soragnama (poll + ses bermek), surat/wideo, faýl, ses ýazgy, ýerleşim; aşakda gurallar hatary; yzyna «← Çat otagları» ýa-da `Esc` |
| 9 | **Okuw merkeziniñ kartasy** | 3 kat seçici, 4 oda planı, kayan pin + konum kartı (English / 09:00 - 10:20), çalışma köşesi fotoğrafı |
| 10 | **Kiçi oyunlar** | **Hafiza oýny** (4 jübüt, +30 XP) ve **Mental Arifmetik** (10 sorag, +5 XP/dogry) oýnalyp bilner; Sudoku, Rubik, Satranç, Puzzle "Wagtlaýyn ýapyk" |
| 11 | **Çäreler** | Halloween Çäresi, Final Exam — kartlar (özet setiri bilen) + "Goşulmak" |
| 11b | **Çäräniň özeti** | Karta baslanda özet sahypasy: senesi / wagty / ýeri, «Çäre barada», «Nämä garaşmaly», «Goşulmak» (ýazylan bolsa «Goşuldyňyz») |
| 12 | **Gözleg** | Sidebar aramasy ähli bölümleri gözleýär we netijeleri **kategoriýalar boýunça** görkezýär: Kurslar → Kitaplar → Wideo sapaklar → Synaglar → Çat otagları → Çäreler → Kiçi oýunlar → Ekranlar; gabat gelen söz `<mark>` bilen bellenýär, her netijede açýan düwme bar |

## İşlevsellik (mock değil)

| Konu | Nasıl çalışır |
| --- | --- |
| **Hesaplar (server)** | `users(email uniq, name, role, salt, hash, created, code)`. Şeýle hem **ulanyjy ID-si**: okuwçy `2026` + 6 san (10 hane), mugallym/ýönetim/baş ýönetim 6 san. Giriş meýdançasy e-poçta ýa-da ID kabul edýär (`^\d{6,10}$` → ID) |
| **E-poçta tassygy (server modda)** | `POST /api/auth` → parol barlanýar, **6 sanly kod** e-poçta iberilýär (`{needCode:true}`), token berilmeýär; `POST /api/auth/verify` → kod dogry bolsa oturum açylýar. Giriş ekrany 2-nji ädimde kod meýdançasyny, «Kody täzeden iber» we «Yzyna» düwmelerini görkezýär; täze hasap diňe kod tassyklandan soň döredilýär |
| **Täze hasap akymy** | Täze hasap döredilende **Hoş geldiňiz** ekrany açylýar (baş sahypa däl); ol ýerdäki **«Giriş»** düwmesi esas sahypa (ýa-da giriş isleýän ekran) geçirýär. Bar bolan hasap bilen giriş bolsa göni dowam edýär |
| **Oturum** | `bilim-session` = e-posta. Sayfa yenilense de açık kalır |
| **Kişi verisi** | `bilim-data:<e-posta>`: `{ xp, courses, collection, quiz, exams, video, videoCurrent, rooms, chats, events, ai, memory, math, attendance }` |
| **Rol** | `student` · `teacher` (Mugallym) · `admin` (Ýönetim) · `owner` (Baş ýönetim). **`owner` diňe sunucudan**: `BILIM_OWNER_EMAIL` / `owner.local.json` — o e-poçta bilen giren hesap awtomatik `owner` bolýar (UI-dan atanmaýar). Her roluň **izin sanawy** bar (`user.perms`, serverden); panel sekmeleri we hereketler şol izinlere görä açylýar. Ýönetim/Baş ýönetim menüde **Dolandyryş paneli** görýär, ýoklama belläp bilýär we synag kodlaryny görýär; ana sayfa etiketleri, dowam karty we "kurslarym" bölümi role görä üýtgeýär. Öz-özünden rol üýtgetmek (`POST /api/role`) **ýok** |
| **Access code** | `BILIM-XXXX-XXXX` (karışmaýan nyşanlar). **Diňe owner/admin döredýär**: owner → admin/mugallym/okuwçy, admin → mugallym/okuwçy kody. Möhlet seçilýär (5/15/30/60 minut, **60-dan köp däl**), ulanyş sany seçilýär (1…5000 ýa-da «okuwçy sany»). Kod döredilende **izinler saýlanýar** (rol deslapkysyndan grant/deny) we islege görä **ortak erişim** üçin mazmunlar bellenýär (`meta.perms`, `meta.deny`, `meta.shared`). Kod e-poçta tassygy geçilenden soň **tükenýär**; iptal edilip bilinýär |
| **Access code bilen giriş** | Mugallym/Ýönetim saýlananda kod hökman; e-poçta + parol **hem** gerek (e-poçta girişi hökmany bolup galýar). Bar bolan hasap (şol e-poçta/ID) bolsa ilerlemesi (`progress`) saklanýar. Okuwçy kodsuz hasap açyp bilýär (resmi hasaba alynmadyk okuwçy) |
| **QR** | Panelde her kod üçin **QR** (`BILIMQR.svg`: `https://<site>/#login?code=BILIM-…`); giriş ekranynda **QR ikonly düwme** kamerany açýar (`getUserMedia` + `BarcodeDetector`), okalan kod meýdança geçirilip rol saýlanýar. `#login?code=…` salgysy bilen açylanda kod awtomatik doldurylýar |
| **Ýerli (localStorage) mod** | Server ýok bolsa öňki demo tertip: hasap/ilerleme ýerli, ID ýerli generasiýa edilýär, access code barlanmaýar |
| **Mugallym içeriği** | Serverde ähli mazmun `content` tablisasynda (`owner_id`, `owner_name`, `owner_role`); goşulan hatda eýesi ýazylýar, `/api/content` jogabynda `_owner` + `_canEdit` gelýär. Mugallym **öz** mazmunyny (we paýlaşylanlary) üýtgedip/pozup bilýär, başganyňkynda «Diňe okamak» görkezilýär. Ýerli (offline) režimde kurslar `bilim-courses`, çäreler `bilim-events` altında saklanýar; silme-de destekli |
| **Giriş kapısı** | Girişsiz ulanyjy **diňe `welcome` (we `login`) ekranyny** görýär — `home` goşup ähli beýleki ekranlar giriş isleýär; girişsiz tıklanınca `welcome`-a dolanýar we islän ekran `pendingView` bolup ýatda saklanýar, girişden soň şol ekran açylýar. Çykyşdan soň hem `welcome` görkezilýär |
| **Ana sayfa** | Diňe girişli açylýar:  sayaçlar (tamamlanan sapak / XP / reýting), ilerleme halkası %, "Dowam et" kartı ve "Mening kurslarym" listesi gerçek veriden türetilir |
| **Kurslar** | Kategoriýa taplary (Ähli / Iňlis / Rus / Hytaý / Web / Python / Mugallym döreden) + dereje süzgüji (Başlangyç / Orta / Ýokary) + arama. Karta basmak **özet sahypasyny** açar; ýazylmak üçin **mugallym + synp** saýlanýar (modal) → +5 XP; modul bellemek +15 XP |
| **AI Kömekçi** | `POST /api/ai` → serwer DeepSeek `chat/completions`-a iberýär (açar `BILIM_AI_KEY`, model `BILIM_AI_MODEL`). Client kurs/kitap/sapak/çäre/otag sanawyny kontekst edip goşýar; jogap türkmen dilinde. Her ulanyja minutda 15 sorag çägi |
| **Kitaphana** | "Kolleksiýa goş" → +10 XP, "Meniň kolleksiýam" sekmesi, sekme başına "x / 4 kolleksiýada · jemi N" |
| **Kitap özeti + PDF** | `books.js` (`BOOK_INFO`) özetleri, sözleri we soraglary saklaýar; PDF-ler `books/*.pdf` (2 sahypa, DejaVu Sans bilen döredilen okuw gollanmalary). Täzelemek: `python3 tools/make_books.py` (fpdf2) |
| **Synaglar** | 4 ýakynlaşýan synag (Iňlis dili / Matematika / Web design / Python), hersiniň öz 10 soraglyk banky we **güvenlik kody**. Karta ýa-da «Başla» baslanda kod soralýar (`BILIM` panelindäki kodlar); dogry kod bilen `#exam` sahypasy açylyp test başlaýar. 3 ýalňyş kod → 30 sekuntlyk çäk. Netije `exams[id]` → `best` / `last` / `plays`; her dogry jogap +10 XP (şol bir wagtda `quiz` sözbaşy hem täzelenýär) |
| **Gatnaşyk** | `GET /api/attendance` → okuwçynyň ýazgylary (täze okuwçyda bir gezek nusgaly 12 ýazgy döredilýär; mugallym/ýönetim üçin goşmaça `students` + işjeň `sessions`); `POST /api/attendance` (Bearer + **mugallym/ýönetim**, `attendance.manage` izni) → okuwçynyň e-poçtasy boýunça ýoklama ýazýar (şol kurs+sene üçin upsert); `DELETE /api/attendance/<id>` → pozmak (mugallym diňe özi bellenini). **Canly sessiýa**: `POST /api/attendance/sessions` → kod (6 nyşan) + QR + konum merkezi/radius; `PATCH /api/attendance/sessions/<id>` → ýapmak / konum mody / uzaltmak; `POST .../mark` → elle bellemek; `GET /api/attendance/active` (okuwçy — **kodsuz**) we `POST /api/attendance/checkin` → kod/QR + konum barlagy. Ýerli modda maglumat `bilim-data:<e-posta>.attendance` içinde saklanýar |
| **Wideo** | Kart sanawy; kart baslanda pleýer açylýar (başda hiç wideo ýüklenmeýär). Kaldığı yerden devam (`video[id].pos`), `ended` → +25 XP bir kez, kartda "Gutardy" rozeti, «← Ähli sapaklar» |
| **Çat** | Odağa goşul (+5 XP); «Aç» oda sahypasyny **tam ekran, sidebar-syz** açýar; hatlar ýokarky `.chat-log` bölümünde, **habar ýazma paneli (`.chat-composer`: jogap paneli + giriş meýdançasy + gurallar) sahypanyň aşagynda sticky** durýar. Hat türleri: `text`, `image`, `video`, `file`, `audio`, `location`, `poll`; her hatda `kind` + `meta` (JSON) we `ts`. Öz hatlar `.msg-row.mine` (sagda, `--accent-soft`), beýlekiler `.theirs` (çepde). Jogap: hatdaky ↩ → `meta.replyTo`. Soragnamada ses bermek: `{type:"vote"}` → serwer `meta.votes/voters` täzelýär we `{type:"poll"}` iberýär. Faýl/ses/surat `POST /api/upload` → `uploads/…` (3 MB çäk); ses `MediaRecorder` bilen ýazylýar. Ýerli modda hem şol gurlar işleýär (faýl çägi 90 KB, data URL) |
| **Bildirişler** | `NOTIFS` (7 nusga) + `data.notifRead`; ekran diňe jaň düwmesi (`#bell-btn`) bilen açylýar; okalmadyk san jaňdaky `.bell-count` belgisinde, hemmesi okalanda gizlenýär; "Hemmesini okaldy belle" ählisini belgileýär |
| **Global gözleg** | Sidebar meýdançasy ýazanda (180 ms debounce) ýa-da `Enter` bilen **Gözleg** ekrany açylýar: kurslar, kitaplar (özetleri hem), sapaklar, synag soraglary, otaglar, çäreler, oýunlar, ekranlar boýunça kategoriýalaşdyrylan netijeler; diakritikadan bagly däl (`ç/c`, `ň/n`, `ş/s`, `ý/y`, `ä/a`, `ö/o`, `ü/u`) |
| **Karta** | 3 gat, pin odaya kayar |
| **Oýunlar** | **Hafiza oýny** (4 jübüt, hamle sayacı, en iyi skor, +30 XP) ve **Mental Arifmetik** (10 sorag, dört seçenek, en iyi skor, dogry başına +5 XP); kalan 4 oyun "Wagtlaýyn ýapyk" |
| **Çäreler** | "Goşulmak" (+10 XP) kalıcı |
| **AI (ätiýaçlyk)** | Model elýetmez ýa-da serwer ýok bolsa, ýerli taýýar jogaplar (kurs, kitap, synag, XP) ulanylýar; söhbet geçmişi kişi başına saklanır |

XP tablosu: kayıt +5 · modul +15 · kolleksiýa +10 · quiz dogry jogap +10 · wideo sapak +25 · oda +5 · çäre +10 · hafiza +30 · mental arifmetik dogry +5.
Reýting: `max(1, 12 - floor(XP / 40))`.

> Not: parollar cihazda basit bir özetle (FNV-1a) saklanır; bu bir ön yüz demosudur, gerçek güvenlik için sunucu gerekir.

## Merkezi serwer (API + WebSocket + SQLite)

`server.py` tek dosyadır, **sıfır bağımlılık**: Python standart kütüphanesi +
`sqlite3` + elle yazılmış RFC 6455 WebSocket. `./start.sh` bunu başlatır.

```
Tarayıcı (index.html + app.js)
   ├─ HTTP  /api/...  → hesaplar, oturum, ilerleme, kurs/çäre, odalar
   ├─ WS    /ws       → oda bazlı canlı sohbet (geçmiş + varlık + «ýazýar»)
   └─ HTTP  /...      → statik dosyalar + Range (video sarma)
                        │
                   bilim.db (SQLite, WAL)
```

### Veritabanı (`bilim.db`)

| Tablo | Alanlar | Ne için |
| --- | --- | --- |
| `users` | id, email (uniq), name, role, salt, hash, created, **code** (uniq), **perms** (JSON: `grant`/`deny`) | Hesaplar; parol **PBKDF2-HMAC-SHA256** (120k tur) + rastgele tuz; `code` = ulanyjy ID-si (okuwçy `2026xxxxxx`, personel `xxxxxx`); `perms` = rol deslapkysyndan goşmaça/ayrylan izinler (kod ulanylanda ýazylýar) |
| `sessions` | token (pk), user_id, created | Oturumlar (`Bearer` token) |
| `progress` | user_id (pk), data (JSON), updated, **rev** | Kişi başına ilerleme: `courses, collection, quiz, video, rooms, events, ai, memory, math, notifRead`; `xp` we `exams` **saklanmaýar** — `xp_events`/`exam_attempts`-dan okalýar; `rev` — optimistik barlag (409) |
| `courses` | id, code, title, sub, level, modules, fig, author_id, author_name, created | Mugallymlaryň döreden kurslary |
| `events` | id, title, date, svg, author_id, author_name, created | Mugallymlaryň döreden çäreleri |
| `room_members` | user_id + room (pk), created | Odalara agzalyk (agza sany şondan hasaplanýar) |
| `messages` | id, room, user_id, name, text, ts | Sohbet geçmişi (soňky 60 hat taryhda iberilýär) |
| `attendance` | id, user_id, course, date, status, note, marked_by, created | Ýoklama (gatnaşyk) ýazgylary: `present` / `late` / `absent` / `excused` |
| `email_codes` | email (pk), code_hash, salt, expires, attempts, created, role, pw_salt, pw_hash, **access_code** | Giriş tassyklaýyş kody (SHA-256 + duz); täze hasabyň paroly/roly we ulanyljak access code şu ýerde garaşýar |
| `content` | id, kind, key, title, data (JSON), sort, created, updated, **owner_id**, **owner_name**, **owner_role** | **Mazmun**: kurs, wideo sapak, synag (soraglar JSON — her soragda `q/options/correct/points/seconds`), çäre, kitap (beýan + `cover` + `pdf` + özet JSON), oýun, çat otagy — `seed.json`-dan doldurylýar; täze hatda eýesi (`owner_*`) ýazylýar, seed hatlarda `NULL` |
| `content_shares` | id, content_id, user_id, can_edit, created_by, created (uniq: content_id+user_id) | **Ortak erişim**: bir mazmuny başga mugallym hem üýtgedip/pozup bilýär (meselem bir çäre üçin iki mugallym) |
| `enrollments` | id, user_id, course_id, teacher, cls, cls_id, time, room, created | Okuwçynyň kursa ýazylmasy (mugallym + synp) |
| `access_codes` | id, code (uniq), role, purpose (`invite`/`course`), uses_total, uses_left, expires, created_by, created_by_name, created, revoked, note, course_id, **meta** (JSON: teacher/cls/clsId/time/room · **perms/deny** · **shared** [content_id]) | Access code-lar (`BILIM-XXXX-XXXX`), ulanyş haky, möhleti, kurs kody üçin synp meta-sy, kod bilen beriljek izinler (`perms`/`deny`) we ortak erişim mazmunlary (`shared`) |
| `att_sessions` | id, **code** (uniq, 6 nyşan), course_id, course_title, cls, cls_id, teacher_id, teacher_name, date, starts, ends, geo_on, lat, lng, radius_m, status (`open`/`closed`), closed_at, created | **Canly ýoklama sessiýasy**: mugallym açýar; kod/QR synpda okalýar; `geo_on=1` bolsa merkez (lat/lng) + radius bilen konum barlagy |
| `att_marks` | id, session_id, user_id, status, method (`code`/`qr`/`manual`), lat, lng, distance_m, note, marked_by, created (uniq: session_id+user_id) | Sessiýadaky okuwçy netijeleri (kod/QR bilen özi ýa-da mugallym elle) |
| `activity_log` | id, ts, user_id, email, name, role, action, entity, entity_id, detail (JSON), ip | **Merkezi hereket logy**: ähli ulanyjylaryň işleri (giriş/çykyş, mazmun, ýoklama, kodlar, ulanyjylar, AI, faýl…) — owner/admin hem |
| `exam_attempts` | id, user_id, exam_key, exam_title, started, ends, order_json (tötel soraglar + dogry indeks), answers_json, status (`open`/`done`/`expired`), score, total, xp, finished | **Synag sessiýasy**: soraglar/dogry jogaplar diňe şu ýerde; wagtyň gutarmagy we XP şu ýerde barlanýar |
| `xp_events` | id, user_id, **event_id** (uniq per user), kind, amount, entity, created | **XP hadysalary** (XP = `SUM(amount)`): enroll/module/collect/room/event/video/memory/math/exam (+ `legacy` migrasiýa) |
| `schema_migrations` | version (pk), applied | Geçirilen migrasiýalar (1: legacy XP, 2: demo ýoklama pozmak) |

### REST API

| Metod + uç | Auth | Ne edýär |
| --- | --- | --- |
| `GET /api/health` | – | Saglyk + oda ady + `ai`, `aiModel`, `mail` (SMTP sazlanmy?), `mailDev` |
| `POST /api/auth` `{identifier,password,role,accessCode?}` | – | **1-nji ädim**: `identifier` = e-poçta ýa-da ID. Parol, rol we (mugallym/ýönetim üçin) access code barlanýar → **6 sanly kod** e-poçta iberýär (`{needCode:true,email}`), token berilmeýär. Kodsuz mugallym/ýönetim `403`. SMTP bolmasa göni `{token,user,data}` |
| `POST /api/auth/access` `{code}` | – | Access code önizlemesi: `{role, usesLeft, minutesLeft, perms}` |
| `GET /api/perms` | – | Izin katalogi + rol deslapkylary: `{catalog:[{id,label,group}], rolePerms}` |
| `POST /api/enroll/code` `{code}` | Bearer | **Kurs kody** bilen kursa ýazylmak (kod 1 ulanyş sarp edýär) → `{course, usesLeft, enroll}` |
| `POST /api/auth/verify` `{email,code}` | – | **2-nji ädim**: kod dogry bolsa oturum açýar → `{token,user,data,created}`; kod 10 minut, 5 synanyşyk, bir gezek işleýär |
| `POST /api/auth/code` `{email}` | – | Tassyklaýyş kodyny täzeden ibermek (45 sekuntluk arakesme) |
| `POST /api/logout` | Bearer | Oturumy ýapýar |
| `GET /api/me` | Bearer | `{user, data}` |
| `GET/PUT /api/data` | Bearer | Ilerlemäni okamak / ýazmak. `enroll` (kurs ýazylmalary) **enrollments** tablisasynda saklanýar we şondan gaýtarylýar |
| `GET /api/admin/users?q=…` | Bearer + `users.view` | Ulanyjy listesi (ID, e-poçta, at, rol, `perms` = işjeň izinler) + `catalog` + `rolePerms` |
| `POST /api/admin/role` `{id,role}` | Bearer + `users.role` | Rol atamak: owner → `admin`; ikisi hem → `teacher`/`student`; `owner` hasabyň roly üýtgedilmez; rol üýtgände `perms` arassalanýar (`{}`) |
| `POST /api/admin/user/perms` `{id,perms:[…]}` | Bearer + `users.perms` | Ulanyjynyň izinlerini bellemek — berlen sanaw işjeň izinlere deň (`grant`/`deny` tapawudy ýazylýar); owner / öz hasabyň üýtgedilmez |
| `GET /api/admin/codes` | Bearer + `codes.manage` | Access code listesi (kalan ulanyş, minut, ýagdaý, `perms`/`shared`) |
| `POST /api/admin/codes` `{role,minutes,uses,perms?,shared?}` | Bearer + `codes.manage` (admin roly → `codes.admin`) | Kod döretmek (`minutes` 1–60, `uses` 1–5000 ýa-da `"students"`); `perms` = kod bilen beriljek işjeň izinler, `shared` = ortak erişim mazmunlary (content id); admin diňe mugallym/okuwçy kody |
| `GET /api/admin/logs?user=&action=&entity=&from=&to=&limit=&offset=` | Bearer + `logs.view` | Merkezi hereket loglary (iň täze öňde) → `{logs:[{id,ts,email,name,role,action,entity,entityId,detail,ip}], total}`; `logs.all` bolmasa diňe öz ýazgylary |
| `POST /api/exams/<id>/start` `{id,code}` | Bearer | **Synag sessiýasy**: güvenlik kody barlanýar (nädogry → 403), soraglar tötel tertipde **dogry jogypsyz** gelýär → `{attemptId, ends, minutes, total, questions:[{i,q,options}]}` |
| `POST /api/exams/attempt/<id>/answer` `{index,option}` | Bearer (eýesi) | Jogaby barlap `{correct, correctIndex}` berýär; ikinji jogap 409; wagt gutaran 400; başganyň sessiýasy 404 |
| `POST /api/exams/attempt/<id>/finish` | Bearer (eýesi) | Bal, iň gowy netije, oýnalan sany, **XP** (`max(0, bal − öňki iň gowy)×10`, bir gezek) we umumy XP |
| `GET /api/xp/history` | Bearer | Öz XP hadysalary + jemi (`xp_events`) |
| `GET /api/admin/xp?email=` | Bearer + `logs.view` | XP hadysalary (gözegçilik); `logs.all` bolmasa diňe öz ýazgylary |
| `GET /api/ranking` | Bearer | Okuwçylaryň hakyky XP boýunça tertibi: `{place, xp, total, top:[{name,xp}]}` |
| `DELETE /api/admin/codes/<id>` | Bearer + `codes.manage` | Kod iptal etmek |
| `POST /api/profile` `{name}` | Bearer | Görkeziljek ady üýtgetmek |
| `POST /api/ai` `{messages,context}` | Bearer | AI kömekçi (DeepSeek) → `{ok, reply, model}`; 429 = minutlyk çäk. `mode:"content_draft"` (+ `kind`) bolsa **mazmun taslamasy**: diňe staff + `content.<kind>` izni, jogap diňe JSON (AI_DRAFT_SYSTEM) |
| `POST /api/upload` `{name,type,data}` | Bearer | Faýl/ses/surat ýükleme (base64/data URL) → `{url,name,size,type}`; 3 MB çäk (413) |
| `GET /api/content` | – (Bearer bar bolsa `_canEdit`) | **Ähli mazmun (DB)**: `{courses, lessons, exams, events, books, games, rooms}` (her elem-de `_id`, `_owner`, `_canEdit`) |
| `POST /api/admin/content` `{kind,data}` | Bearer + `content.<kind>` | Mazmun goşmak (`kind`: course/lesson/exam/event/book/game/room); eýesi (`owner_*`) hatda ýazylýar. **owner/admin** ählisi; mugallym diňe izinli görnüşleri, öz adyna |
| `PUT/DELETE /api/admin/content/<id>` `{data}` | Bearer + `content.<kind>` + (eýe **ýa-da** paýlaşylan) | Mazmuny üýtgetmek / pozmak; seed hatlar (`owner_id=NULL`) diňe owner/admin |
| `GET/POST /api/admin/content/<id>/share` · `DELETE …/share/<userId>` | Bearer + `content.share` + eýelik | **Ortak erişim**: mazmuny beýleki mugallyma/ýönetime paýlaşmak (e-poçta ýa-da ID), sanawy görmek, yzyna almak |
| `GET /api/courses` | – | Kurslar (DB `content`, `kind=course`) |
| `POST /api/courses` · `DELETE /api/courses/<id>` | Bearer + `content.course` (+ eýelik pozmakda) | Kurs döretmek / pozmak (köne uçlar; täzesi `/api/admin/content`) |
| `GET /api/events` · `POST /api/events` · `DELETE /api/events/<id>` | – / `content.event` (+ eýelik pozmakda) | Çäreler (köne uçlar) |
| `GET /api/attendance` | Bearer | Öz ýoklama ýazgylary (täze okuwçyda bir gezek nusgaly 12 ýazgy); mugallym/ýönetim üçin goşmaça `students` sanawy |
| `GET /api/admin/attendance?email=&course=` | Bearer + `attendance.manage` | Ýoklama ýazgylary (ID, e-poçta, kurs, sene, ýagdaý, bellik); mugallym diňe özi bellenini / öz kurslaryny görýär |
| `GET /api/admin/enrollments` · `DELETE /api/admin/enrollments/<id>` | Bearer + `enrollments.manage` | Kurs ýazylmalaryny görmek / pozmak |
| `POST /api/attendance` `{email,course,date,status,note}` | Bearer + `attendance.manage` | Okuwçynyň ýoklamasyny ýazmak (şol kurs+sene üçin upsert); 403/404 |
| `DELETE /api/attendance/<id>` | Bearer + `attendance.manage` | Ýoklama ýazgysyny pozmak (mugallym diňe özi bellenini; owner/admin ählisini) |
| `POST /api/attendance/sessions` `{courseId,cls?,clsId?,minutes?,geoOn?,lat?,lng?,radiusM?,startsAt?}` | Bearer + `attendance.session` | **Canly ýoklama sessiýasyny açmak**: 6 nyşanly kod, `starts/ends`, `geo_on` + merkez (lat/lng) + radius (10–5000 m, deslapky 80); jogap: `{session, roster}`. Mugallym diňe öz/paýlaşylan/`teachers` sanawyndaky kursyna açar |
| `GET /api/attendance/sessions` | Bearer + `attendance.session` | Soňky 30 sessiýa (mugallym — diňe özüňki, owner/admin — ählisi) + her sessiýanyň `roster` (okuwçylar + `mark`) |
| `PATCH /api/attendance/sessions/<id>` `{status?,geoOn?,lat?,lng?,radiusM?,minutes?}` | Bearer + `attendance.session` (sessiýanyň eýesi/owner/admin) | Ýapmak (`status:"closed"`) / konum moduny öçürmek-ýakmak / radiusy üýtgetmek / `minutes` bilen uzaltmak |
| `POST /api/attendance/sessions/<id>/mark` `{userId, status, note?}` (ýa-da `email`) | Bearer + `attendance.manage` (sessiýanyň eýesi/owner/admin) | Okuwçynyň ýagdaýyny elle bellemek (`present`/`late`/`absent`/`excused`, method=`manual`); `attendance` tablisasyna hem ýazylýar |
| `GET /api/attendance/active` | Bearer (okuwçy) | Öz ýazylan kurslary boýunça **açyk** sessiýalar — **kodsuz**, konum merkezisiz; `myMark`, `canCheckin` goşulýar (bildiriş üçin 20 sekuntlyk synag) |
| `POST /api/attendance/checkin` `{code,lat?,lng?,via?}` | Bearer (okuwçy) | Ýoklamany belle (`via`: `code` ýa-da `qr`): kod dogry, sessiýa açyk + wagtynda, okuwçy kursa ýazylan (**403**), gaýtadan **409**; `geo_on` bolsa `lat/lng` hökman we haversine aralygy ≤ radius (**403** + `distance`); başlangyçdan 10 minutdan soň `late`, öň `present` |
| `GET /api/rooms` | – | 4 oda: agza sany, onlaýn, agzalyk |
| `POST /api/rooms/join` · `/leave` `{room}` | Bearer | Oda agzalygy |
| `GET /api/users/summary` | Bearer | Okuwçy / mugallym / jemi sanaw |
| `POST /api/diag` `{vw,vh,sw,dpr,coarse,standalone,meta,side,bar,tabs,…}` | – | Ekran/viewport diagnostikasy → serwerde `diag.log` (HTTP-den okunmaýar). PWA/mobil ölçegleri kesgitlemek üçin |

### WebSocket protokoly (`/ws?token=...&room=...`)

- Bağlananda: `{"type":"history","room","messages":[...]}` + `{"type":"presence","room","online","names":[...]}`
- Müşderiden: `{"type":"message","kind":"text|image|video|file|audio|location|poll","text","meta":{…}}` · `{"type":"vote","id":<poll hat id>,"option":<indeks>}` · `{"type":"typing"}` · `{"type":"switch","room"}`
- Müşderä: `{"type":"message","room","message":{id,user,name,text,ts,kind,meta}}` · `{"type":"poll","message":{…meta.votes}}` · `{"type":"typing","name"}` · `{"type":"presence",...}`
- Geçersiz token → el sıkışma reddedilir; ping/pong we close çarçuwalary goldanylýar

### AI kömekçi sazlamasy

Açar **koduň içinde däl**: `ai.local.json` (git-e girmeýär, `.gitignore`-da) ýa-da `BILIM_AI_KEY` daşky gurşaw üýtgeýäni. Nusga: `ai.example.json`.

| Üýtgeýän | Ilkinji baha | Manysy |
| --- | --- | --- |
| `BILIM_AI_URL` | `https://api.deepseek.com/chat/completions` | OpenAI-uyumly `chat/completions` salgysy |
| `BILIM_AI_MODEL` | `deepseek-chat` | Model ady |
| `BILIM_AI_KEY` | `ai.local.json` → `key` | API açary — **diňe serwerde**, brauzere iberilmeýär |

- AI-nyň ulanylýan gurallary: `/api/ai` (Bearer token gerek), minutda 15 sorag çägi.
- **Mazmun taslamasy (`mode:"content_draft"`)**: mugallym/ýönetim mazmun formasynda «✨ AI bilen doldur»
  düwmesine basanda client `{mode:"content_draft", kind, messages:[{role:'user', content:'<kind> + açar atlary'}]}`
  iberýär; server `AI_DRAFT_SYSTEM` bilen jogap berýär (diňe JSON, diller türkmençe, soraglarda
  `q/options/correct/points/seconds`). Diňe staff + `content.<kind>` izni; netije forma meýdanlaryna doldurylýar,
  ulanyjy seredip ýatda saklaýar. Bu ukyp `AI_SYSTEM`-iň 7-nji kadalarynda hem beýan edilen.
- Ulanyjy soragy bilen bilelikde portal konteksti (kurslar, kitaplar, sapaklar, çäreler, otaglar, XP) iberilýär; jogap türkmen dilinde bolmaly diýen **ösdürilen görkezme** (system prompt) `AI_SYSTEM` içinde.
- Model elýetmez bolsa (tor ýok, açar nädogry) interfeýs ýerli taýýar jogaplara düşýär we ulanyja duýdurýar.

### E-poçta tassyklaýyş kody (SMTP)

Giriş **iki ädimli**: `POST /api/auth` → parol barlanýar, **6 sanly kod** e-poçta iberilýär;
`POST /api/auth/verify` → kod dogry bolsa oturum açylýar. Täze hasabyň paroly/roly diňe kod
tassyklandan soň `users` tablisasyna ýazylýar (başga biriniň e-poçtasyny öňünden "eýelemezligi" üçin).

Sazlama **koduň içinde däl**: `mail.local.json` (git-e girmeýär) ýa-da `BILIM_SMTP_*` üýtgeýänleri.
Nusga: `mail.example.json`. Gmail üçin **programma paroly** (App password) gerek.

| Üýtgeýän | Ilkinji baha | Manysy |
| --- | --- | --- |
| `BILIM_SMTP_HOST` | `smtp.gmail.com` | SMTP serweri |
| `BILIM_SMTP_PORT` | `587` | 587 = STARTTLS, 465 = SSL |
| `BILIM_SMTP_USER` | `mail.local.json` → `user` | SMTP hasaby |
| `BILIM_SMTP_PASS` | `mail.local.json` → `password` | Programma paroly — **diňe serwerde** |
| `BILIM_MAIL_FROM` | `user` | Iberiji (`BILIM Education Center <...>`) |
| `BILIM_MAIL_DEV` | – | `1` bolsa hat iberilmeýär, kod jogapda `devCode` bolup gaýtarylýar (**synag üçin**) |

- Kod: 10 minut ýaraýar · 5 nädogry synanyşyk çägi · bir gezek işleýär · täzeden ibermek üçin 45 sekunt arakesme.
- Kod DB-de **SHA-256 + duz** görnüşinde saklanýar (`email_codes`), kod özi ýazylmaýar.
- SMTP sazlanmadyk bolsa (açar ýok, `BILIM_MAIL_DEV` hem ýok) ulgam **köne usulda** (kodsuz) işleýär we
  `/api/health` → `mail: false` görkezýär. Hat iberilip bilinmese `/api/auth` **502** gaýtarýar.
- Testler üçin: `BILIM_MAIL_DEV=1 python3 server.py 1234` (kod brauzerde-de görkezilýär).
- `deploy/push.sh` `ai.local.json` bilen birlikde `mail.local.json` -yň bahalaryny hem uzakdaky
  `/etc/bilim.env` (600) içine ýazýar.

### Kurs kody (mugallym → okuwçy)

- **Mugallym** (ýa-da owner/admin) `purpose=course` kody döredýär: `{purpose:"course", courseId, teacher, cls, clsId, time, room, minutes}`.
  Möhlet 5–60 minut; ulanyş sany boş goýulsa **häzirki okuwçy sany**, ýa-da elle N.
- Okuwçy kod bilen iki ýol bilen ýazylýar: (1) giriş ekranynda `Okuwçy` + «kod bilen gir» → e-poçta kody tassyklanandan soň kurs açylýar;
  (2) programmada **Kurslar → «Kod bilen ýazyl»** → `POST /api/enroll/code` (derhal ýazylýar, +5 XP).
- Ýazylma `enrollments` tablisasyna düşýär (mugallym + synp + wagt + otag kod meta-syndan); «Meniň kurslarym» we kurs sahypasy şony görkezýär.
- Mugallym diňe `purpose=course` kod döredip bilýär; çakylyk (admin/mugallym roly) kodlaryny diňe owner/admin döredýär.

### Mazmun (DB) — kurs, sapak, synag, çäre, kitap, oýun, otag

Ähli katalog **`content`** tablisasynda (`{kind, key, title, data(JSON), sort}`). Başlangyç mazmun
`tools/gen_seed.mjs` bilen `seed.json`-a ýazylýar (courses.js, books.js we app.js kataloglaryndan);
boş DB-de `init_db()` ony bir gezek ýükleýär (23 kurs · 2 sapak · 4 synag · 2 çäre · 16 kitap · 6 oýun · 4 otag).

| Kim | Näme edip bilýär |
| --- | --- |
| **owner / admin** | Ähli görnüş: goşmak, üýtgetmek, pozmak (`/api/admin/content`) |
| **mugallym** | Diňe `course` we `event` (öňki `/api/courses`, `/api/events` uçlary hem şol ýere ýazýar) |
| **okuwçy** | Diňe okamak (`GET /api/content`) |

- Client `GET /api/content`-i açylyşda alýar (`applyContent`): gatyrylan JS sanawlary boşadylyp, DB sanawlary ulanylýar
  (offline-da gatyrylan nusgalar galýar).
- `rooms` hem DB-den: `/api/rooms` we WebSocket oda barlagy `content` (`kind=room`) bilen işleýär.
- Ýazylma (enroll) DB-de: `PUT /api/data` içindäki `enroll` → `enrollments` tablisasy; `GET /api/data` şondan yzyna berýär.
- Panelde **Mazmun** bölümi: görnüş saýlawy (`#ct-kind`), list (`#ct-list`), «Goş» / «Üýtget» / «Poz» — forma meýdanlary `CONTENT_SCHEMA`-dan awtomatik gurulýar.

### Baş ýönetim (owner) we access code-lar

- **Owner** diňe serwerden kesgitlenýär: `owner.local.json` (`{ "owner": "e@posta" }`, git-e girmeýär) ýa-da
  `BILIM_OWNER_EMAIL` (virgülle birnäçe). O e-poçta bilen giren hesap (parol + e-poçta kody) awtomatik
  `owner` bolýar — **UI-dan owner atanyp bilinmez**.
- **Access code** formaty `BILIM-XXXX-XXXX`; döredijiler: `owner` (admin / mugallym / okuwçy kody) we
  `admin` (mugallym / okuwçy kody). Möhlet **5–60 minut** (60-dan köp däl), ulanyş sany 1–5000 ýa-da
  `"students"` (= häzirki okuwçy sany). Kod e-poçta tassygy geçilenden **soň** tükenýär; panelden iptal edilýär.
- Giriş: `POST /api/auth` → `{identifier, password, role, accessCode}` → e-poçta 6 sanly kod →
  `POST /api/auth/verify`. Bar bolan hasap (şol e-poçta/ID) bolsa **ilerleme saklanýar**.
- ID: okuwçy `2026` + 6 san (10 hane), mugallym/ýönetim/baş ýönetim 6 san; giriş meýdançasy ikisini hem kabul edýär.
- QR: panel `BILIMQR.svg(url)` bilen QR görkezýär; giriş ekranyndaky **QR kod bilen gir** kamerany açýar
  (`getUserMedia` + `BarcodeDetector`), kody meýdança geçirýär. `#login?code=…` salgysy hem kody awtomatik doldurýar.

### Izinler (permissions) we ortake erişim (27 Dek 2026)

- **Katalog** `PERM_CATALOG` (server) / `PERM_CATALOG_FALLBACK` (client):

| Topar | Izinler |
| --- | --- |
| Mazmun | `content.course` · `content.lesson` · `content.exam` · `content.book` · `content.event` · `content.game` · `content.room` · `content.share` |
| Ýoklama | `attendance.manage` (elle) · `attendance.session` (canly sessiýa) |
| Synag | `exam.codes` |
| Dolandyryş | `codes.manage` · `codes.admin` (diňe owner) · `users.view` · `users.role` · `users.perms` · `enrollments.manage` |
| Loglar | `logs.view` · `logs.all` |

- **Rol deslapkylary** (`ROLE_PERMS`): `owner` — ählisi; `admin` — ählisi, `codes.admin`-dan başga;
  `teacher` — 6 mazmun görnüşi (`content.*`), `content.share`, `attendance.manage`,
  `attendance.session`, `exam.codes`; `student` — boş.
- **Işjeň izin** = rol deslapkylary ∪ `grant` − `deny` (`users.perms` JSON); `owner` hemişe ählisi.
  `row_user()` jogabynda `perms` (işjeň sanaw), `permGrant`, `permDeny` gelýär.
- **Kod bilen bermek**: `POST /api/admin/codes {perms:[…]}` → `meta.perms`/`meta.deny` (rol
  deslapkysyndan tapawut); `shared:[content_id]` → `meta.shared`. Kod e-poçta tassygy geçilende
  (`/api/auth/verify` ýa-da SMTP-siz gönü giriş) ulanyja **geçirilýär**: `apply_code_perms()` +
  `apply_code_shares()` (şol mazmunlara `content_shares` haty goşulýar).
- **Soň üýtgetmek**: panel «Ulanyjylar» → «Izinler» (`POST /api/admin/user/perms {id, perms}`) —
  sanaw işjeň izinlere deň bolup ýazylýar; rol üýtgände `perms` arassalanýar; owner / öz hasabyň üýtgedilmez.
- **Sahiplik**: `save_content(..., owner=user)` → `owner_id/owner_name/owner_role`. `content_can_edit()`:
  owner/admin ählisine, mugallymyň öz hatyna ýa-da `content_shares` hatyna (`can_edit`).
  `/api/content` jogabynda her elemde `_owner` + `_canEdit`; panelde redaktirleme düwmeleri diňe `_canEdit` bilen.
- **Ortak erişim (share)**: `GET/POST /api/admin/content/<id>/share`, `DELETE …/share/<userId>`
  (`content.share` + eýelik; diňe staff paýlaşylyp bilner). Panel «Mazmun» → «Paýlaş».
- **UI**: access code formasynda rol boýunça izin kutulary (`#ac-perms`) + «Ortak erişim» sanawy
  (`#ac-shared`); sekmeler we bölümler `can(perm)` bilen açylýar (`renderPanel()`).

### Canly ýoklama sessiýasy — QR/kod + konum (27 Dek 2026)

- **Mugallym sessiýa açýar** (panel «Ýoklama»): kurs (diňe öz/paýlaşylan/`teachers` sanawyndaky
  kurslar), synp (wagt + otag), dowamlylyk (15–480 minut), konum radiusy (10–5000 m, deslapky 80 m),
  «Konum barlagy» çekboxy (deslapky AÇYK — brauzer `geolocation` bilen mugallymyň duran ýeri merkez).
- **Kod + QR**: her sessiýa 6 nyşanly kod alýar; panel `BILIMQR.svg('<site>/#att?code=CODE')` görkezýär.
  Okuwçy kody elle girizýär ýa-da «QR okut» bilen kamera arkaly okadýar (`#att?code=` salgysy hem açýar).
- **Okuwçy tarapy**: 20 sekuntda bir `GET /api/attendance/active` (diňe **öz ýazylan** kurslary, açyk
  we wagty gelýän sessiýalar; **kod, lat/lng iberilmeýär**). Bar bolsa: jaň belgisinde okalmadyk san,
  bildirişler sanawynda «Ýoklama açyk: <kurs>», «Gatnaşyk» ekranynda `#att-live-card` (kod + QR/Kamera).
- **Barlaglar** (`POST /api/attendance/checkin`): sessiýa açyk + wagty içinde (başlamazdan 5 minut öň
  hem bolýar); okuwçy kursa ýazylan bolmaly; bir sessiýada bir gezek (gaýtadan **409**); `geo_on`
  bolsa haversine aralygy ≤ radius (deň dälse **403** + `distance`); `starts`-dan 10 minut duýsa `late`,
  ýogsam `present`. Netije `att_marks` (unikal) + umumy `attendance` tablisasyna hem ýazylýar.
- **Dolandyrmak**: «Konum moduny öçür/aç», «+15 minut», «Ýoklamany ýap» (`PATCH /api/attendance/sessions/<id>`);
  okuwçy sanawyndan **elle** ýagdaý (`POST …/mark`: `present`/`late`/`absent`/`excused`, method=`manual`).
  Sessiýa eýesi ýa-da owner/admin işleýär; mugallym diňe öz sessiýalaryny görýär.

### Hereket loglary — merkezi aktivite ýazgylary (27 Dek 2026)

- **Tablisa** `activity_log(id, ts, user_id, email, name, role, action, entity, entity_id, detail JSON, ip)`.
- **Ýazýan ýerler** (`log_activity()`): giriş (`auth.code`, `auth.login`, `auth.logout`), `profile.update`,
  `data.save`, `file.upload`, `room.join/leave`, `ai.ask`, mazmun (`content.create/update/delete/share/unshare`),
  access code (`code.create/revoke`), `user.role`, `user.perms`, `enrollment.delete`, ýoklama
  (`attendance.mark/unmark`, `attendance.session_open/session_update/session_mark`, `attendance.checkin`),
  kurs kody (`enroll.code`) — **owner/admin hem**.
- **Görmek**: `GET /api/admin/logs` (`logs.view`; `logs.all` bolmasa diňe öz ýazgylary) — `user`
  (e-poçta/at/ID), `action` (prefix), `entity`, `from`/`to` (ms), `limit`/`offset` süzgüçleri.
- **Panel**: «Loglar» sekmesi (`#log-q`, `#log-action`, `#log-reload`, `#log-more`, `#log-list`) —
  hereket kody, at · e-poçta · rol · entity, JSON detail, sagda wagt.

### Ekran geçişleri we sessiýa yzygiderliligi (27 Dek 2026)

Näsaz geçişleriň (home → welcome/login) sebäpleri tapyldy we düzedildi:

- **Tor çökende sessiýa pozulmaýar**: `boot()` `/api/health` jogabyny **2 gezek** synaýar
  (`probeServer`); tor ýalňyşlygy bolsa-da **token bar bolsa** program server režiminde galýar
  (`local` demo režimine düşmeýär). Diňe `/api/health` **HTTP jogap** berip şowsuz bolsa
  (meselem statik hostingde 404) we token ýok bolsa `local` režim saýlanýar.
- **`/api/me` ýalňyşlygy tokeni pozmaýar**: öň *islendik* ýalňyşlykda `bilim-token` pozulýardy
  (bir gezeklik tor kesintisi ulanyjyny hemişelik çykaryp, welcome ekranyna atýardy). Indi:
  - `401/403` → sessiýa hakykatdan gutardy: token + keş (`bilim-user`) pozulýar → welcome;
  - tor ýalňyşlygy / wagt gutarmasy → token we keş **saklanýar**, `scheduleSessionRetry()`
    bilen 2s → 5s → 10s → 20s yzly-yzyna täzeden synanyşylýar; üstünlikli bolanda ekran
    täzelenýär, welcome-da galan bolsa `pendingView || 'home'` geçirilýär.
- **Ulanyjy keşi (`bilim-user`)**: üstünlikli girişde / `/api/me` jogabynda ulanyjy JSON-y
  `localStorage`-a ýazylýar; sahypa açylanda ilki şolardan `remote.user` doldurylýar —
  tor haýal bolsa-da welcome «çaknyşyjy» ýok, UI derrew sessiýada görünýär. Çykyşda we
  401-de pozulýar.
- **`local` → `server` öz-özünden dikelme**: token bar bolsa, `local` režime düşen program
  `scheduleServerRecovery()` (2s/5s/10s/20s) bilen `/api/health`-i barlaýar we serwer
  gaýdansoň täzeden `server` režimine geçip `renderAll()` edýär.
- **Nädogry ekran ady zyňmaýar**: `showView('')` / näbelli at öň welcome ýa-da home-a atýardy;
  indi hiç hili geçiş edilmeýär (`if (!VIEW_TITLES[name]) return;`).
- **`#login?code=…` salgysy**: eýýäm giren ulanyjy bu salgyny açsa (meselem QR kody) giriş
  ekranyna düşmeýär — `#home`-a geçirilýär. Girişsiz ulanyjy üçin öňki ýaly işleýär.
  `#att?code=…` (canly ýoklama QR-y) okuwçy üçin `#attendance` ekranyny açýar.
- **`api()` wagt çägi**: `AbortController` bilen deslapky 20s (`/api/ai` 70s, `/api/upload` 60s);
  asylan sorag boot-y gyňaçlamaz, `err.network = true` bilen tapawutlanýar.
- **Diagnostika**: `boot()` gutaranda `document.documentElement[data-boot="1"]` goýulýar
  (testler we `diag.log` üçin).
- Barlag: `node routing-test.mjs` (30 PASS) — tor çöküşi, 401, statik hosting, näbelli hash,
  `#login?code=` / `#att?code=`, çykyş, UI girişi keşi.

## Güvenlik we mantyk denetimi (27 Dek 2026 — `duzeltme.txt`)

Denetim raportundaky ähli tapgyrlar boýunça düzedişler (aşakda galan riskler hem bar):

### 1. Gizli faýllar we statik gorag

- **Ak sanaw (allowlist)**: `Handler._static_allowed(rel)` — diňe portal faýllary berilýär:
  `index.html`, `index1..9.html`, `dizayn.html`, `app.js`, `style.css`, `courses.js`, `books.js`,
  `qr.js`, `sw.js`, `manifest.webmanifest` + `icons/`, `img/`, `video/`, `books/`, `uploads/`
  katalogynyň `.png/.jpg/.webp/.gif/.svg/.pdf/.mp4/.webm/.mp3/.ogg/.wav` faýllary.
- **Baglananlar**: `mail.local.json`, `owner.local.json`, `ai.local.json`, `seed.json`, `*.py`,
  `*.md`, `*.sh`, `*.mjs`, `*.bak`, `*.log`, `*.db*`, `*.sqlite`, `*.txt`, `deploy/`, `tools/`,
  `.git/`, `.env` — HTTP-den **404**. (Öň diňe `ai.local.json` + `.py/.log/.db` baglanydy.)
- **Howpsuzlyk başlyklary** (`end_headers`): `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin`,
  `Permissions-Policy: geolocation=(self), camera=(self), microphone=(self)`,
  `Cross-Origin-Opener-Policy: same-origin`, `Content-Security-Policy` (`'self'` + Google Fonts +
  `unsafe-inline` stil/skript; `object-src 'none'`, `frame-ancestors 'self'`) — WebSocket el sıkışmasynda goşulmaýar.

### 2. Sınav ulgamy — doly serwer taraply

- **Soraglar/dogry jogaplar we güvenlik kody** `content` (kind=`exam`) içinde saklanýar we
  `GET /api/content` jogabynda **diňe redaktora** (`_canEdit`) ýa-da `exam.codes` izinli mugallyma
  berilýär; okuwçylara diňe `questionCount` + synag metadatasy (`_strip_exam()`).
- **Synag sessiýasy** `exam_attempts`: `POST /api/exams/<id>/start {id, code}` → güvenlik kody barlanýar,
  soraglaryň we her soragyň jogaplarynyň tertibi **tötel garşylaşdyrylýar**, `ends = başlangyç + minutes`,
  jogapda soraglar **dogry jogypsyz** (`[{i, q, options}]`).
- `POST /api/exams/attempt/<id>/answer {index, option}` → netije şol ýerde barlanýar, `{correct, correctIndex}`
  yzyna gaýtarylýar (dogry indeks diňe jogapdan soň!). Bir soraga ikinji jogap → **409**; wagty gutaran
  sessiýada → **400**; başga okuwçynyň sessiýasy → **404**.
- `POST /api/exams/attempt/<id>/finish` → bal, iň gowy netije, oýnalan sany we **XP serwerde** hasaplanýar:
  `xp = max(0, täze_bal − öňki_iň_gowy) × 10` (gaýtadan oýnap XP ýygnap bolmaýar), XP diňe bir gezek
  (`xp_events.event_id = exam:<attempt>`). Netijeler `load_progress` arkaly hem serwerden gelýär.
- Client (`app.js`): `checkExamCode/startExam` sorag bankyny serverden alýar; her jogap
  `POST …/answer` arkaly barlanýar; netije `…/finish` bilen görkezilýär; «Täzeden başla» täze sessiýa
  (kod bilen) açýar. **Ýerli (offline) režimde** öňki demo bank + static kodlar galýar (diňe demo).

### 3. XP we ösüş — diňe serwer karar berýär

- **`xp_events`** (`user_id, event_id UNIQUE, kind, amount, entity, created`) — XP = `SUM(amount)`.
  Köne `progress.xp` **migrasiýa 1** bilen `legacy:<user_id>` hadysasyna geçirildi (ýitýän XP ýok).
- **`PUT /api/data`**: müşderiniň `xp` we `exams` meýdançalary **kabul edilmeýär**; jogapda hakyky `xp`
  + `rev` gaýtarylýar. XP hadysalary diňe ösüşdäki hakyky üýtgeşmelerden (`save_progress` →
  `_award_progress_xp`) döreýär: `enroll` (täze ýazylma haty), `module` (ýazylan kursda dogry indeks,
  bir gezek), `collect` (katalogdaky kitap), `room`, `event`, `video` (gutaran sapak), `memory`
  (ilkinji ýeňiş), `math` (iň gowy netijäniň ösüşi — `min(10, bal)`), `exam` (ýokardaky formula).
- `GET /api/xp/history` (öz geçmişi), `GET /api/admin/xp?email=` (owner/admin), `GET /api/ranking`
  (okuwçylaryň XP boýunça hakyky tertibi; clientdäki `place` şondan gelýär).
- **Bäsdeşlik**: `progress.rev` + `PUT /api/data {rev}` — köne `rev` bilen gelen ýazgy **409** + server
  nusgasy bilen jogap berilýär; client server nusgasyny alýar we duýdurýar (sonyň üstünden ýazmak ýok).
  Clientde push nobatlaşdyrylýar (`pushBusy/pushAgain`) — öz-özünden 409 döremez.

### 4. Ýoklama: demo ýazgylar aýryldy

- `ensure_attendance()` indi **täze okuwça nusgaly 12 ýazgy döretmeýär** — diňe hakyky bellikler
  (mugallymyň elle belligi, canly sessiýa QR/kody).
- **Migrasiýa 2**: köne demo hatlar (`marked_by IS NULL OR marked_by = 0`) DB-den pozulýar.
- Ýerli (offline) demo režimde `attSeedRows` galýar (diňe şol enjamyň demo maglumaty).

### 5. Howpsuzlyk güýçlendirmeleri

- **Brute-force goragy**: `/api/auth` — hasap boýunça 10 minutda 8, IP boýunça 40 nädogry synanyşykdan
  soň **429** (`rl_blocked/rl_hit`; nädogry parol we nädogry access code sanalýar). E-poçta kody barada
  öňki çäklendirmeler (5 synanyşyk, 45 s tanaşyk, 10 min möhlet) galýar.
- **Access code atomik sarp**: `UPDATE access_codes SET uses_left = uses_left - 1 WHERE code = ? AND uses_left > 0`
  (`consume_access_code` → `rowcount`); `/api/auth/verify`, gönü giriş we `/api/enroll/code` şonda
  bäsdeşlikde diňe bir gezek geçýär, galanlar **409**.
- **Ýükleme**: diňe `UPLOAD_EXT` görnüşleri + **magic bytes** barlagy (`upload_content_ok`):
  ýalan PNG → 415, rugsat edilmedik görnüş → 415, 3 MB-dan uly → 413.
- **Içerki säwlikler**: `api()` gutarnykly ýalňyşlykda müşderä diňe «Serwerde säwlik boldy» berilýär,
  jikme-jiklik `stderr`-e ýazylýar (öň `str(exc)` ybaratdy).
- **WebSocket**: nädogry/ýok token → 401 (öňki ýaly); oda diňe `content_rooms()` sanawyndan.

### 6. Veritabanı bütinligi

- **Migrasiýalar**: `schema_migrations(version, applied)` + `run_migrations()` (1: legacy XP, 2: demo
  ýoklama). Täze migrasiýa — `run_migrations` içine blok.
- **Kurs pozulanda** (`cleanup_content_refs`): şol kursuň `enrollments`, `att_sessions`, `att_marks`
  we `content_shares` hatlary hem pozulýar (ýetim hat galmaýar); `attendance` taryhy (ady boýunça) galýar.
- **Ätiýaçlyk**: `python3 tools/backup_db.py` — SQLite `backup()` (WAL-de-de tutarlı),
  `~/backup/bilim-db-YYYYmmdd-HHMMSS.sqlite`, `KEEP=14` köne nusga awtomatik pozulýar.
- Bar bolan FK-lar (`sessions`, `progress`, `attendance`, `enrollments`, `room_members` → `users`
  ON DELETE CASCADE) `PRAGMA foreign_keys=ON` bilen işleýär.

### Galan (çözülmedik) riskler we meýilnama

- **Modulýarlaşdyrma (5-nji bap)**: `server.py` (~4400 setir) we `app.js` (~6400 setir) heniz bir faýl.
  Bu **tapgyrlaýyn** edilmeli: ähli test paketleri faýllary `new Function(...)` bilen bilelikde ýükleýär,
  `deploy/push.sh` bolsa bir bukja göçürýär. Häzir kod düşündirişli bloklara (DB, auth, izinler, mazmun,
  synag, ýoklama, loglar, AI, WebSocket, statik) bölünen, ýöne bir faýl.
- **Wideo XP «hakyky izlendi» barlagy**: gutaran sapak üçin XP `data.video.done` üýtgeşmesinden alynýar —
  müşderi `done`-i öňünden goýup bilýär (bir sapak üçin bir gezek, +25). Serwer taraply wideo sarp
  sargytlaryny (Range) hasaba almak meýilleşdirilýär.
- **Zapas nusgalaryň awtomatik tertibi (cron/systemd timer)** — häzir ellen `tools/backup_db.py`.
- **`HttpOnly` cookie oturumy**: tokenlar `Authorization: Bearer` + `localStorage` (gutarnykly HTTPS-de işleýär);
  cookie esasly mehanizm goşulmady.

Barlag: `python3 audit-test.py` — **66 PASS / 0 FAIL** (12 denetim sorusy + goşmaça barlaglar).

### Iki režim

- **server**: sahypa `http://` bilen açylanda we `/api/health` jogap berse — ähli zat merkezi serwerde
- **local** (ätiýaçlyk): serwer ýok bolsa öňki `localStorage` ýoly işleýär (hasap, ilerleme, sohbet ýerli)
- Iki enjam bir Wi-Fi-da bolsa, biriniň hasaby beýlekide-de işleýär (dostlukly oda/chat umumy)

### Mobil kabuk (< 900px) — aýratyn UI gurluşy

Masaüstü (sidebar + içindekiler) üýtgewsiz; **900px-den pes** ekranlarda aýratyn kabuk işleýär.

| Ýagdaşyk | Görkeziş |
| --- | --- |
| **PWA** (gurnalýan programma: `display-mode: standalone` / `minimal-ui`, elde dokmaýan enjam) | **hemişe mobil** — app bar + aşakdaky sekmeler; viewport 520px-den giň bolsa: `meta viewport` → `width=420`; Chrome muny «Masaüstü sitesi» modunda okamaýan bolsa (`vw` 980 galýar) `app.js` sahypany **device-width iframe içine alýar** (`?mobi=1`, `transform: scale(980/360)`, `html.is-rescue`) — iframe içinde ähli `@media` kesimleri dogry işleýär |
| **Brauzer, «desktop site» açyk** (`display-mode: browser`, ≥ 900px, adatça 980) | masaüstü — çep sidebar |
| **Brauzer, «desktop site» ýapyk** (< 900px, adatça 360–430) | mobil — app bar + aşakdaky sekmeler |

Service worker täze wersiýa geçende (`controllerchange`) sahypa bir gezek awtomatik täzelenýär —
PWA-da köne CSS/JS galmaýar. Diag: her açylyşda bir gezek `POST /api/diag` → `diag.log`
(`vw/vh/sw/dpr/coarse/standalone/meta/fix/rescue/side/bar/tabs/tview/caches`).

| Bölüm | Beýany |
| --- | --- |
| **App bar** (`.mobi-bar`) | ☰ «Ähli bölümler» · bölümiň ady (`#mobi-title`) · tema düwmesi · hasap awatary |
| **Aşakdaky navbar** (`.mobi-tabs`) | 4 sekme: **Baş sahypa · Çat · Kitaphana · Menýu** (Aşaky çubuk 4 sütun); aktif sekmede 2px biro çyzgy, `safe-area` boşlugy; **Menýu** bölüm däl, sheet açýar |
| **«Ähli bölümler» sheet** | ☰ baslanda aşakdan açylýar: gözleg meýdançasy + 2 sütunly bölüm sanawy (Kitaphana, Çat, AI, Çäreler, Wideo, Karta, Oýunlar, Bildirişler, Dolandyryş paneli*, Hasabym) — `data-view` düwmeleri bilen |
| **Görkeziş şerti** | Çubuk ähli esas bölümlerde (`html.is-tabview`): baş sahypa, kurslar, kitaphana, synaglar, gatnaşyk, çat, AI, çäreler, wideo, karta, oýunlar, bildirişler, mugallym paneli, gözleg, hasap. Içki ekranlarda (kitap özeti, kurs, synag, çäräniň özeti), `Hoş geldiňiz` we otagda gizlenýär |

- Sidebar (`.side`) 900px-den pes **`display: none`** — çekmeje (drawer) ýok, onuň ýerine sekmeler + sheet.
- Şol ekranlarda `.main` we `.foot` aşaky çubuk üçin goşmaça boşluk alýar (`calc(86px + env(safe-area-inset-bottom))`).
- Global gözleg sheet-iň içinden işleýär: ýazyp `Enter` → **Gözleg** ekrany.
- Reňk/ölçeg üýtgemedi: diňe bar bolan tokenlar (biro görkeziji, hairline çarçeweler, `.sheet-item` düwmeleri).

### PWA — telefona programma hökmünde gurmak

Portal **PWA** hökmünde gurnalýar: `manifest.webmanifest` + `sw.js` (service worker) + ikonlar.
Şeýlelikde Android Chrome-da «Programma hökmünde gurmak» düwmesi çykýar (iOS Safari-de Paýlaş → Ekrana goş).

| Faýl | Rol |
| --- | --- |
| `manifest.webmanifest` | ady, `start_url: /#home`, `scope: /`, `display: standalone`, tema reňkleri (`#ffffff`), 3 ikon (192 / 512 / maskable 512), 3 gysga ýol (Kurslar · Gatnaşyk · Synaglar) |
| `sw.js` | app shell keşi (`bilim-v13`, `qr.js` hem şol keşde): sahypa + kod faýllary (`.html/.js/.css/.webmanifest`) **tor ileri** (offline bolsa keş), beýleki statiki faýllar **keş ileri + arka planda täzele**; `/api/*`, `/ws`, `Range` soraglary we keseki origin (Google Fonts) keşlenmeýär. Täze SW işjeňleşende (`controllerchange`) sahypa bir gezek täzelenýär |
| `icons/` | `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` — `tools/make_pwa_icons.py` (Pillow) bilen marka dilinde öndürilýär: kagyz zemin, mürekkep çarçeve, biro «B» |
| `app.js` | `serviceWorker.register('sw.js')`; `beforeinstallprompt` → sidebar aşaky panelde we «Hoş geldiňiz» ekranynda **gurnama düwmeleri**; iOS üçin el görkezmesi |

- `server.py` `.webmanifest` üçin dogry MIME (`application/manifest+json`) berýär; `.html/.js/.css/.webmanifest` → `Cache-Control: no-cache`.
- Service worker diňe **HTTPS** ýa-da `localhost` -da işleýär (şonuň üçin `http://<ip>:1234` -da däl, `https://172.86.81.99.sslip.io` -da işleýär).
- Ikonlary täzeden öndürmek: `python3 tools/make_pwa_icons.py`.

### Synaglar

| Toplum | Sargyt | Netije |
| --- | --- | --- |
| REST API (auth, ID, access code, admin, mazmun, kurs kody) | `python3 api-test.py` | 118 PASS / 0 FAIL |
| **Güvenlik we mantyk denetimi** (duzeltme.txt — 12 sorag) | `python3 audit-test.py` | 66 PASS / 0 FAIL |
| Izinler + ortak erişim + canly ýoklama + loglar (API) | `python3 perm-att-log-test.py` | 82 PASS / 0 FAIL |
| Panel sekmeleri + okuwçy/mugallym/owner UI (linkedom + API) | `node panel-att-live-test.mjs` | 37 PASS / 0 FAIL |
| Ekran geçişleri + sessiýa yzygiderliligi (tor çöküşi, 401, hash) | `node routing-test.mjs` | 30 PASS / 0 FAIL |
| WebSocket | `node ws-test.mjs` | 13 PASS / 0 FAIL |
| Istemci + serwer | `node client-server-test.mjs` | 27 PASS / 0 FAIL |
| Gatnaşyk + synag kody (server) | `node att-exam-test.mjs` | 16 PASS / 0 FAIL |
| PWA (manifest, ikon, SW, mobil CSS, giriş/QR) | `node pwa-test.mjs` | 61 PASS / 0 FAIL |
| AI (gerçek model) | `node ai-test.mjs` | 6 PASS / 0 FAIL |
| Sohbet türleri (server) | `node chat-types-test.mjs` | 17 PASS / 0 FAIL |
| DOM/işlevsellik + mobil kabuk | `node smoke.js` | 330 PASS / 0 FAIL |
| QR kod öndüriji (RS vektory, format, referens matrisa, SVG) | `node qr-test.cjs` | 22 PASS / 0 FAIL |

Barlaglar `~/inspect/domtest/` içinde; canlı serwera garşy çalışýar (port 1234).

## Dosyalar

| Dosya | Açıklama |
| --- | --- |
| `index.html` | Sol sidebar (arama + 11 menü + bildiriş/tema/hesap) + 21 `<section class="view">` |
| `style.css` | Token'lar (açık/koyu), sidebar, tüm bileşenler, "kalem çizer" animasyon sistemi, duyarlı düzen |
| `app.js` | Router (`#hash`), mobil kabuk (sekmeler + sheet), tema, toast, giriş, kurs/kitap/quiz/video/AI/çat/karta/oýun/çäre mantığı, gözlemci + sayaçlar |
| `seed.json` | DB üçin başlangyç mazmun (23 kurs, 2 sapak, 4 synag, 2 çäre, 16 kitap, 6 oýun, 4 otag) |
| `tools/gen_seed.mjs` | `seed.json`-y kataloglardan täzeden öndürýär (`node tools/gen_seed.mjs`) |
| `qr.js` | Sıfır bağımlılykly QR öndüriji (byte mode, ECC M, wersiýa 1–10) — `BILIMQR.svg(text, px)`; `qrcode` (Python) referens matrisasy bilen deňeşdirilýär (`qr-test.cjs`), SVG `stroke="none"` bilen çykýar (global `svg { stroke }` modullary bozmasyn) |
| `owner.example.json` / `owner.local.json` | Baş ýönetim (owner) e-poçtasy — nusga / hakyky (git-e girmeýär) |
| `ai.example.json` | AI sazlamasynyň nusgasy (`ai.local.json` hökmünde göçürip, açar ýazylýar) |
| `ai.local.json` | Hakyky AI açary — **.gitignore-da**, paýlaşylmaýar |
| `mail.local.json` | SMTP (Gmail) sazlamasy — **.gitignore-da**; nusga: `mail.example.json` |
| `manifest.webmanifest` · `sw.js` · `icons/` | PWA: manifest, service worker, ikonlar (192/512/maskable/apple-touch) |
| `tools/make_pwa_icons.py` | PWA ikonlaryny öndürýär (`pillow` gerek) |
| `tools/backup_db.py` | SQLite ätiýaçlyk nusgasy (`~/backup/bilim-db-…sqlite`, `KEEP=14` köne nusga pozulýar) |
| `uploads/` | Ulanyjylaryň çatda iberen faýllary (git-e girmeýär) |
| `.gitignore` | `bilim.db*`, `*.log`, `ai.local.json`, `mail.local.json`, `owner.local.json`, `uploads/`, `.agents/` |
| `courses.js` | Kurs katalogy: 5 kategoriýa, 3 dereje, synplar (`CLASS_OPTIONS`), mugallymlar (`COURSE_TEACHERS`) we 23 kursyň özeti |
| `books.js` | 16 kitabyň özet maglumatlary (`BOOK_INFO` — `tools/make_books.py` döredýär) |
| `books/` | 16 PDF okuw gollanmasy (2 sahypa, diňe ozal öz sözlerimiz bilen ýazylan mazmun) |
| `tools/make_books.py` | Kitap maglumatlarynyň çeşmesi: `books.js` + `books/*.pdf` döredýär (`pip install fpdf2`) |
| `img/` | 4 lisanslı fotoğraf (webp/jpg + `srcset`) ve `credits.json` |
| `video/` | 2 CC0 ders klibi: `flower.webm` + `flower.mp4`, `friday.mp4` (MDN `cc0-videos`, toplam 2.2 MB) |
| `DESIGN.md` | Dünya, token tablosu, tipografi, hareket grameri, kurallar |
| `server.py` | Merkezi serwer: statik + Range, REST API, **WebSocket** sohbet, SQLite (`bilim.db`) |
| `bilim.db` | SQLite veritabanı (users, sessions, progress, courses, events, room_members, messages) |
| `diag.log` | `POST /api/diag` ýazgylary (ekran/viewport; iň soňky 200 setir; HTTP-den 404) |
| `start.sh` / `stop.sh` | Sunucuyu başlat / durdur (port **1234**) |

## Çalıştırma

```bash
cd ~/bilim
./start.sh          # ön planda (Ctrl+C ile durur) — sunucu zaten çalışıyorsa uyarır
./stop.sh           # arka plandaki sunucuyu durdurur
```

Arka planda başlatmak için:

```bash
nohup python3 -m http.server 1234 --bind 0.0.0.0 \
  --directory "$PWD" > "$HOME/bilim-server.log" 2>&1 &
echo $! > "$HOME/.bilim-server.pid"
```

## Erişim

- Cihazın kendisinden: <http://localhost:1234>
- Aynı Wi-Fi ağındaki diğer cihazlardan: `http://<telefonun-IP-adresi>:1234`

## Dağıtım (sunucu)

Site **`https://172.86.81.99.sslip.io/`** adresinde çalışıyor (Ubuntu 24.04, 458 MB RAM + 1 GB swap, 1 vCPU).
`http://172.86.81.99/` ve `http://172.86.81.99.sslip.io/` → **301** ile HTTPS'e yönlenir.

| Parça | Yer |
| --- | --- |
| Kod + DB | `/root/bilim` (`bilim.db`, `uploads/` burada oluşur) |
| Servis | `/etc/systemd/system/bilim.service` — `BILIM_HOST=127.0.0.1`, `BILIM_PORT=1234` (nginx arkasında), `EnvironmentFile=-/etc/bilim.env` |
| nginx | `/etc/nginx/sites-available/bilim` (443 ssl + `/ws` upgrade + 6 MB upload + gzip), `/etc/nginx/conf.d/00-ip-redirect.conf` (IP → alan adı 301) |
| Sertifika | Let's Encrypt — `certbot --nginx`, `172.86.81.99.sslip.io`, otomatik yenileme (`certbot renew` timer) |
| AI anahtarı | `/etc/bilim.env` → `BILIM_AI_KEY=…` (600); `ai.local.json` sunucuya **gönderilmez** |
| Baş ýönetim | `/etc/bilim.env` → `BILIM_OWNER_EMAIL=…` (`owner.local.json`-dan); owner şeýle kesgitlenýär |
| SSH | `ssh root@bilimvps` (`~/.ssh/config` → `172.86.81.99`, anahtar `~/.ssh/id_bilim_vps`) |
| Eski sunucu | `2602:fa59:2:2bc2::1` (IPv6-only, yedek alias `bilimvps-old`) — kullanımdan kalktı |

```bash
# ilk kurulum (bir kez): swap + servis
ssh root@bilimvps 'bash -s' < deploy/setup-remote.sh

# HTTPS (bir kez): nginx + Let's Encrypt sertifikası + HTTP→HTTPS
ssh bilimvps 'bash -s -- 172.86.81.99.sslip.io' < deploy/setup-https.sh

# her güncelleme: kodu gönder + servisi yeniden başlat (DB/upload korunur)
bash deploy/push.sh

# otomatik (CI/CD): main'e push → GitHub Actions "Deploy" workflow'u testlerden sonra sunucuya kurar
# gerekli secret'lar: BILIM_SSH_KEY, BILIM_SSH_HOST (+ islege görä BILIM_SSH_USER/PORT/KNOWN_HOSTS)
# jikme-jik: docs/DEPLOYMENT.md → 12-nji bölüm

# DB-ni arassalamak (ýazgylary pozup täzeden başlamak): öň uzakda ätiýaçlyk, soň DB faýllaryny aýyr
ssh bilimvps 'systemctl stop bilim; mkdir -p /root/backup; mv /root/bilim/bilim.db* /root/backup/ 2>/dev/null; systemctl start bilim'
```

Sunucu tarafı komutlar: `systemctl status bilim nginx` · `journalctl -u bilim -f` · `certbot certificates` · `certbot renew --dry-run`

- `server.py` ortam değişkenleri: `BILIM_HOST` (varsayılan `0.0.0.0`; `::` = çift yığın), `BILIM_PORT` (yoksa argv, yoksa 1234), `BILIM_AI_KEY/URL/MODEL`.
- HTTPS açık: `geolocation` ve `MediaRecorder` (ses kaydı) artık secure context'te çalışır; tarayıcıdan mikrofon/konum izni istenebilir.
- Sunucuda `cline` CLI **yok** (458 MB RAM'de TUI tüm belleği tüketip makineyi kilitledi → oturum taşıma iptal edildi, swap eklendi).
- Testler sunucuya karşı: `BASE` adresini `https://172.86.81.99.sslip.io` yapıp `api-test.py` (33 PASS) ve `ws-test.mjs` (13 PASS) koşuldu.

## Notlar

- Yönlendirme hash ile: `#login`, `#welcome`, `#home`, `#courses`, `#library`, `#book`, `#exams`, `#exam`, `#attendance`, `#videos`, `#ai`, `#chats`, `#room`, `#map`, `#games`, `#events`, `#search`, `#teacher`
- Girişsiz ulanyjy `#welcome` (we `#login`) daşyndaky hash-lara girse `#welcome`-a dolanýar; haýsy ekran islän bolsa girişden soň şol açylýar
- Tema seçimi `localStorage` (`bilim-theme`); koyu tema "field" paletidir, `<meta name="theme-color">` `#ffffff` / `#111111` olur
- Oturum: token `localStorage` (`bilim-token`), serverdäki `sessions` tablisasynda; ulanyjy keşi `bilim-user` (tor çökende UI sessiýada galar — 401/çykyşda pozulýar); ýerli (local) režimde hasaplar `bilim-users` içinde (diňe demo)
- Global arama (sidebar) **Gözleg** ekranyny açar we netijeleri kategoriýalar boýunça görkezer; netijedäki düwme bilen kurs, kitap özeti, sapak ýa-da ekran açylýar
- `./start.sh` `server.py`ı başlatır (API + WebSocket + Range); dosya yoksa `python3 -m http.server`e düşer
- Serwerde parollar **PBKDF2-HMAC-SHA256** + tuz ile saklanýar; tokenlar `sessions` tablosunda
- Fotoğraflar: Oli Dale, Jan Kahánek, Breather (CC0 1.0) · Alejandro Escamilla (Unsplash License) — Wikimedia Commons
- Wideo klipler: MDN `cc0-videos` (flower, friday) — CC0; kredi satırı alt bilgidedir
- Testler `~/inspect/domtest/` içinde: `smoke.js` (330), `api-test.py` (118), `audit-test.py` (66), `perm-att-log-test.py` (82), `panel-att-live-test.mjs` (37), `routing-test.mjs` (30), `ws-test.mjs` (13), `client-server-test.mjs` (27), `chat-types-test.mjs` (17), `ai-test.mjs` (6), `att-exam-test.mjs` (16), `pwa-test.mjs` (61), `qr-test.cjs` (22) — jemi **825 kontrol**; serwer taraplaýyn testler `BILIM_MAIL_DEV=1 BILIM_OWNER_EMAIL=owner@bilim.tm python3 server.py 1234` bilen işledilýär (giriş kapısy, izinler/ortak erişim, canly ýoklama sessiýasy, hereket loglary, gatnaşyk/ýoklama, synag kody, ýönetim roly, kurs/kitap/wideo/AI/çat/karta/oýun/çäre, tema, figür we fotoğraf kontrolleri)
- Kontrast: 20 çiftin tamamı ölçüldü (en düşük 6.92) — `DESIGN.md`
- 1234 portunu kullanan başka bir proje (`~/pusula`) varsa aynı anda yalnızca biri çalışabilir

## Howpsuzlyk, synaglar we işleýiş (versiýa 1.2.0)

**1.2.0 (ikinci howpsuzlyk tapgyry):** XP diňe serwer tassyklaýan hadysalardan berilýär
(`/api/progress/start` → `/api/progress/complete`; ösüş dokumany XP bermeýär), GPS koordinatalary
aralyk/NaN barlagyndan geçýär, CSP `script-src 'self'` (inline `<script>` ýok: `boot.js`,
`mobmenu.js`), access code-lar HMAC-SHA256 hash bilen saklanýar (plaintext diňe döredilende),
çäklendiriji we ýükleme kwotasy atomik (`BEGIN IMMEDIATE`), WebSocket bir gezeklik bilet bilen
açylýar (`/api/ws/ticket`), synaglarda `formal`/`practice` tertibi. Jemi **128 synag**.
Bikülli: `docs/CODEBASE_AUDIT.md` → «Second review», `docs/IMPLEMENTATION_REPORT.md`.

## 1.1.0 goşmaçalary

- **Audit:** `docs/CODEBASE_AUDIT.md` — 19 kesgitlenen ýetmezçilik (F1–F19) setir salgylary bilen
- **Işleriň hasabaty:** `docs/IMPLEMENTATION_REPORT.md` (tapgyr boýunça: amal, synag, galan risk)
- **Gurnama / sazlama / backup / HTTPS / loglar:** `docs/DEPLOYMENT.md`
- **Awtomatik synaglar (87):** `python3 -m unittest discover -s tests -p 'test_*.py'` — wagtlaýyn DB-de
  işleýär, hakyky `bilim.db`-ä degmeýär (`BILIM_DB`, `BILIM_UPLOAD_DIR`, `BILIM_DIAG_LOG`)
- **CI:** `.github/workflows/ci.yml` — `compileall` + `unittest` + `node --check` + `node tools/check_designs.mjs`
- **Sazlamalar:** `.env.example`; `BILIM_ENV=production` bolanda SMTP we owner e-poçtasy hökmany
  (`check_config()`), ýetmese serwer başlamaýar
- **Parol:** täze hasaplar üçin iň az 8 nyşan; hash formaty `pbkdf2_sha256$<iterasiýa>$<hex>`
  (köne hash-lar awtomatik täzelenýär); sessiýa möhleti `BILIM_SESSION_DAYS` (30 gün)
- **Çäklendiriji:** SQLite esasyly (`rate_limits` tablisasy) — giriş, kod, access code, AI, ýükleme,
  synag, çat; nginx arkasynda `BILIM_TRUST_PROXY=1` goýuň
- **Möhüm üýtgeşmeler:** täze hasaplarda 8+ nyşanly parol; möhleti geçen synag sessiýasy tamamlanmaýar;
  `/api/data` arkaly ýazylma diňe barlanan görnüşde goşulýar (pozulmaýar); `/api/health` diňe
  `ok/time/version/rooms` gaýtarýar; täze `/api/rooms/messages` (taryh sahypalamasy)

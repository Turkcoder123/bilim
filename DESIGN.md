# BILIM Education Center — DESIGN.md

## Dünya

**Sheet and biro** (kâğıt + biro): beyaz sayfa, kurşun kalem mürekkebi, tek biro
mavisi. Arayüz bir kâğıt destesidir; kartlar 1px hairline çerçevelerle ayrılır,
gölge, gradyan, blur yoktur. Koyu tema paletin "field" (mürekkep zemin) karşılığıdır.

- **Kaldırılan varsayılanlar:** mor/lila gradyan bloklar, emoji illüstrasyonlar,
gölgeli yuvarlak kartlar, renkli kapak gradyanları, ✦ parıltılar.
- **İmza:** her figür **kalemle çiziliyor** — `pathLength="1"` + `stroke-dashoffset`.

## Token'lar (`style.css`)

| Rol | Açık (kâğıt) | Koyu (field) |
| --- | --- | --- |
| `--ground` | `#ffffff` | `#111111` |
| `--surface` | `#ebebeb` | `#1c1c1c` |
| `--ink` / `--ink-2` / `--muted` | `#111111` / `#2b2b2b` / `#4c4c4c` | `#ffffff` / `#e6e6e6` / `#c2c2c2` |
| `--line` / `--line-2` | `#e2e2e2` / `#c9c9c9` | `#333333` / `#4a4a4a` |
| `--accent` (biro) | `#0a3bd1` | `#8fb0ff` |
| `--accent-soft` | `#e8ecfb` | `#1e2740` |
| `--on-accent` | `#ffffff` | `#111111` |

Ölçülen kontrast: 20 çiftin tamamı ≥ 4.5 (metin) / ≥ 3 (metin dışı).

## Tipografi

- Tek aile: **Host Grotesk** 400/500/600/700 (`latin-ext` dahil).
- Ölçek: `h1` `clamp(1.5rem, 2.6vw, 2rem)` · gövde `1rem` · küçük `.8125rem`.
- Sayısal değerlerde `tabular-nums` (sayaçlar, süre, XP, oda üye sayıları).
- Form alanları 16px (iOS yakınlaştırmasını engeller).

## Yerleşim

```
┌───────────────┬─────────────────────────────┐
│ marka         │  sayfa başlığı + eylemler   │
│ [ Gözleg… ]   │  ─────────────────────────  │
│ ▸ Baş sahypa  │  içerik (kartlar, figurler) │
│ ▸ Kurslar     │                             │
│ ▸ …           │                             │
│ 🔔 ☾ [hesap]  │                             │
└───────────────┴─────────────────────────────┘
```

- **Üst bar solda:** arama, 10 menü, bildiriş, tema ve hesap bağlantısı sidebar'dadır.
  900px altında sidebar gizlenir; yerine app bar + aşağıdaki 5 sekme + «Ähli bölümler» sheet gelir (aşağıda).
- Aktif menü öğesi mürekkep zemin + kâğıt yazı; ikincil eylemler hayalet düğme.

## Hareket (tek gramer: kalem çizer)

| Nerede | Ne olur |
| --- | --- |
| Ekran değişimi | `main` üstünde 2px biro çizgisi soldan sağa süpürülür (0.5s) + görünüm 0.18s opaklık |
| Figürler | `[data-draw]` görünüme girince `data-ln` çizgileri 0.05s kademeyle çizilir (IntersectionObserver, bir kez) |
| Ana sayfa | Sayaçlar 12 / 350 yukarı sayar; ilerleme halkası %70 dashoffset'e 1s'de oturur |
| Kurslar / kitaphane | Kartlar 45ms kademeyle 10px yükselerek gelir (süzgeç/sekme değişiminde) |
| Quiz | Seçenekler 50ms kademe, ilerleme çubuğu genişler, doğru cevap `--accent-soft` + biro çerçeve |
| AI | Mesaj balonları 6px yükselir, "ýazýar" üç noktası zıplar |
| Karta | Pin `left/top` geçişiyle 0.42s'de odaya kayar |
| Koyu alan / düğmeler | `:active` 1px basma, kart hover'ında 2px kalkma |

`prefers-reduced-motion`: tüm geçişler kapanır, figürler son hâlinde görünür.

## Kurallar

- Emoji ikon yok; tüm ikonlar tek çizgi kalınlığında (1.6) authored SVG.
- Gölge, gradyan, blur, tek taraflı kenar şeridi yok.
- Odak halkası 2px `--accent`, `::selection` biro zemin + kâğıt yazı.
- Fotoğraflar hairline plakada, `saturate(.75)` ile palette sakinleştirilir;
krediler alt bilgide tek satırdadır.
- JS yoksa figürler tam çizili gelir, hiçbir içerik gizli kalmaz.

## Levhalar — sayfa çizimleri (28 Dek 2026)

Sayfaların grafiği tek bir çizim ailesiyle güçlendirildi: **levha** = hairline çerçeveli,
`--surface-2` zeminli, kalemle çizilen panel. Renk, tipografi ve harekete dokunulmadı;
yalnızca çizgi yoğunluğu arttı (kâğıt + mürekkep + tek biro).

| Sınıf | Ne yapar |
| --- | --- |
| `.fig-plate` | Sayfa başlığının altına giren panel: 1px `--line` çerçeve, `--radius`, `--surface-2` zemin |
| `.path-fig` | Ana sayfadaki “Öwreniş ýoly” levhası (aynı panel dili) |
| `.fig-cap` | Panel altı açıklama satırı: üstte hairline, başında 16px biro çizgisi |
| `.fig .dash` | Kesik çizgi (koridor ekseni, perforasyon, ayırıcı) |
| `.ln-blue` / `.ln-dim` | Artık **global**: biro vurgu / `--line-2` sessiz çizgi (kapak figürleri de kullanır) |
| `.empty-plate` | Boş netice: kesik çerçeve + `FIGS.none` “boş sayfa + büyüteç” çizimi |

Levha dili (her sayfada bir tane, hepsi `[data-draw]` + `data-ln` + `pathLength="1"`):

| Ekran | Çizim |
| --- | --- |
| Baş sahypa | `#learning-path` — dört basgançaklı merdiven, durak halkaları, biro bayrak + ölçü çizgisi |
| Kurslar | Kitap sırtları, eğik cilt, kapaklı kitap (biro ayraç) ve katalog kartı |
| Synaglar | Sınav kâğıdı + cevap baloncukları (biri işaretli) + kesik ayırıcı + süre yayı |
| Gatnaşyk | Yoklama kâğıdı (tik ve halka) + çubuk grafik (en yüksek çubuk biro) |
| Wideo sapaklar | Film şeridi (kesik perforasyon) + oynat üçgeni + izleme çizgisi + dalga formu + oynatma başlığı |
| Çat otagları | İki konuşma balonu; birinde “ýazýar” noktaları (biro) |
| Kiçi oyunlar | İki kart (yıldızlı), zar, sudoku ızgarası, satranç piyonu, puzzle bloğu |
| Çäreler | Takvim yaprağı + bayrak süsü (biri biro) + bilet |
| Bildirişler | Çan + yayılan iki yay (biro) + okunmamış satır işareti |
| Gözleg | Büyüteç + satırlar + biro vurgu kutusu |
| Okuw merkezi | `plan-svg`: duvar (çift hairline), dört oda, kapı yayları, koridor ekseni (kesik), basamak, kuzey oku, ölçü çizgisi; oda adları DOM’da (`.plan-label`), pin `%` ile hizalanır |

Kart grafiği: kurs kapağı `152px` (burnundaki çizgi kertiği `::after`), kitap kapağı motif
`46px` (büyük kapak `66px`) + başlık altı 24px biro çizgisi, oyun ikonu `52px` çerçeveli
levhacık, çare ikonu `72px` kutu. Ders posteri `posterFor()` içinde kesik üst çizgi,
biro alt çizgi ve alt işaretlerle yenilendi.

## İşlevsel bileşenler

- **Misafir paneli** (`#guest-panel`): girişsiz ana sayfada kart; `.auth-only` bölümleri
  (statlar, “Mening kurslarym”) `hidden` ile kapanır. Girişliyken tersi.
- **Modal** (`.modal` / `.modal-card`): kurs modulları, oda sohbeti, hafıza oyunu.
  Alt kenardan açılır, 700px üstünde ortalanır; Esc / dış tık / ✕ kapatır.
- **İlerleme çubuğu** (`.progress`): 6px ray + `--accent` dolgu, `width` geçişi 0.4s.
- **Modül listesi** (`.module`): 1px çerçeveli satır; tamamlanınca `--accent-soft` zemin +
  `--accent` çerçeve, onay kutusu biro renginde.
- **Sohbet satırı** (`.chat-line`): `--surface` zemin, 10px köşe, gönderen adı `.75rem` sessiz.
- **Hafıza oyunu** (`.memory-grid`): 4 sütun, kare kartlar; açık = kâğıt zemin + mürekkep
  çerçeve, eşleşen = `--accent-soft` + biro çerçeve.
- **Kapalı oyun** (`.game-card[disabled]` + `.badge-off`): %50 opaklık, “Wagtlaýyn ýapyk”
  etiketi; sahte tıklama vaadi yok.

## Durumlar

| Durum | Görünüm |
| --- | --- |
| Girişsiz | Misafir paneli açık; statlar ve “Mening kurslarym” gizli; menüde “Giriş” |
| Girişli | Sayaçlar, halka, “Dowam et” kartı ve kurs listesi gerçek veriden; menüde “Hasabym” |
| Yeni kullanıcı | Sıfır XP, boş kurs listesi, “Kurs saýla” çağrısı |
| Hata | Form alanı `aria-invalid` + açık zemin; hata metni sessiz renkte, kısa ve yönlendirici |

- **Video oynatıjy** (`.video`): 16/9, `background: --surface`, native kontroller;
  poster olarak üretilen SVG (başlık + biro oynat simgesi). Yanında **sapak sanawy**
  (`.lesson`): aktif sapak `--accent-soft` + biro çerçeve, biten sapakta `.done-badge`.
- **Rol seçici** (`.role-pick`): radyo düğmeleri hap biçiminde; seçili olan `--ink`
  zemin + kâğıt yazı. Hasabym ekranındaki `.role-switch` aynı dili düğmelerle sürdürür.
- **Mugallym paneli** (`.teacher-grid` / `.t-card`): iki form kartı, altında
  `.my-course` listeleri ve `.tile-static` hesap sayaçları.
- **Mental arifmetik** (`.math-q` / `.math-opts`): büyük tabular sayı, 2×2 seçenek
  düğmeleri; doğru `--accent-soft` + biro çerçeve, yanlış `--surface` + mürekkep çerçeve.

## Rol durumları

| Rol | Ana sayfa | Menü | Ekranlar |
| --- | --- | --- | --- |
| **Okuwçy** | Tamamlanan sapak · XP · reýting, halka %, "Dowam et" | 10 bölüm + Giriş | Kursa ýazylmak, modul bellemek, kolleksiýa, synag, wideo, oýunlar |
| **Mugallym** | Döredilen kurs · Döredilen çäre · Okuwçy, "Mugallym paneli" kartı | + **Mugallym paneli** | Kurs/çäre döretmek we pozmak; okuwçy ekranlary hem açyk |

- **Canly sohbet** (`.chat-presence`, `.chat-typing`, `.chat-line.mine`): baglanyşyk
  ýagdaýy sessiz metin, «ýazýar…» biro reňkli, öz hatlaryň `--accent-soft` + biro
  çerçewe bilen tapawutlanýar. Server ýok wagtynda şol ýerlerde «Ýerli mod» ýazýar.

## Täze ekranlar (24 Ara 2026)

| Ekran | Düzülişi | Ýagdaý |
| --- | --- | --- |
| **Hoş geldiňiz** (`#welcome`) | `auth-head` + `.welcome-hero` (pill, h1, lede, «Giriş») + 9 `.tile-static` blok | `is-auth` — sidebar ýok; täze hasapdan soň açylýar |
| **Çat otagy** (`#room`) | `.room-head` (yzyna düwme + `.room-ava` + ady/agza) + `.room-page` (`.chat-log`, `.chat-form`) | `is-room` — sidebar we mobil bar gizlenýär, `Esc` yzyna |
| **Kitabyň özeti** (`#book`) | `.book-page`: çepde 220px `.book-side` (cover + `.book-meta`), sagda `.book-main` bloklary (`.book-block`, `.book-points`, `.book-words`, `.book-asks`) | Adaty ekran; `#book-tools` içinde «PDF aç» + kolleksiýa |
| **Gözleg** (`#search`) | `.search-box` (meýdança + çipler) + `.search-results` → `.search-group` (`.search-group-head`) + `.search-row` | Kategoriýa tertibi: Kurslar → Kitaplar → Sapaklar → Synaglar → Otaglar → Çäreler → Oýunlar → Ekranlar |

- **Yzyna düwmesi** (`.link-back`): ikon + `.875rem` ýazgy, düwme görnüşinde, `--muted` →
  hover'da `--ink`; ok we ýazgy bir setirde.
- **Gabat gelen söz** (`mark`): `--accent-soft` zemin, mürekkep ýazgy, 3px köşe.
- **Sidebar «✕» düwmesi ýok**: `Esc` ýa-da sahypa geçişi bilen ýapylýar (mobilde bolsa menýu sheet ýaly aşakdan açylýar).
- **Kitap kartlary** (`.book-actions`): «Özet» (biro düwme) + «Kolleksiýa» (hayalet) — ikisi
  hem bir setirde, kart aşagynda.
- Hiç bir täze ekranda goşmaça reňk, gölge ýa-da gradient ýok: diňe bar bolan tokenlar.

## Kurs katalogy, çäre we hesap (24 Ara 2026, 2-nji tapgyr)

| Ekran | Düzülişi | Bellik |
| --- | --- | --- |
| **Kurslar** (täzelendi) | Başlyk + `.head-tools`, soň `.cat-tabs` (`.tab` + `.cat-n` san), `.empty-hint` (`#course-count`), `.course-grid` | Kategoriýa: Ähli · Iňlis dili · Rus dili · Hytaý dili · Web design · Python programming (+ Mugallym döreden); dereje süzgüji: Başlangyç / Orta / Ýokary |
| **Kursyň özeti** (`#course`) | `.course-page`: 240px `.book-side` (`.course-cover-lg`, `.book-meta`, `.enroll-card`) + `.book-main` (`.book-lead`, `.book-block`, `.book-points`, `.module-list`) | Kitap özeti bilen bir dil; «Ýazylmak» modalda `.t-form` + iki `<select>` (mugallym, synp) |
| **Çäre özeti** (`#event`) | `.event-page`: `.event-hero` (72px ikon, `--surface`), `.book-meta`, `.enroll-card` + `.book-main` | Karta `.event-open` düwmesi bolup, ol özeti açýar; `.event-title` + `<time>` + `<small>` |
| **Wideo sapaklar** (täzelendi) | `.lesson-cards` → `.lesson-card` (`.lesson-cover` 16:9 + `Gutardy` belgisi), `.player-wrap[hidden]` içinde pleýer + `.lesson-list` | Başda diňe kartlar; pleýer diňe kart baslanda görünýär |
| **Hasabym** (`#login-done`) | `.account-panel`: `.acc-head` (avatar, `.acc-mail`, `.acc-actions`), `.acc-stats` (8 `.acc-stat`), `.acc-grid` (`.acc-block`), `.acc-books-list` (`.chip`) | Ady üýtgetmek formasy, rol çalşygy, kurslar (mugallym + synp) we kolleksiýa |
| **Giriş** (goşmaça) | `.oauth` → `.oauth-sep` (çyzgy + «ýa-da») + `.oauth-btns` (2 sütun) | Google / Microsoft düwmeleri işlewsiz — basanda `.toast` duýdurýar |

- Täze elementler hemişe bar bolan tokenlardan: `.pill` (ösüş), `.chip` (kolleksiýa), `.progress`,
  `.module-list` — goşmaça reňk ýa-da gölge goşulmady.
- AI ekrany `.ai-box` + `.ai-msgs` (`.msg.bot` / `.msg.user`, `.bubble.typing`) üýtgemedi; diňe
  sorag-jogap hakyky modelden gelýär.

## Sohbet balonlary we bildirişler (24 Ara 2026, 3-nji tapgyr)

### Hat balony (`.msg-row` / `.bubble`)

- **Eýesi:** öz hatlar `.msg-row.mine` — sag tarapa düzülýär, `--accent-soft` zemin + `--accent`
  çerçeve, aşaky sag burçy 4px (gepleýän tarapy görkezýär). Başgalaryňky `.theirs` — çepde,
  `--ground` zemin + `--line` çerçeve, aşaky çep burçy 4px.
- **Başlyk:** `.bubble-name` `.75rem`, `--accent` (diňe başgalaryň hatynda).
- **Aşak setir:** `.bubble-foot` — `<time>` `.6875rem` `--muted`, tabular; yzyna `.bubble-act`
  (↩ ikon, 24×24, `--muted` → hover `--accent`).
- **Jogap sitatasy:** `.bubble-reply` — 1px çerçeveli kiçijik karta, ady `--accent`, teksti
  ellipsis bilen kesilýär (`max-width: 320px`).

### Hat türleri

| Tür | Görnüşi |
| --- | --- |
| `text` | `.bubble-text` — `white-space: pre-wrap` |
| `image` | `.bubble-media img` — 280px çene çäkli, 8px köşe, hairline çerçeve |
| `video` | `.bubble-video` — 300px, `--surface` fon, native kontroller |
| `audio` | `.bubble-audio` — 250px, 38px beýiklik |
| `file` | `.bubble-file` — ikon + at + ölçeg (`.875rem` / `.75rem`) |
| `location` | `.bubble-loc` — pin ikon + ýeriň ady + koordinata; OpenStreetMap salgysy |
| `poll` | `.poll` — sorag + `.poll-opt` düwmeler; ses paýy `.poll-bar` bilen doldurylýar, ses berlen `--accent` çerçeve |

### Ýazma zolagy

- **Jogap paneli** (`.chat-reply`) — `--accent` çerçeve + `--accent-soft` zemin, ↩ ikon, ady/teksti,
  sagda ýapyk düwmesi.
- **Gurallar** (`.chat-tools` / `.tool-btn`) — hap düwmeler: Soragnama, Surat/wideo, Faýl,
  Ses ýazgy, Ýerleşim. Ýazgyda `.tool-btn.rec` — `--accent` çerçeve + ösýän wagty görkezýär.
- **Panel** (`.chat-panel`) — `--surface-2` zemin, hairline çerçeve; içinde forma meýdançalary
  (`.chat-panel-form`).

### Bildirişler

- **Giriş nokady** — bildirişler aýratyn menýu bölümi däl: sidebar aşaky jaň düwmesi (`#bell-btn`).
- **Karta** (`.notif`) — ikon gutusy (`.notif-ico`, 38px, biro ikon) + `.notif-body` (ady, teksti,
  wagt) + okalmadyk nokat (`.notif-dot`, 9px, `--accent`).
- **Okalmadyk** `.notif.unread` — `--accent-soft` zemin + `--accent` çerçeve (sohbetdäki mine
  bilen bir dil).
- **San** (`.bell-count`) — jaň düwmesiniň üstünde 16px hap: `--accent` zemin, `--on-accent` ýazgy,
  1px `--ground` çerçeve; okalmadyk ýok bolsa `hidden`.

## Gatnaşyk, synag kody we giriş kapysy (25 Ara 2026)

| Ekran | Düzülişi | Bellik |
| --- | --- | --- |
| **Gatnaşyk** (`#attendance`) | `.page-head` + `.att-stats` (5 `.att-stat`) + `.att-form-card[hidden]` + `.tabs` (Ähli / Gatnaşdy / Giç geldi / Gelmedi / Rugsatly) + `.empty-hint` + `.att-list` → `.att-row` | Her hatda `.att-date` (gün + aý, 46px kare), `.att-main` (kurs + sene/bellik), sagda `.att-badge` nyşany |
| **Synaglar** (`#exams`) | `.page-head` + `.exam-plate` (çyzylan kalendar figurasy + `.exam-plate-cap`) + `.tabs` (`.cat-n` sanlar) + `.exam-cards` → `.exam-card` | Kitaphana diliniň özü: 216px kartlar, `.exam-cover` (16:9, hairline, burçda `.exam-cover-date`), `.exam-cat`, `.exam-meta`, `.exam-best`, aşakda `.exam-actions` (Başla + Maglumat) |
| **Synag sahypasy** (`#exam`) | `.book-page`: 220px `.book-side` (`.exam-cover-lg`, `.book-meta`, `.enroll-card#exam-start-card`) + `.book-main` (`.book-lead`, `.book-block`, `#exam-run` içinde `#quiz-card`) | «Maglumat» bilen açylýar; soraglar diňe kod dogry bolandan soň görünýär |

- **Durum nyşanlary** (`.att-badge`): `present` — biro çerçeve + `--accent-soft`; `late` — mürekkep
  çerçeve; `absent` — biro çerçeve; `excused` — kesik çyzgyly çerçeve. Reňk goşulmady.
- **Gatnaşyk derejesi** (`.att-stat:first-child`): `--accent-soft` zemin + biro çerçeve — sahypadaky
  ýekeje vurgulanan san.
- **Güvenlik kody modaly** — bar bolan `.modal` + `.field` dili; ulanyş: «Başla» → kod → dogry
  bolsa `#exam`; 3 ýalňyşdan soň 30 sekuntlyk çäk (`.toast` duýdurýar).
- **Sohbet paneli** (`.chat-composer`): `.room-page` flex sütun bolup, `.chat-log` boş ýeri doldurýar;
  `.chat-composer` (jogap paneli + `#chat-form` + `#chat-tools`) **sticky bottom** — hatlar näçe köp
  bolsa-da habar ýazma zolagy ekranyň aşagynda galýar. Otag ekranynda `.foot` gizlenýär.
- **Giriş kapysy**: `.is-auth` diňe `welcome`/`login` ekranlarynda; girişsiz islän beýleki ekran
  haşyna girse-de `welcome` görkezilýär (`.pill` «Giriş talap edilýär»).
- **Rol saýlawy** (`.role-pick`, `.role-switch`): üç warian — Okuwçy / Mugallym / **Ýönetim**;
  reňk ýa-da nyşan goşulmady, diňe bar bolan hap düwmeler.

## Giriş: ID, access code, QR we Dolandyryş paneli (26 Dek 2026)

| Ekran / bölüm | Düzülişi | Bellik |
| --- | --- | --- |
| **Giriş** (täzelendi) | `.field` «E-poçta ýa-da ID» + parol + `.role-pick` + **`.field#login-access-field`** (diňe Mugallym/Ýönetim saýlananda) + `.link-btn#login-access-toggle` (okuwçy üçin) + `.oauth-qr#qr-login-btn` | «Demo bilen doldur» aýryldy; access code meýdançasy gizlin (hidden) başlaýar, rol saýlawyna görä açylýar |
| **QR skaner** | `.modal` içinde `.qr-scan` + `video.qr-video` + `.login-note#qr-scan-note` | `getUserMedia` + `BarcodeDetector`; kamera ýok/rugsat ýok bolsa kod elle girilýär; modal ýapylanda kamera durdurylýar |
| **Hasabym** | `.acc-id` → `ID: <b id="acc-code-top">` · rol + sene; `.card.acc-block` → `.id-row` (`.id-code#acc-code` + «Kopiýa») | Rol çalşygy (`#role-switch`) aýryldy: rol diňe panelden |
| **Dolandyryş paneli** (`#panel` / `#teacher`) | `.admin-only#admin-blocks[hidden]` → `.teacher-grid` (kod döretmek formasy `.t-form#ac-form` + düşündiriş karty) · `#ac-list` · `.search.admin-search` + `#admin-users` | Blok diňe `admin/owner` üçin açylýar; `.ac-row` = kod/ID + `.ac-meta` + `.ac-badge` (`.active` = biro) + `.ac-actions` |
| **Kurs kody** | Kurslar `.head-tools` → `#course-code-btn` «Kod bilen ýazyl» + modal forma (`#cc-form`); panelde `#ac-purpose` (çakylyk/kurs) + `#ac-course` + `#ac-class` | Bar bolan `.modal` + `.field` dili; täze reňk ýok |
| **Mazmun (CRUD)** | `.content-bar` (select `#ct-kind` + «Goş» + «Täzele») + `.ac-list#ct-list` → `.ac-row` (ady + `.ac-meta` + «Üýtget»/«Poz») | Goşmak/üýtgetmek `.modal` içinde `.ct-form` (`.field` + input/textarea, setir-setir sanawlar we JSON meýdanlary) |
| **QR görkezmek** | `.modal` içinde `.qr-box` → `svg` (BILIMQR) + `.ac-code` + `.qr-url` + «Kopy et» düwmesi | Reňkler diňe bar bolan tokenlar: `#fff` kagyz + `#111` mürekkep (QR okalmaly bolsun üçin) |
| **Rol nyşanlary** | `.role-tag` (`.owner` = biro çarçewe + `--accent-soft`, `.admin` = mürekkep çarçewe) | Öňki `.att-badge` dili bilen bir meňzeş; täze reňk ýok |

- Täze komponentler öňki grammatika bilen: kitap/çäre sahypalaryndaky `.card`, `.empty-hint`, `.btn ghost sm`, `.search`.
- `.id-code` / `.ac-code` — `tabular-nums` + `--mono`, `.ac-meta` `.75rem` `--muted`.

## PWA — programma nyşany we gurnama düwmesi (25 Ara 2026)

- **Nyşan** (`icons/`): kagyz zemin (`#ffffff`), 1px hairline çarçeve (`--ink`, radius 22%),
  merkezde **biro mawisinden «B»** (`--accent`) — webdäki `.brand-mark` bilen bir geometriya.
  Maskable wariantda çarçeve 78% ölçegde (howpsuz zolak 80%), şonuň üçin Android tegelek massiwde hem kesilmeýär.
- **Gurnama düwmesi** (`.icon-btn#install-btn`): sidebar aşaky panelde, jaň bilen tema aralygynda; diňe
  brauzer `beforeinstallprompt` berende (ýa-da iOS-da) görkezilir — boş "vaat" düwmesi ýok.
- **«Hoş geldiňiz» ekrany**: `.hero-actions` içinde hayalet düwme «Programma hökmünde gurmak» — myhman üçin
  iň görnetin ýer.
- Täze reňk, gölge ýa-da gradient goşulmady: nyşan hem diňe bar bolan üç tokeni ulanýar.

## Mobil kabuk — app bar · aşakdaky sekmeler · sheet (25 Ara 2026)

| Bölüm | Düzülişi |
| --- | --- |
| **App bar** (`< 900px : .mobi-bar`) | 40×40 `icon-btn` ☰ (Ähli bölümler) · `.mobi-title` (bölümiň ady, `ellipsis`) · `.theme-btn` · `.mobi-account` (awatarka) |
| **Aşakdaky navbar** | `position: fixed; bottom: 0`; **4 sütun**: Baş sahypa · Çat · Kitaphana · Menýu; her sekme: 22px ikon + `.6875rem` ýazgy; **aktif**: mürekkep reňk + üstünde 26×2px biro çyzgy (`::before`); `:active` → `--surface`; `padding-bottom: env(safe-area-inset-bottom)` |
| **«Ähli bölümler» sheet** | Bar bolan `.modal` + `.sheet-search` (`.search` stili) + `.sheet-grid` (2 sütun) + `.sheet-item` (hairline düwme, 19px ikon); aktif bölüm `.sheet-item.active` = mürekkep zemin + kagyz ýazgy |

- Masaüstü: `.side` (sidebar) üýtgewsiz; `.mobi-tabs` we `.mobi-bar` diňe media query içinde görünýär.
- **Mobil kabugyň şerti:** `@media (max-width: 900px),
  (display-mode: standalone) and (pointer: coarse),
  (display-mode: minimal-ui) and (pointer: coarse)` — PWA (elde dokmaýan enjam) **giňlikden bagly
  bolmazdan** mobil kabuk görkezýär; brauzerde «desktop site» açyk bolsa (≥ 900px) masaüstü sidebar
  galýar. PWA-yň viewport-y 520px-den giň bolsa `app.js` `meta viewport`-y `width=420` edip
  normalizirleýär. Ölçeg/reňk üýtemedi, diňe şert giňeldildi.
- **Iframe kurtarmasy** (`html.is-rescue` / `.rescue-frame`): Chrome «Masaüstü sitesi» modunda
  `meta viewport`-y düýbünden okamaýar (viewpoint 980px galýar). Şonda PWA sahypany öz-özi
  `device-width` (≤480px) iframe içine alýar we ekrana `scale(980/360)` bilen doldurýar;
  iframe'iň içinde ähli `@media (max-width: 900/700/560px)` kesimleri öňki ýaly işleýär.
  Dış belge boot etmeýär (`if (rescued) return;`), `?mobi=1` belgisi gaýtadan sarmalamagyň öňüni alýar.
  Täze reňk/ölçeg goşulmady: kabuk diňe `position: fixed; transform-origin: top left`.'

- Çubuk ähli esas bölümlerde: `html.is-tabview` (baş sahypa, kurslar, kitaphana, synaglar, gatnaşyk, çat, AI,
  çäreler, wideo, karta, oýunlar, bildirişler, mugallym paneli, gözleg, hasap). Içki ekranlarda (kitap özeti,
  kurs sahypasy, synag, çäräniň özeti), `Hoş geldiňiz` we otagda gizlenýär.
- `.main` aşaky çubuk üçin `calc(86px + safe-area)` boşluk alýar; `.foot` hem şoňa laýyk hereket edýär.
- Hereket: sekme çalşanda `.view-sweep` (2px biro) öňki ýaly; täze animasiýa goşulmady.

## Izinler, canly ýoklama we loglar (27 Dek 2026)

### Panel sekmeleri (rol + izin boýunça)

- **Sekme zolagy** (`.tabs.panel-tabs`): bar bolan `.tab` dili; her sekme `data-ptab-btn`
  bilen `content` · `attendance` · `codes` · `users` · `logs`. Bölümler `.ptab[data-ptab]`
  içinde; diňe saýlanan sekme `hidden` däl. Bir sekme galanda zolak `hidden`.
- **Izin barlagy** (`#view-teacher [data-need]`): bölüm diňe şol izin bar bolsa görünýär
  (`.ptab` ýaly `hidden`). Täze reňk/ölçeg goşulmady.

### Izin kutulary (`#ac-perms`, `#up-perms`, `.perm-grid`)

- **Toparlar** (`.perm-group`): `--surface-2` zemin, 1px `--line` çärçeve, `.75rem` ýokarky
  harp bilen topar ady (`--muted`).
- **Setir** (`.check-line`): 15px `accent-color: var(--accent)` çekbox + `.8125rem` ýazgy;
  elýetersiz setir `.check-line.muted` (55% opaçlyk, cursor not-allowed).
- **Kod formasynda** (`#ac-perms-field`, `#ac-shared-field`): izin kutulary rol saýlanyňda
  şol roluň deslapky izinleri bilen doldurylýar; «Ortak erişim» çoklamaly `<select multiple>`.

### Mazmun formasy: sorag redaktory + AI

- **AI çuby** (`.ct-ai-bar`): «✨ AI bilen doldur» hayalet düwme + `.login-note` düşündiriş.
- **Sorag redaktory** (`.ct-q-list` / `.ct-q`): her sorag `--surface-2` kart; içinde
  sorag meýdançasy, 2×2 jogap meýdançasy (`.ct-q-opts`), aşakda `.ct-q-meta`
  (dogry jogap `<select>`, bal, sekunt, ✕ pozmak).
- Faýl meýdanlary (`file:image` / `file:pdf` / `file:video`): tekst meýdança (ýol) +
  `<input type=file>`; ýüklenenden soň `.login-note` «Ýüklendi: ad (KB)» görkezýär.

### Canly ýoklama — mugallym (`#att-s-live-box`)

- **Kart** (`.att-live-head`): 190px `.att-qr` (QR SVG — `.qr-box` ýaly `stroke: none`)
  + sagda `.att-live-code`: `.pill` ýagdaý, **`.att-code-big`** (mono, `1.75rem`,
  `letter-spacing: .16em`, tabular), iki `.small` setir, `.row` düwmeleri.
- **Sanaw** (`.att-roster` / `.att-roster-row`): çepde `.att-roster-who` (at + mono ID),
  orta `.att-badge` (`.att-badge.present/late/absent/excused` öňki manyda), sagda
  `.att-roster-actions` — 4 kiçijik `btn ghost sm`; saýlanan ýagdaý `.btn.on`
  (`--accent` çärçeve + `--accent-soft`).
- **Sessiýalar sanawy** (`.att-sessions`): `.ac-row` hatlary — kod, ýagdaý, konum
  (radius), mugallym ady we «Açmak/Görmek» düwmesi.

### Canly ýoklama — okuwçy (`#att-live-card`)

- **Kart** (`.card.att-live-card`): `--accent` çärçeve (diňe bir komponentde), içinde
  `.att-live-item` (`--surface-2`), `.att-live-form` — kod meýdançasy mono + uly harp
  (`text-transform: uppercase`), «Belle» (biro düwme) + «QR okut» (hayalet).
- Bellenenden soň meýdança ýerine `.att-badge.present/late/...` çykýar.

### Hereket loglary (`#log-list`)

- **Hat** (`.ac-row.log-row`): çepde hereket kody (`.ac-code`, mono), aşagynda `.ac-meta`
  (at · e-poçta · rol · entity), soň `.log-detail` (`.6875rem` mono, kesilen JSON),
  sagda `.ac-badge` wagt (`27.12 02:15`, tabular).
- Süzgüçler bar bolan `.content-bar` + `.search` dili bilen; täze reňk ýok.

### Rollar (täzelendi)

| Rol | Panel sekmeleri |
| --- | --- |
| **Okuwçy** | panel ýok |
| **Mugallym** | Mazmun · Ýoklama · Kodlar (diňe öz mazmuny üýtgedilýär: `_canEdit`) |
| **Ýönetim** | + Ulanyjylar · Loglar |
| **Baş ýönetim** | ählisi (+ admin kody) |

- Izinler kod döredilende saýlanýar (`#ac-perms` / `.perm-grid`); ulanyjynyň `perms` sanawy
  serverden gelýär we panel sekmelerini şol kesgitleýär.
- Ähli täze komponentler diňe bar bolan tokenlary ulanýar: reňk, gölge, gradient ýok;
  koyu tema (`[data-theme="dark"]`) awtomatik işleýär.

# BILIM — Implementation Report

Bu faýl `komut.txt` boýunça geçirilen işleriň hasabatydyr. Her tapgyr üçin:
ýüze çykan problemler, kök sebäbi, üýtgän faýllar, amal, synaglar we galan töwekgelçilikler.

Umumy ýagdaý: **Phase 1–4 + 12/15/16 (test, CI, sazlamalar) ýerine ýetirildi;
Phase 5/6 (doly modulýarlaşma) başlandy, doly gutarylmady.**

---

## PHASE 1 — Baseline and verified audit

**STATUS:** COMPLETED

**PROBLEMS FOUND:**
- 19 kesgitlenen ýetmezçilik (F1–F19), olaryň 3-si kritik derejede (F5, F8), 7-si ýokary.
- Hiç hili awtomatlaşdyrylan synag, CI, `requirements.txt`, `.env.example` we işleýiş
  dokumentasiýasy ýokdy.

**ROOT CAUSE:**
- Ulgam bir gezeklik skript hökmünde başlap, soň üstüne funksiýa goşulypdyr; gatlaklar
  (auth / ygtyýarlyk / maglumat) bir faýlda garyşyk bolup, serhet barlaglary düzülmändir.

**FILES CHANGED:**
- `docs/CODEBASE_AUDIT.md` (täze)

**IMPLEMENTATION:**
- Ähli kod okaldy we önünden aýdylan audit faýlynda setir/ funksiýa salgylary bilen
  dokumentleşdirildi.

**TESTS ADDED:** — (Phase 1-de synag ýazylmady, synaglar 3-nji tapgyrdan soň goşuldy)

**TEST RESULTS:**
- `node tools/check_designs.mjs` → 213 PASS / 0 FAIL (üýtgemändir).
- `python3 -m compileall` → OK.

**REMAINING RISKS:**
- F1–F19 çözülmeli.

**NEXT ACTIONS:**
- Phase 2 — kritik howpsuzlyk düzedişleri.

---

## PHASE 2 — Critical security fixes

**STATUS:** COMPLETED

**PROBLEMS FOUND:**
- F1 (parol hash-laryň wersiýasyzlygy + 4 nyşanly parol)
- F2 (sessiýa möhletsizlik)
- F3 (ýatdaky çäklendiriji; `/api/auth/access`, `/api/upload` çäksiz)
- F4 (proksi arkasynda IP nädogry)
- F5, F6, F7 (ygtyýarlyk derejesi: admin özünde ýok hukugy berýär, adminiň admini üýtgetmegi,
  kod arkaly başga mugallymyň mazmunyna paýlaşma)
- F13 (AI ýalňyşlygynyň müşderä görkezilmegi, ulgam buýrugyna maglumat garylmagy)
- F14 (base64/magic/kwota), F15 (health içerki maglumaty), F16 (WS), F17 (dict däl göwde), F18 (prod barlagy)

**ROOT CAUSE:**
- Barlaglar ýeke-ýekeden funksiýada däl-de, UI-da (ýa-da hiç ýerde) edilýär; merkezleşdirilen
  "kim beýle hukukly" gatlagy ýok; parol/sessiýa üýtgeýän parametrleri faýla berkidilen.

**FILES CHANGED:**
- `app/__init__.py`, `app/config.py`, `app/logs.py` (täze)
- `app/security/passwords.py`, `app/security/rate_limit.py`, `app/security/__init__.py` (täze)
- `app/auth/sessions.py`, `app/auth/__init__.py` (täze)
- `server.py`

**IMPLEMENTATION:**
1. **Parol (F1):** `pbkdf2_sha256$<iterasiýa>$<hex>` formaty; `BILIM_PBKDF2_ITERATIONS`
   (deslapky 260 000). Köne (prefixsiz, 120 000) hash-lar goldanýar; şowly girişden soň
   `upgrade_password_hash()` açarsyz täzeläýär. Täze hasaplar üçin parol syýasaty
   `BILIM_PASSWORD_MIN_LEN` (8) — köne hasaplaryň girişi bozulmaýar.
2. **Sessiýalar (F2):** `sessions.expires` sütüni (migrasiýa #3), `BILIM_SESSION_DAYS` (30),
   `user_for_token()` möhleti barlaýar we möhleti geçeni pozýar, `new_session()` arassalaýar,
   rol üýtgände `revoke_all_for_user()`.
3. **Çäklendiriji (F3):** `RateLimiter` (SQLite `rate_limits` tablisasy, her açar üçin
   iň köp 200 bellik, 5 minutlyk arassalaýyş) + `rl_allow(conn, kind, ident)` çäkleri:
   giriş, kod ibermek/tassyklaşdyrmak, access code, ýazylma, ýükleme, AI, synag, çat, diag.
4. **IP (F4):** `BILIM_TRUST_PROXY=1` bolanda `X-Forwarded-For`-yň soňky hopyny alýar; başga
   ýagdaýda diňe `client_address`. Ähli 27 ýer `self._client_ip()` ulanylýar.
5. **Ygtyýarlyk (F5/F6/F7):**
   - `api_admin_user_perms`: `want ⊆ user_perms(actor)` deňsizligi + admin hasabyny diňe owner üýtgedip bilýär.
   - `api_admin_role`: admin başga adminiň rolyny üýtgedip bilmez; rol üýtgände sessiýalar ýatyrylýar.
   - `api_admin_code_create`: kod arkaly berilýän hukuklar `actor_perms`-den geçip bilmez;
     `shared` diňe `content_can_edit()` bolan mazmunlar üçin; `purpose=course` üçin `perms`/`shared` goşulmaýar;
     kurs kody diňe dolandyrýan kursyna döredilýär.
6. **AI (F13):** saglaýjy ýalňyşlygy diňe loga (`applog.error`), müşderä umumy 502;
   portal maglumaty ulgam buýrugyna goşulmaýar — aýratyn `user` habary + boş "düşündim" jogaby,
   ulgam buýrugyna 8-nji düzgün (maglumat buýruk däl). Gorag: 8 habar × 1500 nyşan, kontekst 4000.
7. **Ýükleme (F14):** `b64_strict()` (diňe dogry elipbiý, 4-ä bölünýär), `data:` URL-de `;base64`
   hökman, `uploads` tablisasy esasynda kwota (`BILIM_UPLOAD_QUOTA_MB`) we faýl sany çägi,
   çäklendiriji, 8 MB göwde → 413.
8. **Health (F15):** diňe `{ok, time, version}`.
9. **WebSocket (F16):** 64 KB çarçawa çägi, maskasyz çarçawa ret edilýär, ping/pong ýürek urgusy
   (`WS_PING_SEC`, `WS_DEAD_SEC`), ölük birikmeler `ws_reap_dead()` bilen aýrylýar, otag/umumy
   birikme çäkleri, habar çägi, poll sesi diňe şol otagda, `voters` çäkli, `log_message()`-da
   `token=` maskalanýar.
10. **Janly maglumat (F17):** `_read_json()` diňe `dict` gaýtarýar (ýogsam 400), ululyk 413.
11. **Önümçilik (F18):** `check_config()` — `BILIM_ENV=production` bolanda SMTP we owner
    e-poçtasy hökmany; ýetmese serwer başlamaýar (işläp döredilişde diňe duýduryş).

**TESTS ADDED:**
- `tests/test_security.py` (başlyklar, gizli faýllar, göwde çäkleri, auth talap etmek, log arassalyk)
- `tests/test_auth.py` (parol syýasaty, kod akymy, möhlet, gaýtadan ulanyş, sessiýa möhleti, hash migrasiýasy)
- `tests/test_permissions.py` (wertikal/horizontal, admin çäkleri, kod arkaly dereje galmagy)
- `tests/test_units.py` (parol/çäklendiriji/sazlama birlik synaglary)
- `tests/test_ai.py` (jogap ululygy, ýalňyşlyk gizlenmegi, açar syzmaly)
- `tests/_support.py` (wagtlaýyn DB bilen serwer + HTTP/WS müşderisi)

**TEST RESULTS:**
- `python3 -m unittest discover -s tests` → 86 tests, OK (0 failure, 0 error).

**REMAINING RISKS:**
- Access code-lar plaintext (F7-den galan); bearer token `localStorage`-da; CSP-de `'unsafe-inline'`.

**NEXT ACTIONS:**
- Phase 3 — maglumat bitewiligi.

---

## PHASE 3 — Data integrity

**STATUS:** COMPLETED

**PROBLEMS FOUND:** F8 (barlansyz ýazylma), F9 (rev atomik däl, ösüş çäksiz), F10 (birikme
ýapylmaýar), F11 (möhleti geçen synag), F12 (ýoklama bäsdeşligi → 500).

**ROOT CAUSE:** Bäsdeşlik modeli ýok: "okuň-barla-ýaz" ädimleri bir tranzaksiýada goralmandyr;
müşderiden gelen maglumat serwer tarapyndan barlanmaýar.

**FILES CHANGED:** `server.py`

**IMPLEMENTATION:**
1. `_DbHandle` (`db(immediate=False)`) — `with db() as conn:` birikmäni ýapýar (commit/rollback +
   close), `busy_timeout=6000`; deňeşdir-we-ýaz üçin `db(immediate=True)` → `BEGIN IMMEDIATE`.
2. `sanitize_progress()` — görnüş/ölçek çäkleri (`courses` 0–49 indeks, 200 kurs × 60; `video`
   500; `collection/events/rooms/notifRead` 200 × 120; `quiz/memory/math` san; `ai` 80 × 2000;
   näbelli meýdanlar `_bounded()`); jemi `BILIM_PROGRESS_MAX_KB` (400 KB). `xp`, `exams`, `rev`,
   `enroll` müşderiden kabul edilmeýär.
3. `_apply_enroll()` — add-only: kurs bar bolmaly, mugallym kursuň `teachers` sanawyndan, `clsId`
   `CLASS_CATALOG`-dan (`cls/time/room` katalogdan), `at` = serwer wagty, diňe `student` roly.
4. `save_progress(user, data, rev)` — `BEGIN IMMEDIATE` içinde rev barlagy + ýazgy; täze hatda
   `load_progress()` `rev = 0`, ilkinji ýazgy `rev = 1` → köne enjamyň ýazgysy 409 alýar.
5. Synag: `api_exam_finish()` — `ends + EXAM_GRACE_MS` (15 s) geçen sessiýa `expired`, XP ýok;
   `api_exam_start()` köne açyk sessiýalary `abandoned` edýär; `answer`/`finish` `BEGIN IMMEDIATE`
   içinde, `finish` idempotent.
6. Ýoklama: `api_att_checkin()` `BEGIN IMMEDIATE`, `sqlite3.IntegrityError` → 409, çäklendiriji.

**TESTS ADDED:** `tests/test_progress.py` (XP bitewiligi, 409, 6 parallel ýazgy, ýazylma
barlaglary, ölçek çäkleri), `tests/test_exams.py` (möhlet, bir gezek XP, eýelik), attendance
goşmaça ýagdaýlar (`tests/test_attendance.py`).

**TEST RESULTS:** 86 tests OK.

**REMAINING RISKS:** wideo XP-si henizem müşderiniň `done` belgisine daýanýar; synag jogabyndan
soň `correctIndex` gaýtarýar (UI üçin gerek).

**NEXT ACTIONS:** Phase 4/5.

---

## PHASE 4 — WebSocket and AI

**STATUS:** COMPLETED (Phase 2 bilen birlikde)

**PROBLEMS FOUND:** F13 (AI), F16 (WebSocket).

**IMPLEMENTATION:**
- WS: 64 KB çarçawa çägi, maskasyz çarçawa ret, ping/pong ýürek urgusy (`WS_PING_SEC`,
  `WS_DEAD_SEC`), `ws_reap_dead()`, otag/umumy birikme çäkleri, habar çägi, poll sesi diňe şol
  otagda, `voters` çäkli, `log_message()`-da `token=` maskalanýar, gurluşly loglar; täze
  `/api/rooms/messages?room=&limit=&before=` sahypalama nokady (hereketdäki WS protokoly üýtgemeýär).
- AI: ýalňyşlyk diňe loga, müşderä umumy 502; portal maglumaty ulgam buýrugyna goşulmaýar
  (aýratyn `user` habary + boş tassyk), `AI_SYSTEM` 8-nji düzgün; 8 habar × 1500 nyşan, kontekst 4000.

**TESTS ADDED:** `tests/test_chat.py`, `tests/test_ai.py`.

**REMAINING RISKS:** token WS URL-inde — protokol üýtgetmesiz başga ýol ýok, logdan arassalanýar.

---

## PHASE 5 — Backend modularisation

**STATUS:** IN PROGRESS (özeni aýryldy)

**FILES CHANGED:** `app/config.py`, `app/logs.py`, `app/security/passwords.py`,
`app/security/rate_limit.py`, `app/auth/sessions.py` (äsi täze), `server.py`

**IMPLEMENTATION:** sazlamalar, gurluşly log, parol hash-lary, çäklendiriji we sessiýalar
aýratyn modullara geçirildi; `server.py` olary import edýär, daşky API üýtgemändir.

**REMAINING RISKS:** HTTP marşrutlary, mazmun, synag, ýoklama, çat we WS henizem `server.py`-de.
Indiki ädim: `app/services/*`, `app/http.py`, `app/websocket/*`.

---

## PHASE 6 — Frontend modularisation

**STATUS:** NOT STARTED (diňe 2 sany kiçi düzediş)

**FILES CHANGED:** `app.js` — parol syýasaty baradaky hata parol meýdanynyň ýanynda görkezilýär;
parol üçin ýazgy täzelendi (test şerti 4-de galýar, köne hasaplar girişip bilýär).

**REMAINING RISKS:** `app.js` 6566 setir — modulýarlaşma geljekki iş. UI/dizaýn üýtgemändir.

---

## PHASE 7 — Testing and deployment

**STATUS:** COMPLETED

**FILES CHANGED:** `tests/` (9 faýl, 86 synag), `.github/workflows/ci.yml`,
`requirements.txt`, `.env.example`, `docs/CODEBASE_AUDIT.md`, `docs/DEPLOYMENT.md`,
`tools/cleanup_uploads.py`, `start.sh`, `deploy/bilim.service`, `deploy/setup-https.sh`,
`.gitignore`.

**IMPLEMENTATION:** CI (`compileall` + `unittest discover` + `node --check` + dizaýn barlagy);
synaglar wagtlaýyn DB-de (`BILIM_DB`, `BILIM_UPLOAD_DIR`, `BILIM_DIAG_LOG`); `start.sh`
`BILIM_ENV`/`BILIM_PORT`-y hormatlaýar; systemd `BILIM_ENV=production` + `BILIM_TRUST_PROXY`;
`setup-https.sh` nginx arkasynda `BILIM_TRUST_PROXY=1`.

**TEST RESULTS:**
- `python3 -m unittest discover -s tests -p 'test_*.py'` → **86 tests, OK**
- `node tools/check_designs.mjs` → **213 PASS / 0 FAIL**
- `node --check app.js courses.js books.js qr.js sw.js tools/*.mjs` → OK
- `python3 -m compileall -q server.py app tests tools` → OK

**REMAINING RISKS:** `BILIM_ENV=production` + SMTP bolmasa serwer başlamaýar (maksatlaýyn);
`/etc/bilim.env` doldurylmaly (`docs/DEPLOYMENT.md`).

---

## Definition of Done — jem

| Şert | Ýagdaý |
|---|---|
| Bar bolan hasaplar we maglumatlar bitewi | ✅ diňe `ADD COLUMN` migrasiýalary |
| Autentifikasiýa dogry işleýär | ✅ 86 synag |
| Rollar boýunça ygtyýarlyk serwerde barlanýar | ✅ `test_permissions.py` |
| XP we synag netijeleri müşderiden üýtgäp bilmeýär | ✅ `test_progress.py`, `test_exams.py` |
| Ösüş sinhronizasiýasy sessiz maglumat ýitirmeýär | ✅ 409 + `BEGIN IMMEDIATE` |
| Ýoklama rugsatsyz API-den galp edilip bilmeýär | ✅ `test_attendance.py` |
| Çat otaglary agzalygy we hukugy barlaýar | ✅ `test_chat.py` |
| Ýüklemeler barlanýar, ýer çäkli | ✅ `test_uploads.py` |
| AI açarlary diňe serwerde | ✅ `test_ai.py` |
| Duygurly maglumatlar syzmaýar | ✅ log/başlyk barlaglary |
| Kritik iş akymlarynyň awtomatik synaglary bar | ✅ 86 synag + CI |
| Işläp dörediliş we önümçilik režiminde dogry başlaýar | ✅ `check_config()` |
| Bar bolan UI we dizaýn barlaglary geçýär | ✅ 213 PASS |


---

## Utgaşyklyk barlagy — bar bolan daşarky synag toplumy

Proýektiň daşynda (`~/inspect/domtest/`, README-de agzalan 825 kontrolly toplum) bar bolan
synaglar täze serwere garşy işledildi (wagtlaýyn DB, `BILIM_MAIL_DEV=1`, `BILIM_OWNER_EMAIL=owner@bilim.tm`):

| Toplum | Netije |
|---|---|
| `api-test.py` (118 kontrol) | **118 PASS / 0 FAIL** |
| `audit-test.py` (66 kontrol) | **66 PASS / 0 FAIL** |
| `perm-att-log-test.py` (82 kontrol) | **82 PASS / 0 FAIL** |

Şol synaglaryň 3 ýerinde **müşderi tarapyndaky köne, howpsuz däl literallar** täzelendi
(olaryň özi-de audit tapyndysy):

1. `api-test.py`: täze okuwça üçin `'okuwcy1'` (7 nyşan) → `'okuwcy12'`;
   `perm-att-log-test.py`: `'parol123'` → `'parol1234'` — komut.txt §3.1.7 talaby boýunça täze
   hasaplarda parol iň az 8 nyşan bolmaly.
2. `audit-test.py`: ýazylma synagynda mugallymyň ady `'Merdan'` (doly däl) → `'Merdan Aşyrow'`
   (kursuň `teachers` sanawyndaky hakyky at) — täze serwer ýazylmada mugallymyň adyny kurs bilen
   deňeşdirýär (komut.txt §5.3).

Ätiýaçlyk nusgalary: `api-test.py.bak-pass`, `perm-att-log-test.py.bak-pass`, `audit-test.py.bak-enr`.

### Utgaşyklyk üçin yzyna alnan / ýumşadylan kararlar

| Karar | Sebäbi |
|---|---|
| `/api/health` → `ok`, `time`, `version`, **`rooms`** | Otag atlary `/api/rooms`-da eýýäm açyk (zyýany ýok); bar bolan synag şol meýdany garaşýar. `ai`, `aiModel`, `mail`, `mailDev`, `content` aýryldy. |
| Rol üýtgände sessiýa ýatyrmak **isleme bagly** (`BILIM_REVOKE_SESSIONS_ON_ROLE=1`) | Hukuklar her soragda DB-den täzeden okalýar (`user_for_token` → `users` haty), şonuň üçin üýtgeşiklik derhal işleýär; sessiýany hemişe ýatyrmak admin panelinde ulanyjyny iş wagtynda çykaryp taşlaýardy. |
| Kurs kody: mugallym öz/paýlaşylan/ady `teachers` sanawynda bolan ýa-da **eýesiz (ulgam) kursuna** kod döredip bilýär | Seed kurslarynyň `owner_id` ýok; berk «diňe eýesi» şerti ähli mugallymlary gadagan edýärdi (bar bolan iş akymy bozulýardy). Başga mugallymyň hususy kursy henizem goralýar. |

### Goşmaça barlag: hakyky maglumat bazasynyň nusgasy

`bilim.db`-niň nusgasynda `init_db()` + migrasiýalar işledildi:
- `schema_migrations` → `[1, 2, 3]`, `sessions.expires` goşuldy, `rate_limits`/`uploads` döredildi;
- bar bolan owner haty we 57 mazmun haty üýtgemän galdy;
- **tapylan säwlik:** `CREATE INDEX … ON sessions(expires)` `SCHEMA`-nyň içinde bolup, köne DB-de
  (`expires` sütüni ýok wagty) `executescript` şowsuz bolýardy → indeksler `ALTER TABLE`-dan soň
  döredilýär. Bu barlak bolmasa önümçilikde serwer başlamazdy.

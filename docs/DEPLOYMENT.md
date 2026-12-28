# BILIM — Işleýiş (deployment) gollanmasy

Bu faýl gurnamak, sazlamak, ätiýaçlyk almak, HTTPS arkasyna almak, loglara seretmek we
meseleleri çözmek barada. Ähli buýruklar proýekt bukjasynyň kökünden (`~/bilim` ýa-da
`/root/bilim`) ýerine ýetirilýär.

## 1. Gurnama

Talap: **Python 3.9+** (diňe standart kitaphana), Node.js diňe dizaýn barlagy üçin.

```sh
git clone https://github.com/Turkcoder123/bilim.git bilim
cd bilim
python3 server.py            # işläp dörediliş: http://localhost:1234
./start.sh                   # şol bir zat, BILIM_ENV/BILIM_PORT bilen
./stop.sh                    # arka planda işleýän bolsa duruzmak
```

`bilim.db` ilkinji işletmede özi döredilýär (`init_db()`), `seed.json`-dan mazmun goşulýar,
`uploads/` bukjasy hem özi döredilýär.

## 2. Daşky gurşaw sazlamalary

Ähli parametrler `.env.example`-de sanalýar. Iň möhümleri:

| Üýtgeýän | Deslapky | Düşündiriş |
|---|---|---|
| `BILIM_ENV` | `development` | `production` bolanda hökmany sazlamalar barlanýar |
| `BILIM_HOST` / `BILIM_PORT` | `0.0.0.0` / `1234` | diňleýän salgy |
| `BILIM_TRUST_PROXY` | `0` | `1` — nginx arkasynda: IP `X-Forwarded-For`-dan okalýar |
| `BILIM_SMTP_*` | — | e-poçta tassyklama kody üçin SMTP |
| `BILIM_OWNER_EMAIL` | — | owner (Baş ýönetim) hasabynyň e-poçtasy |
| `BILIM_ALLOW_DIRECT_AUTH` | `0` | SMTP-siz giriş rugsady (diňe wagtlaýyn, howpsuz däl) |
| `BILIM_SESSION_DAYS` | `30` | sessiýa möhleti |
| `BILIM_PBKDF2_ITERATIONS` | `260000` | parol hash iterasiýalary (iň pes 120000) |
| `BILIM_PASSWORD_MIN_LEN` | `8` | täze hasaplar üçin iň pes parol uzynlygy |
| `BILIM_RL_IP_MAX` / `BILIM_RL_PASSWORD_MAX` | `40` / `8` | 10 minutlyk çäklendirme |
| `BILIM_UPLOAD_QUOTA_MB` | `50` | her ulanyja ýükleme kwotasy |

`.local.json` faýllary (`mail.local.json`, `ai.local.json`, `owner.local.json`) `.gitignore`-da
we git-e düşmeýär; olary diňe serwerde goýuň:

```json
// ai.local.json
{ "url": "https://api.deepseek.com/chat/completions", "model": "deepseek-chat", "key": "..." }
// mail.local.json
{ "host": "smtp.gmail.com", "port": 587, "user": "noreply@example.com", "password": "...", "from": "noreply@example.com" }
// owner.local.json
{ "owner": "owner@example.com" }
```

## 3. Önümçilik režimi

`BILIM_ENV=production` bilen serwer başlamazdan öň `check_config()` barlaýar:

1. SMTP sazlanmaly **ýa-da** `BILIM_ALLOW_DIRECT_AUTH=1` (wagtlaýyn);
2. owner e-poçtasy (`BILIM_OWNER_EMAIL` ýa-da `owner.local.json`) bolmaly.

Ýetmezçilik bar bolsa:

```
[BILIM] ERROR: SMTP sazlanmady ...
[BILIM] ERROR: Owner e-poçtasy ýok ...
Serwer başlamaýar — sazlamalary düzediň ýa-da BILIM_ENV=development goýuň.
```

Bu **maksatlaýyn**: SMTP-siz önümçilikde e-poçta tassyklamasy sessiz öçýär we täze hasaplar
barlanman döredilýär. `BILIM_ENV=development`-da bolsa diňe duýduryş ýazylýar.

Miniwal (systemd):

```sh
cp deploy/bilim.service /etc/systemd/system/bilim.service
printf 'BILIM_OWNER_EMAIL=owner@example.com\nBILIM_SMTP_USER=...\nBILIM_SMTP_PASS=...\n' \
  > /etc/bilim.env && chmod 600 /etc/bilim.env
systemctl daemon-reload && systemctl enable --now bilim
journalctl -u bilim -f          # loglar
```

## 4. HTTPS we yzky proksi (nginx)

```sh
ssh bilimvps 'bash -s -- bilim.example.com' < deploy/setup-https.sh
```

Skript programmany `127.0.0.1:1234`-e geçirýär, `BILIM_TRUST_PROXY=1` edýär, nginx + Let's
Encrypt sertifikatyny gurýar. `X-Forwarded-Proto: https` gelende serwer HSTS başlygyny hem
goşýar. **Diňe** nginx arkasynda `BILIM_TRUST_PROXY=1` goýuň — proksi bolmasa müşderi
`X-Forwarded-For`-y özi galp edip çäklendirijini aýlap biler.

## 5. Maglumat bazasy: ätiýaçlyk (backup) we dikeltmek

```sh
python3 tools/backup_db.py              # ../backup/bilim-db-YYYYmmdd-HHMMSS.sqlite
KEEP=30 python3 tools/backup_db.py      # iň soňky 30 nusga saklanýar
python3 tools/backup_db.py /mnt/usb     # başga bukja
```

`sqlite3.Connection.backup()` ulanylýar — WAL režiminde hem tutarlı.
Cron üçin: `0 3 * * * cd /root/bilim && python3 tools/backup_db.py >> backup.log 2>&1`.

Dikeltmek (serweriň durmagynda):

```sh
./stop.sh
cp bilim.db bilim.db.before-restore
cp ../backup/bilim-db-20261227-153000.sqlite bilim.db
rm -f bilim.db-wal bilim.db-shm        # WAL faýllaryny aýyr, ýogsa köne maglumat garylar
./start.sh
```

## 6. Migrasiýalar (goşmaça, maglumat pozulmaýar)

`init_db()` + `run_migrations()` serweriň her başlamagynda işleýär:

| Wersiýa | Amal |
|---|---|
| 1 | köne `progress.xp` → `xp_events` ('legacy' hadysasy) |
| 2 | demo (nusgaly) ýoklama ýazgylaryny poz (`marked_by IS NULL OR 0`) |
| 3 | `sessions.expires = created + BILIM_SESSION_DAYS` |

Täze sütünler diňe `ALTER TABLE … ADD COLUMN` bilen goşulýar: `sessions.expires`,
`progress.rev`, `messages.kind/meta`, `users.code/perms`, `content.owner_*`,
`access_codes.meta`, `email_codes.access_code`. Bar bolan hatlar üýtgäp bilmez.
Köne parol hash-lary (prefixsiz) şol barlygynda barlanýar, soň şowly girişde
`pbkdf2_sha256$…` formatyna geçirilýär. Täze tablisalar: `rate_limits`, `uploads`
(`CREATE TABLE IF NOT EXISTS`).

## 7. Loglar

Serwer stderr-e her setirde bir JSON ýazýar (journalctl ýa-da log faýly bilen okalýar):

```json
{"ts":1798382170371,"level":"info","event":"api","method":"GET","path":"/api/health","status":200,"ms":3,"ip":"127.0.0.1"}
```

- `api` — her API soragy (status, ms); 1500 ms-den haýal bolsa aýratyn `api.slow`.
- `api.exception` — 500 (ýalňyşlygyň görnüşi, arassalanan ýazgy; müşderä hiç zat görkezilmeýär).
- `auth.fail`, `ai.provider_error`, `ai.bad_response`, `ws.*`, `config.warning`, `jobs.cleanup_error`.
- **Hiç haçan ýazylmaýar:** parol, sessiýa tokeni, API açar, tassyklama kody; URL sorag setiri
  (`?token=…`) logdan arassalanýar.

Statiki faýllar üçin `log_message()` hem JSON (`event: "http"`) ýazýar. `diag.log` (ekran
diagnostikasy, diňe soňky 200 setir) ýönekeý tekst faýl bolup galýar.

## 8. Meseleleri çözmek

| Alamat | Sebäbi | Çözülişi |
|---|---|---|
| `Önümçilik režiminde konfigurasiýa doly däl` | SMTP/owner ýok | `/etc/bilim.env` dolduryň |
| `429 Köp nädogry synanyşyk` | 10 minutda 8+ nädogry parol | 10 minut garaşyň |
| `429 Kän sorag iberdiňiz` | AI: minutda 15 sorag | bir minut garaşyň |
| `409 Başga enjamda täzelendi` | başga enjamda ösüş üýtgedildi | UI özi serwer nusgasyny alýar |
| `502 AI hyzmatyna baglanyp bolmady` | saglaýjy elýetmez / açar nädogry | `journalctl -u bilim | grep ai` |
| `413 Ýerli arhiw çägi doldy` | ýükleme kwotasy | `BILIM_UPLOAD_QUOTA_MB` ýa-da `tools/cleanup_uploads.py` |
| Çatda baglanyşyk üzülýär | WS çarçawasy uly / maskasyz / serwer ýapdy | `journalctl | grep ws.` |
| `database is locked` | uzak tranzaksiýa | 6 s `busy_timeout` bar |

## 9. Täzelenmek (update)

```sh
cd /root/bilim
python3 tools/backup_db.py                 # ilki bilen ätiýaçlyk!
git pull
python3 -m compileall -q server.py app
python3 -m unittest discover -s tests -p 'test_*.py'   # wagtlaýyn DB-de
node tools/check_designs.mjs               # dizaýn barlagy
systemctl restart bilim
curl -s http://127.0.0.1:1234/api/health   # {"ok":true,"time":…,"version":"1.1.0"}
```

## 10. Howpsuzlyk modeli (threat model) — gysgaça

- **Sessiýa:** Bearer token (`secrets.token_urlsafe(32)`), `localStorage`-da; islegde
  `Authorization: Bearer <token>`. Möhlet `BILIM_SESSION_DAYS`; ýatyrmak: `POST /api/logout`,
  rol üýtgände awtomatik. Cookie ulanylmaýar → CSRF ýok; XSS howpy CSP we gysga token ömri bilen
  çäklendirilýär.
- **WebSocket:** token sorag setirinde (`/ws?token=…`) — brauzer WS-de başlyk goýup bilmeýär;
  logda maskalanýar, möhleti geçen token kabul edilmeýär.
- **Parol:** PBKDF2-HMAC-SHA256 (260 000), her ulanyja aýratyn duz, konstant wagtly deňeşdirme.
- **Ýüklemeler:** diňe ak sanawdaky MIME + magic bytes, `secrets.token_hex(10)` at, `uploads/`
  diňe statiki berilýär, `.html/.js` kabul edilmeýär, kwota we rate limit bar.
- **AI:** açar diňe serwerde; müşderiniň konteksti ulgam buýrugyndan aýry; saglaýjy ýalňyşlygy
  müşderä görkezilmeýär.
- **Çat goşundylary:** `uploads/…` salgysy bilen paýlaşylýar; faýlyň URL-inde tötel (random) at
  bar, ýöne aýratyn rugsat barlagy ýok — hususy faýl goýmak üçin niýetlenmändir.


## 11. v1.2.0 goşmaçalary (ikinci howpsuzlyk tapgyry)

### Täze sazlamalar

| Üýtgeýän | Deslapky | Düşündiriş |
|---|---|---|
| `BILIM_CODE_PEPPER` | `codes.local.json` | access code hash-lary üçin HMAC açarı. **Üýtgetmäň!** Açar üýtgese ähli işjeň kodlar tapylmaz |
| `BILIM_XP_MODULE_MIN_SEC` | `0` | modul XP-si üçin iň az wagt (sekunt) |
| `BILIM_XP_VIDEO_MIN_SEC` | `3` | wideo XP-si üçin iň az wagt |
| `BILIM_XP_GAME_MIN_SEC` | `10` | hafiza/arifmetika XP-si üçin iň az wagt |
| `BILIM_WS_TICKET_TTL_SEC` | `30` | WS biletiň ömri (bir gezeklik) |
| `BILIM_WS_ALLOW_TOKEN` | `1` | `0` = WS diňe bilet bilen (`?token=` gadagan) |

### Üýtgeýän faýl: `codes.local.json`

Server ilkinji gezek access code döredende (ýa-da migrasiýada) `codes.local.json` faýlyny
awtomatik döredýär (`chmod 600`, git-e girmeýär, `deploy/push.sh` tarbolyna girmeýär).
**Ätiýaçlyk nusgada (bilim.db bilen bilelikde) saklalyň** — ýogsa `access_codes.code_hash`
digest-leri bilen deňeşdirip bolmaz. Nusga: `cp /root/bilim/codes.local.json /root/backup/`.

### Täze API nokadlary

| Metod | Ýol | Düşündiriş |
|---|---|---|
| `POST` | `/api/progress/start` | hereket sessiýasy (`course`, `lesson`, `memory`, `math`) → `sid` |
| `POST` | `/api/progress/complete` | gutaran hereket → serwer barlap XP ýazýar (`awarded`, `xp`) |
| `POST` | `/api/ws/ticket` | bir gezeklik, gysga ömürli WS bileti |

`/api/data` (ösüş dokumany) indi **XP bermeýär** — diňe UI ýagdaýy.

### Synag / täzelenme tertibi

```sh
python3 -m compileall -q server.py app tests tools
python3 -m unittest discover -s tests -p 'test_*.py'      # 128 synag
node tools/check_designs.mjs                              # 213 PASS
```

Migrasiýa #4 (access code-lary hashlemek) ilkinji restartda awtomatik işleýär; işjeň kodlar
öz güýjünde galýar, ýöne admin panelinde köne kodlaryň **plaintext-i görkezilmez** (diňe
`BILIM-••••-••••`). Täze kod döredilende bir gezek görkezilýär — ýazyp almaly.


## 12. CI/CD — GitHub Actions bilen awtomatik deploy

`.github/workflows/deploy.yml`: `main` şahasyna her push bolanda **öň synaglar, soň awtomatik
deploy**. Iş tertibi:

1. **`test`** — `compileall`, ähli Python synaglary (`tests/test_*.py`), JS sintaksis +
   dizaýn barlagy. Geçmese deploy **bolmaýar**.
2. **`deploy`** — `BILIM_SSH_KEY` bilen SSH:
   1. uzakda `python3 tools/backup_db.py` (ätiýaçlyk, `/root/backup/`);
   2. `rsync --delete` bilen kod `/root/bilim`-e göçürilýär;
   3. `/etc/bilim.env` (islege görä) birleşdirilýär;
   4. `systemctl restart bilim` + `http://127.0.0.1:1234/api/health` barlagy.
   Şowsuz bolsa job gyzyl bolýar we `journalctl -u bilim -n 30` çap edilýär.

**Üýtgemeýän zatlar (rsync-den geçmeýär):** `bilim.db*`, `uploads/`, `*.local.json`, `.env`,
`*.log`, `*.bak`, `__pycache__/`, `skills-lock.json`.

`.git/` hem göçürilýär: şeýlelikde `/root/bilim`-de `git log`/`git status` işleýän kody dogry
görkezýär (`git rev-parse HEAD` = işleýän commit).

Bir wagtda diňe bir deploy işleýär (`concurrency: deploy-production`). El bilen işletmek:
Actions → **Deploy** → *Run workflow* (ýa-da lokalda `bash deploy/push.sh`).
Uzakda haýsy commit-iň işleýändigini `cat /root/bilim-deployed-commit` görkezýär.

### GitHub secret-lary (Settings → Secrets and variables → Actions)

Hökman:

| Secret | Bahasy |
|---|---|
| `BILIM_SSH_KEY` | Deploy SSH açarynyň **ähli mazmuny**: `cat ~/.ssh/id_bilim_vps` |
| `BILIM_SSH_HOST` | `172.86.81.99` |

Maslahat berilýär (boş goýsaňyz deslapky baha ulanylýar):

| Secret | Deslapky |
|---|---|
| `BILIM_SSH_USER` | `root` |
| `BILIM_SSH_PORT` | `22` |
| `BILIM_SSH_KNOWN_HOSTS` | `ssh-keyscan -t ed25519 172.86.81.99` çykyşy (berilmesä runner her gezek özi `ssh-keyscan` edýär) |

Islege görä — berilse `/etc/bilim.env` bilen birleşdirilýär. Diňe **berlen** açarlar
täzelenýär, galan setirler (`BILIM_CODE_PEPPER` we ş.m.) üýtgemeýär; hiç biri berilmesä
`/etc/bilim.env` asla üýtgedilmeýär:

`BILIM_AI_KEY`, `BILIM_SMTP_HOST`, `BILIM_SMTP_PORT`, `BILIM_SMTP_USER`, `BILIM_SMTP_PASS`,
`BILIM_MAIL_FROM`, `BILIM_OWNER_EMAIL`

Mysal (GitHub CLI bar bolsa):

```sh
gh secret set BILIM_SSH_KEY < ~/.ssh/id_bilim_vps
gh secret set BILIM_SSH_HOST --body 172.86.81.99
gh secret set BILIM_SSH_KNOWN_HOSTS --body "$(ssh-keyscan -t ed25519 172.86.81.99 2>/dev/null)"
```

Barlamak: Actions → **Deploy** → iň soňky iş; ýa-da uzakda:

```sh
cat /root/bilim-deployed-commit                      # işleýän commit
systemctl is-active bilim && curl -s http://127.0.0.1:1234/api/health
```


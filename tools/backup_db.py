#!/usr/bin/env python3
"""BILIM — SQLite ätiýaçlyk nusgasy (backup) we köne nusgalary arassalamak.

Ulanylyş:
    python3 tools/backup_db.py            # bilim.db → ../backup/bilim-db-YYYYmmdd-HHMM.sqlite
    python3 tools/backup_db.py /path/dir  # başga bukja
    KEEP=20 python3 tools/backup_db.py    # iň soňky 20 nusga saklanýar (deslapky: 14)

Nusga SQLite `backup()` API-si bilen alnyp — WAL režiminde-de tutarlı (howpsuz).
"""
import os
import sqlite3
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.environ.get('BILIM_DB') or os.path.join(ROOT, 'bilim.db')
OUT_DIR = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(ROOT), 'backup')
KEEP = int(os.environ.get('KEEP') or 14)


def main():
    if not os.path.exists(DB):
        raise SystemExit('DB tapylmady: ' + DB)
    os.makedirs(OUT_DIR, exist_ok=True)
    name = 'bilim-db-' + time.strftime('%Y%m%d-%H%M%S') + '.sqlite'
    out = os.path.join(OUT_DIR, name)
    src = sqlite3.connect(DB)
    dst = sqlite3.connect(out)
    with dst:
        src.backup(dst)
    dst.close()
    src.close()
    print('ätiýaçlyk: %s (%d KB)' % (out, os.path.getsize(out) // 1024))

    files = sorted(f for f in os.listdir(OUT_DIR)
                   if f.startswith('bilim-db-') and f.endswith('.sqlite'))
    for old in files[:-KEEP] if KEEP > 0 else []:
        try:
            os.remove(os.path.join(OUT_DIR, old))
            print('köne nusga pozuldy:', old)
        except OSError:
            pass


if __name__ == '__main__':
    main()

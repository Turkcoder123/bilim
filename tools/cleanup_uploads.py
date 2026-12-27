#!/usr/bin/env python3
"""BILIM — ýüklenen faýllaryň arassalaýyş guraly.

Bildirişlerde, mazmun dokumanynda (courses/exams/...), `uploads` tablisasynda
we diňe `bilim.db`-de sanlanmaýan, öňki günlerden galan faýllary tapyp
pozýar. Hiç haçan diňe çaklama bilen pozmaýar: `--apply` gerek, deslapky
ýagdaý diňe görkezýär (dry-run).

Ulanmak:
    python3 tools/cleanup_uploads.py            # diňe görkez (howpsuz)
    python3 tools/cleanup_uploads.py --apply    # 30 günden köne ýetimleri poz
    python3 tools/cleanup_uploads.py --days 7 --apply
"""
import argparse
import os
import sqlite3
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DB = os.environ.get('BILIM_DB') or os.path.join(ROOT, 'bilim.db')
DEFAULT_UPLOADS = os.environ.get('BILIM_UPLOAD_DIR') or os.path.join(ROOT, 'uploads')


def referenced_names(conn):
    """DB-de ýatlanan faýl atlarynyň (10+3 nyşanly) toplumy."""
    names = set()
    like = '%uploads/%'
    for table, col in (('uploads', 'fname'), ('messages', 'meta'), ('content', 'data'),
                       ('progress', 'data')):
        try:
            if table == 'uploads':
                for row in conn.execute('SELECT fname FROM uploads'):
                    names.add(str(row[0]))
                continue
            for row in conn.execute('SELECT %s FROM %s WHERE %s LIKE ?' % (col, table, col), (like,)):
                text = str(row[0] or '')
                for token in text.replace('"', ' ').replace("'", ' ').replace(',', ' ').split():
                    token = token.strip().rstrip(')}]')
                    if 'uploads/' in token:
                        names.add(token.split('uploads/', 1)[1].split('?')[0])
        except sqlite3.Error:
            continue
    return names


def main():
    ap = argparse.ArgumentParser(description='Ýetim (sanlanmadyk) ýükleme faýllaryny poz')
    ap.add_argument('--db', default=DEFAULT_DB)
    ap.add_argument('--uploads', default=DEFAULT_UPLOADS)
    ap.add_argument('--days', type=int, default=30, help='iň az möhlet (deslapky 30)')
    ap.add_argument('--apply', action='store_true', help='hakykatdan poz (bolmasa diňe görkezer)')
    args = ap.parse_args()

    if not os.path.isdir(args.uploads):
        print('Ýükleme bukjasy ýok: %s' % args.uploads)
        return 0
    if not os.path.exists(args.db):
        print('Maglumat bazasy ýok: %s' % args.db)
        return 1

    conn = sqlite3.connect('file:%s?mode=ro' % args.db, uri=True)
    keep = referenced_names(conn)
    conn.close()

    cutoff = time.time() - max(1, args.days) * 86400
    total = 0
    freed = 0
    removed = 0
    for name in sorted(os.listdir(args.uploads)):
        path = os.path.join(args.uploads, name)
        if not os.path.isfile(path):
            continue
        total += 1
        if name in keep:
            continue
        try:
            st = os.stat(path)
        except OSError:
            continue
        if st.st_mtime > cutoff:
            continue
        freed += st.st_size
        removed += 1
        print('%s %s (%.1f kB, %s)' % ('POZ' if args.apply else 'DOL', name, st.st_size / 1024.0,
                                       time.strftime('%Y-%m-%d', time.localtime(st.st_mtime))))
        if args.apply:
            try:
                os.remove(path)
            except OSError as exc:
                print('  säwlik: %s' % exc, file=sys.stderr)
                removed -= 1
    print('Jemi faýl: %d · sanawda: %d · ýetim: %d · boşadylýan ýer: %.1f kB · režim: %s'
          % (total, len(keep), removed, freed / 1024.0, 'APPLY' if args.apply else 'dry-run'))
    return 0


if __name__ == '__main__':
    sys.exit(main())

"""XP (tejribe utugy) — diňe serwer taraply hasap.

XP diňe `xp_events` tablisasyndan hasaplanýar; hiç bir ýolda müşderiniň
beren san bahasyna bil baglanmaýar. Her hadysa `event_id` boýunça bir gezek
ýazylýar (UNIQUE(user_id, event_id)) — gaýtadan ibermek goşmaça XP bermeýär.
"""
import time

XP_AMOUNTS = {'enroll': 5, 'module': 15, 'collect': 10, 'video': 25, 'room': 5, 'event': 10,
              'memory': 30, 'math': 5, 'exam': 10}

MATH_MAX_STEPS = 10          # iň köp sanalýan dereje (10 netije × 5 XP = 50)


def now_ms():
    return int(time.time() * 1000)


def xp_total(conn, user_id):
    row = conn.execute('SELECT COALESCE(SUM(amount), 0) AS n FROM xp_events WHERE user_id = ?',
                       (int(user_id),)).fetchone()
    return int(row[0] if row else 0)


def xp_insert(conn, user_id, event_id, kind, amount, entity=''):
    """Hadysany bir gezek ýazýar (event_id boýunça takrarlanma bolmaýar)."""
    cur = conn.execute(
        'INSERT OR IGNORE INTO xp_events(user_id, event_id, kind, amount, entity, created) '
        'VALUES (?, ?, ?, ?, ?, ?)',
        (int(user_id), str(event_id)[:80], str(kind)[:30], int(amount), str(entity or '')[:120], now_ms()))
    return cur.rowcount > 0


def math_best(conn, user_id):
    """Öňki iň gowy matematika netijesi (hadysa atlaryndan: `math:best:<n>`)."""
    best = 0
    for row in conn.execute("SELECT event_id FROM xp_events WHERE user_id = ? AND kind = 'math'",
                            (int(user_id),)).fetchall():
        try:
            best = max(best, int(str(row[0]).rsplit(':', 1)[1]))
        except (IndexError, ValueError):
            continue
    return best


def math_award(conn, user_id, score):
    """Matematika netijesiniň ösüşi üçin XP (10 derejä çenli, her ädim 5 XP)."""
    try:
        score = int(score)
    except (TypeError, ValueError):
        return 0
    if score < 0 or score > 1000:
        return 0
    prev = math_best(conn, user_id)
    if score <= prev:
        return 0
    gap = min(MATH_MAX_STEPS, score) - min(MATH_MAX_STEPS, prev)
    if gap <= 0:
        return 0
    amount = gap * XP_AMOUNTS['math']
    if xp_insert(conn, user_id, 'math:best:%d' % score, 'math', amount, str(score)):
        return amount
    return 0

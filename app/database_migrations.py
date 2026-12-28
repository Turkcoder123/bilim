"""Versioned, data-preserving SQLite migrations for BILIM."""
import json
import time


def run_migrations(conn, code_service, session_ttl_ms, now=None):
    """Apply idempotent data migrations using explicit service/config dependencies."""
    applied = {r['version'] for r in conn.execute('SELECT version FROM schema_migrations')}
    now = int(time.time() * 1000) if now is None else int(now)

    def mark(version):
        conn.execute(
            'INSERT OR IGNORE INTO schema_migrations(version, applied) VALUES (?, ?)',
            (version, now),
        )

    # 1: migrate legacy progress XP into immutable XP events.
    if 1 not in applied:
        for row in conn.execute('SELECT user_id, data FROM progress').fetchall():
            try:
                xp = int((json.loads(row['data']) or {}).get('xp') or 0)
            except (TypeError, ValueError, json.JSONDecodeError):
                xp = 0
            if xp > 0:
                conn.execute(
                    "INSERT OR IGNORE INTO xp_events(user_id, event_id, kind, amount, entity, created) "
                    "VALUES (?, ?, 'legacy', ?, '', ?)",
                    (row['user_id'], 'legacy:%d' % row['user_id'], xp, now),
                )
        mark(1)

    # 2: remove synthetic attendance rows.
    if 2 not in applied:
        conn.execute('DELETE FROM attendance WHERE marked_by IS NULL OR marked_by = 0')
        mark(2)

    # 3: set expiration for legacy sessions.
    if 3 not in applied:
        conn.execute(
            'UPDATE sessions SET expires = created + ? WHERE expires IS NULL',
            (session_ttl_ms,),
        )
        mark(3)

    # 4: replace plaintext access codes with HMAC digests and stable references.
    if 4 not in applied:
        for row in conn.execute(
            'SELECT id, code, code_hash FROM access_codes'
        ).fetchall():
            plain = str(row['code'] or '').strip()
            if plain and not (row['code_hash'] or ''):
                digest = code_service.code_digest(plain)
                conn.execute(
                    'UPDATE access_codes SET code_hash = ?, code = ? WHERE id = ?',
                    (digest, 'h:' + digest, row['id']),
                )
        pending = conn.execute(
            "SELECT email, access_code FROM email_codes "
            "WHERE access_code IS NOT NULL AND access_code <> ''"
        ).fetchall()
        for row in pending:
            reference = str(row['access_code'])
            if reference.startswith('id:'):
                continue
            normalized = code_service.normalize_access_code(reference) or reference
            access = conn.execute(
                'SELECT id FROM access_codes WHERE code_hash = ?',
                (code_service.code_digest(normalized),),
            ).fetchone()
            conn.execute(
                'UPDATE email_codes SET access_code = ? WHERE email = ?',
                ('id:%d' % access['id'] if access else None, row['email']),
            )
        mark(4)

    # Version 5 intentionally has no data operation; legacy password hashes
    # remain verifiable and are upgraded after successful authentication.
    conn.commit()

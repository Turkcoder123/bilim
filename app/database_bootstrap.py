"""Backward-compatible SQLite schema upgrades for existing BILIM databases."""


def ensure_compatibility_columns(conn):
    """Add columns introduced after older installations and create dependent indexes.

    The function is intentionally idempotent and does not create base tables;
    callers must execute the canonical schema first.
    """
    def columns(table):
        return {row['name'] for row in conn.execute('PRAGMA table_info(%s)' % table)}

    messages = columns('messages')
    if 'kind' not in messages:
        conn.execute("ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text'")
    if 'meta' not in messages:
        conn.execute("ALTER TABLE messages ADD COLUMN meta TEXT NOT NULL DEFAULT '{}'")

    users = columns('users')
    if 'code' not in users:
        conn.execute('ALTER TABLE users ADD COLUMN code TEXT')
    if 'perms' not in users:
        conn.execute("ALTER TABLE users ADD COLUMN perms TEXT NOT NULL DEFAULT '{}'")

    content = columns('content')
    for name, declaration in (
        ('owner_id', 'INTEGER'),
        ('owner_name', 'TEXT'),
        ('owner_role', 'TEXT'),
    ):
        if name not in content:
            conn.execute('ALTER TABLE content ADD COLUMN %s %s' % (name, declaration))

    access_codes = columns('access_codes')
    if access_codes and 'meta' not in access_codes:
        conn.execute("ALTER TABLE access_codes ADD COLUMN meta TEXT NOT NULL DEFAULT '{}'")
    if access_codes and 'code_hash' not in access_codes:
        conn.execute('ALTER TABLE access_codes ADD COLUMN code_hash TEXT')
    conn.execute(
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_access_codes_hash '
        'ON access_codes(code_hash)'
    )

    email_codes = columns('email_codes')
    if 'access_code' not in email_codes:
        conn.execute('ALTER TABLE email_codes ADD COLUMN access_code TEXT')

    progress = columns('progress')
    if 'rev' not in progress:
        conn.execute('ALTER TABLE progress ADD COLUMN rev INTEGER NOT NULL DEFAULT 1')

    progress_sessions = columns('progress_sessions')
    if 'payload' not in progress_sessions:
        conn.execute("ALTER TABLE progress_sessions ADD COLUMN payload TEXT NOT NULL DEFAULT '{}'")

    sessions = columns('sessions')
    if 'expires' not in sessions:
        conn.execute('ALTER TABLE sessions ADD COLUMN expires INTEGER')

    # These indexes must be created only after their columns exist on old DBs.
    conn.execute('CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)')
    conn.execute('CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires)')
    conn.execute('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_code ON users(code)')

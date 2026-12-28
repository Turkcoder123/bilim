"""Initial content seeding from the repository's seed.json file."""
import json
import os

CONTENT_KINDS = ('course', 'lesson', 'exam', 'book', 'game', 'event', 'room')
CONTENT_SECTION = {
    'course': 'courses',
    'lesson': 'lessons',
    'exam': 'exams',
    'event': 'events',
    'book': 'books',
    'game': 'games',
    'room': 'rooms',
}


def seed_content(conn, root_dir, now_ms):
    """Populate an empty content table; existing content is never overwritten."""
    if conn.execute('SELECT 1 FROM content LIMIT 1').fetchone():
        return 0
    try:
        with open(os.path.join(root_dir, 'seed.json'), 'r', encoding='utf-8') as fh:
            seed = json.load(fh)
    except (OSError, json.JSONDecodeError):
        return 0
    now = now_ms()
    count = 0
    for kind, section in CONTENT_SECTION.items():
        for index, item in enumerate(seed.get(section) or []):
            if not isinstance(item, dict):
                continue
            key = str(item.get('id') or item.get('name') or item.get('title') or '')
            title = str(item.get('title') or item.get('name') or '')
            conn.execute(
                'INSERT INTO content(kind, key, title, data, sort, created, updated) '
                'VALUES (?,?,?,?,?,?,?)',
                (kind, key, title, json.dumps(item, ensure_ascii=False), index, now, now),
            )
            count += 1
    conn.commit()
    return count

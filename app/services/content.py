"""Content persistence, row serialization, and per-user edit permissions."""
import json

from app.content_seed import CONTENT_KINDS
from app.security.permissions import has_perm
from app.security.svg import sanitize_svg_fragment
from app.services.xp import now_ms


def row_content(row):
    try:
        data = json.loads(row['data'])
    except Exception:
        data = {}
    if not isinstance(data, dict):
        data = {'value': data}
    keys = row.keys()
    data['_id'] = row['id']
    data['_kind'] = row['kind']
    data['_key'] = row['key'] or ''
    data['_sort'] = row['sort']
    owner_id = row['owner_id'] if 'owner_id' in keys else None
    data['_owner'] = ({
        'id': owner_id,
        'name': (row['owner_name'] if 'owner_name' in keys else '') or '',
        'role': (row['owner_role'] if 'owner_role' in keys else '') or '',
    } if owner_id else None)
    if 'svg' in data:
        data['svg'] = sanitize_svg_fragment(data.get('svg'))
    if not data.get('id'):
        data['id'] = row['key'] or str(row['id'])
    return data


def content_list(conn, kind=None):
    if kind:
        rows = conn.execute('SELECT * FROM content WHERE kind = ? ORDER BY sort, id', (kind,)).fetchall()
    else:
        rows = conn.execute('SELECT * FROM content ORDER BY kind, sort, id').fetchall()
    return [row_content(r) for r in rows]


def save_content(conn, kind, data, cid=None, owner=None):
    """content hatyny döredýär/üpditleýär. (row, error)."""
    if kind not in CONTENT_KINDS:
        return None, 'nädogry mazmun görnüşi'
    if not isinstance(data, dict):
        return None, 'maglumat obýekt bolmaly'
    clean = {k: v for k, v in data.items() if not str(k).startswith('_')}
    if 'svg' in clean:
        clean['svg'] = sanitize_svg_fragment(clean.get('svg'))
    key = str(clean.get('id') or clean.get('name') or clean.get('title') or '')
    title = str(clean.get('title') or clean.get('name') or '')
    if not title:
        return None, 'ady (title) hökman'
    now = now_ms()
    payload = json.dumps(clean, ensure_ascii=False)
    if cid is None:
        sort = conn.execute('SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM content WHERE kind = ?', (kind,)).fetchone()['n']
        own = owner or {}
        owner_id = own.get('id') or clean.get('authorId') or None
        owner_name = own.get('name') or clean.get('byName') or ''
        owner_role = own.get('role') or ''
        cur = conn.execute(
            'INSERT INTO content(kind, key, title, data, sort, created, updated, owner_id, owner_name, owner_role) '
            'VALUES (?,?,?,?,?,?,?,?,?,?)',
            (kind, key, title, payload, int(clean.get('sort') or sort), now, now,
             owner_id, owner_name, owner_role))
        conn.commit()
        return conn.execute('SELECT * FROM content WHERE id = ?', (cur.lastrowid,)).fetchone(), None
    row = conn.execute('SELECT * FROM content WHERE id = ?', (cid,)).fetchone()
    if not row:
        return None, 'ýazgy tapylmady'
    conn.execute('UPDATE content SET key = ?, title = ?, data = ?, updated = ? WHERE id = ?',
                 (key, title, payload, now, cid))
    conn.commit()
    return conn.execute('SELECT * FROM content WHERE id = ?', (cid,)).fetchone(), None


def cleanup_content_refs(conn, row):
    """Mazmun pozulanda bagly hatlary arassalaýar (ýetim enrollments / sessiýalar bolmaz)."""
    if row['kind'] == 'course':
        try:
            item = json.loads(row['data'])
        except Exception:
            item = {}
        ids = {str(row['key'] or ''), str(row['id']), str(item.get('id') or '')}
        ids.discard('')
        for cid in ids:
            conn.execute('DELETE FROM enrollments WHERE course_id = ?', (cid,))
            conn.execute('DELETE FROM att_marks WHERE session_id IN '
                         '(SELECT id FROM att_sessions WHERE course_id = ?)', (cid,))
            conn.execute('DELETE FROM att_sessions WHERE course_id = ?', (cid,))
    conn.execute('DELETE FROM content_shares WHERE content_id = ?', (row['id'],))


def content_shared_with(conn, content_id, user_id):
    """Şu ulanyja şu mazmun paýlaşylanmy? (can_edit bilen)."""
    if not content_id or not user_id:
        return None
    return conn.execute(
        'SELECT * FROM content_shares WHERE content_id = ? AND user_id = ?',
        (content_id, user_id)).fetchone()


def content_can_edit(conn, user, row):
    """Mazmuny üýtgetmek/pozmak hukugy: owner/admin, eýesi ýa-da paýlaşylan."""
    if not user or row is None:
        return False
    kind = row['kind'] if not isinstance(row, dict) else row['kind']
    if not has_perm(user, 'content.%s' % kind):
        return False
    if user.get('role') in ('owner', 'admin'):
        return True
    keys = row.keys()
    owner_id = row['owner_id'] if 'owner_id' in keys else None
    if owner_id and int(owner_id) == int(user['id']):
        return True
    share = content_shared_with(conn, row['id'], user['id'])
    return bool(share and int(share['can_edit']))


def content_item_for_user(conn, item, user):
    """row_content çykysyna `_canEdit` goşýar (sazlamalar üçin)."""
    item['_canEdit'] = False
    if not user:
        return item
    if has_perm(user, 'content.%s' % item.get('_kind', '')):
        if user.get('role') in ('owner', 'admin'):
            item['_canEdit'] = True
        else:
            own = item.get('_owner') or {}
            if own.get('id') and int(own['id']) == int(user['id']):
                item['_canEdit'] = True
            else:
                share = content_shared_with(conn, item.get('_id'), user['id'])
                item['_canEdit'] = bool(share and int(share['can_edit']))
    return item

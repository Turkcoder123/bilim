"""WebSocket connection, room and message services."""
import json
import struct
import threading
import time


def bind_dependencies(namespace):
    """Bind existing application services while extraction remains incremental."""
    globals().update(namespace)


# ----------------------------------------------------------------------
# WebSocket yardımcıları (RFC 6455, tek dosya)
# ----------------------------------------------------------------------
WS_LOCK = threading.Lock()
ROOM_CLIENTS = {}  # oda -> [Client, ...]


class Client:
    def __init__(self, wfile, user):
        self.wfile = wfile
        self.user = user
        self.room = None
        self.lock = threading.Lock()
        self.alive = True
        self.created = time.time()
        self.last_pong = time.time()     # iň soňky pong (ýa-da hereket)
        self.last_ping = 0.0

    def send(self, obj):
        if not self.alive:
            return False
        try:
            payload = json.dumps(obj, ensure_ascii=False).encode('utf-8')
            with self.lock:
                self.wfile.write(ws_frame(payload))
                self.wfile.flush()
            return True
        except Exception:
            self.alive = False
            return False

    def send_control(self, opcode, payload=b''):
        """Ping/pong/close çarçuwasy (hereketiň özi ýaly berilýär)."""
        if not self.alive:
            return False
        try:
            with self.lock:
                self.wfile.write(ws_frame(payload, opcode=opcode))
                self.wfile.flush()
            return True
        except Exception:
            self.alive = False
            return False

    def ping(self):
        self.last_ping = time.time()
        return self.send_control(0x9)


def ws_frame(payload, opcode=0x1):
    header = bytearray([0x80 | opcode])
    n = len(payload)
    if n < 126:
        header.append(n)
    elif n < 65536:
        header.append(126)
        header += struct.pack('>H', n)
    else:
        header.append(127)
        header += struct.pack('>Q', n)
    return bytes(header) + payload


def ws_broadcast(room, obj, exclude=None):
    with WS_LOCK:
        targets = list(ROOM_CLIENTS.get(room, []))
    for client in targets:
        if client is exclude:
            continue
        client.send(obj)


def ws_presence(room):
    with WS_LOCK:
        clients = list(ROOM_CLIENTS.get(room, []))
    names = []
    for c in clients:
        if c.alive and c.user['name'] not in names:
            names.append(c.user['name'])
    ws_broadcast(room, {'type': 'presence', 'room': room, 'online': len(clients), 'names': names})


def ws_total_clients():
    with WS_LOCK:
        return sum(len(v) for v in ROOM_CLIENTS.values())


def ws_room_full(room):
    with WS_LOCK:
        return len(ROOM_CLIENTS.get(room, [])) >= cfg.WS_ROOM_MAX


def ws_join(client, room):
    client.room = room
    with WS_LOCK:
        ROOM_CLIENTS.setdefault(room, []).append(client)
    client.send({'type': 'history', 'room': room, 'messages': load_messages(room)})
    ws_presence(room)


def ws_leave(client):
    room = client.room
    if not room:
        return
    with WS_LOCK:
        clients = ROOM_CLIENTS.get(room, [])
        if client in clients:
            clients.remove(client)
        if not clients:
            ROOM_CLIENTS.pop(room, None)
    client.room = None
    ws_presence(room)


def ws_reap_dead():
    """Ping/pong hereketi bolmadyk baglanyşyklary pozýar (ölük birikmeler ýygnanmaýar)."""
    now = time.time()
    dead = []
    with WS_LOCK:
        for room, clients in list(ROOM_CLIENTS.items()):
            for c in list(clients):
                if not c.alive or (now - c.last_pong > cfg.WS_DEAD_SEC):
                    clients.remove(c)
                    dead.append(c)
            if not clients:
                ROOM_CLIENTS.pop(room, None)
    for c in dead:
        try:
            c.send_control(0x8)
        except Exception:
            pass
        ws_leave(c)
        c.alive = False
    return len(dead)


def ws_heartbeat_loop(stop_event, interval=None):
    """Her `WS_PING_SEC` sekuntda ping iberýär we ölük birikmeleri pozýar."""
    interval = interval or cfg.WS_PING_SEC
    while not stop_event.wait(interval):
        try:
            now = time.time()
            with WS_LOCK:
                clients = [c for cs in ROOM_CLIENTS.values() for c in cs]
            for c in clients:
                if now - c.last_ping >= interval:
                    c.ping()
            ws_reap_dead()
        except Exception as exc:  # noqa: BLE001
            applog.warn('ws.heartbeat_error', error=applog.redact(repr(exc))[:200])


def _clean_meta(raw):
    """Meta maglumaty: diňe JSON obýekti, uzynlygy çäkli."""
    if not isinstance(raw, dict):
        return {}
    try:
        text = json.dumps(raw, ensure_ascii=False)
    except Exception:
        return {}
    if len(text) > 4000:
        return {}
    return raw


def save_message(room, user, text, kind='text', meta=None):
    ts = now_ms()
    meta = _clean_meta(meta)
    with db() as conn:
        cur = conn.execute(
            'INSERT INTO messages(room, user_id, name, text, ts, kind, meta) VALUES (?, ?, ?, ?, ?, ?, ?)',
            (room, user['id'], user['name'], text, ts, kind, json.dumps(meta, ensure_ascii=False)))
        row_id = cur.lastrowid
        conn.commit()
    return {'id': row_id, 'user': user['id'], 'name': user['name'], 'text': text,
            'ts': ts, 'kind': kind, 'meta': meta}


def _row_message(r):
    try:
        meta = json.loads(r['meta'] or '{}')
    except Exception:
        meta = {}
    return {'id': r['id'], 'user': r['user_id'], 'name': r['name'], 'text': r['text'],
            'ts': r['ts'], 'kind': r['kind'] or 'text', 'meta': meta if isinstance(meta, dict) else {}}


def load_messages(room, limit=60):
    with db() as conn:
        rows = conn.execute(
            'SELECT id, user_id, name, text, ts, kind, meta FROM messages WHERE room = ? '
            'ORDER BY id DESC LIMIT ?', (room, limit)).fetchall()
    return [_row_message(r) for r in reversed(rows)]


def apply_poll_vote(msg_id, user_id, option, room=None):
    """Poll hatyna ses bermek; täzelenen haty gaýtarýar (ýa-da None).

    `room` berlen bolsa, hat şol otaga degişli bolmaly — başga odadaky
    pollaryň ses sanawy üýtgedilip bilinmez.
    """
    with db(immediate=True) as conn:
        row = conn.execute('SELECT * FROM messages WHERE id = ?', (msg_id,)).fetchone()
        if not row or (row['kind'] or 'text') != 'poll':
            return None
        if room is not None and str(row['room']) != str(room):
            return None
        try:
            meta = json.loads(row['meta'] or '{}')
        except Exception:
            meta = {}
        options = meta.get('options') or []
        if not isinstance(option, int) or option < 0 or option >= len(options):
            return None
        votes = meta.get('votes') or [0] * len(options)
        if len(votes) != len(options):
            votes = [0] * len(options)
        voters = meta.get('voters') if isinstance(meta.get('voters'), dict) else {}
        prev = voters.get(str(user_id))
        if prev == option:
            return None
        if isinstance(prev, int) and 0 <= prev < len(votes):
            votes[prev] = max(0, votes[prev] - 1)
        if str(user_id) not in voters and len(voters) >= 500:
            # Ses berijiler sanawy çäksiz ösmez (meta ölçegi hem çäkli)
            return None
        votes[option] += 1
        voters[str(user_id)] = option
        meta['votes'] = votes
        meta['voters'] = voters
        text = json.dumps(meta, ensure_ascii=False)
        if len(text) > 6000:
            return None
        conn.execute('UPDATE messages SET meta = ? WHERE id = ?', (text, msg_id))
        conn.commit()
        row = conn.execute('SELECT * FROM messages WHERE id = ?', (msg_id,)).fetchone()
    return _row_message(row)

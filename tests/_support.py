"""BILIM synag kömekçisi: wagtlaýyn DB bilen serweri başladýar we HTTP/WS müşderisi.

Hiç bir synag hakyky `bilim.db`-ä degmeýär (BILIM_DB wagtlaýyn faýla görkezilýär).
"""
import base64
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def free_port():
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    port = s.getsockname()[1]
    s.close()
    return port


class TestServer:
    """Serweri aýratyn prosesde, arassahan DB bilen başladýar."""

    def __init__(self, db_path=None, **env_extra):
        self.tmpdir = tempfile.mkdtemp(prefix='bilim-test-')
        # `db_path` berlen bolsa (migrasiýa synaglary) şol faýl ulanylýar
        self.db = db_path or os.path.join(self.tmpdir, 'test.db')
        self.upload_dir = os.path.join(self.tmpdir, 'uploads')
        self.diag = os.path.join(self.tmpdir, 'diag.log')
        self.port = free_port()
        env = dict(os.environ)
        env.update({
            'BILIM_DB': self.db,
            'BILIM_UPLOAD_DIR': self.upload_dir,
            'BILIM_DIAG_LOG': self.diag,
            'BILIM_HOST': '127.0.0.1',
            'BILIM_PORT': str(self.port),
            'BILIM_MAIL_DEV': '1',          # SMTP-siz: kod jogapda gaýtarylýar
            'BILIM_OWNER_EMAIL': 'boss@example.com',   # synag owner hasaby
            'BILIM_ENV': 'development',
            'BILIM_RL_IP_MAX': '100000',    # synaglar öz IP-sinden köp sorag iberýär
            'BILIM_RL_PASSWORD_MAX': '50',
            # Legacy token-in-query remains enabled only in the shared test fixture;
            # dedicated tests explicitly verify the secure disabled configuration.
            'BILIM_WS_ALLOW_TOKEN': '1',
            'BILIM_WS_PING_SEC': '5',
            'BILIM_PBKDF2_ITERATIONS': '160000',   # synaglaryň tizligi üçin
        })
        env.update({k: str(v) for k, v in env_extra.items()})
        self.log_path = os.path.join(self.tmpdir, 'server.log')
        self._log = open(self.log_path, 'wb')
        self.proc = subprocess.Popen(
            [sys.executable, os.path.join(ROOT, 'server.py')],
            cwd=ROOT, env=env, stdout=self._log, stderr=subprocess.STDOUT)
        self.base = 'http://127.0.0.1:%d' % self.port
        self.last_headers = {}
        self._wait_ready()

    def _wait_ready(self, timeout=20.0):
        deadline = time.time() + timeout
        while time.time() < deadline:
            if self.proc.poll() is not None:
                raise RuntimeError('Serwer başlamady:\n' + self.log())
            try:
                self.request('GET', '/api/health', timeout=1)
                return
            except Exception:
                time.sleep(0.15)
        raise RuntimeError('Serwer jogap bermedi:\n' + self.log())
    def log(self):
        try:
            self._log.flush()
        except Exception:
            pass
        try:
            with open(self.log_path, 'r', encoding='utf-8', errors='replace') as fh:
                return fh.read()[-4000:]
        except Exception:
            return ''

    def stop(self):
        try:
            self.proc.terminate()
            self.proc.wait(timeout=10)
        except Exception:
            try:
                self.proc.kill()
            except Exception:
                pass
        try:
            self._log.close()
        except Exception:
            pass
        shutil.rmtree(self.tmpdir, ignore_errors=True)

    # ---------- HTTP ----------
    def request(self, method, path, body=None, token=None, headers=None, timeout=15):
        url = self.base + path
        data = None
        hdrs = {'Accept': 'application/json'}
        if body is not None:
            data = json.dumps(body).encode('utf-8')
            hdrs['Content-Type'] = 'application/json'
        if token:
            hdrs['Authorization'] = 'Bearer ' + token
        if headers:
            hdrs.update(headers)
        req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                status = resp.status
                self.last_headers = dict(resp.headers)
        except urllib.error.HTTPError as exc:
            raw = exc.read()
            status = exc.code
            self.last_headers = dict(exc.headers or {})
        try:
            parsed = json.loads(raw.decode('utf-8')) if raw else None
        except Exception:
            parsed = raw
        return status, parsed

    def ok(self, method, path, body=None, token=None, expect=200):
        status, data = self.request(method, path, body=body, token=token)
        if status != expect:
            raise AssertionError('%s %s → %s (garaşylýan %s): %r' % (method, path, status, expect, data))
        return data

    def raw_get(self, path):
        try:
            with urllib.request.urlopen(self.base + path, timeout=10) as resp:
                return resp.status, resp.read()
        except urllib.error.HTTPError as exc:
            return exc.code, exc.read()

    # ---------- DB (göni) ----------
    def sql(self, query, args=(), fetch=False):
        import sqlite3
        conn = sqlite3.connect(self.db, timeout=10)
        conn.row_factory = sqlite3.Row
        try:
            cur = conn.execute(query, args)
            rows = cur.fetchall() if fetch else None
            conn.commit()
            return rows
        finally:
            conn.close()



    def login(self, email, password='Parol12345', role='student', access=''):
        """Doly giriş: /api/auth → (dev kody) → /api/auth/verify → token."""
        status, res = self.request('POST', '/api/auth', {
            'identifier': email, 'password': password, 'role': role, 'accessCode': access})
        if status != 200:
            raise AssertionError('/api/auth → %s: %r' % (status, res))
        if not res.get('needCode'):
            return res['token'], res['user']
        code = res.get('devCode')
        if not code:
            raise AssertionError('devCode ýok: %r' % res)
        status, ver = self.request('POST', '/api/auth/verify', {'email': res['email'], 'code': code})
        if status != 200:
            raise AssertionError('/api/auth/verify → %s: %r' % (status, ver))
        return ver['token'], ver['user']


class WsClient:
    """Iň pes derejeli RFC 6455 müşderisi (synag üçin)."""

    def __init__(self, port, token, room, ticket=None):
        self.sock = socket.create_connection(('127.0.0.1', port), timeout=10)
        key = base64.b64encode(os.urandom(16)).decode()
        if ticket is not None:
            path = '/ws?ticket=%s&room=%s' % (urllib.request.quote(ticket, safe=''),
                                              urllib.request.quote(room))
        else:
            path = '/ws?token=%s&room=%s' % (token, urllib.request.quote(room))
        req = ('GET %s HTTP/1.1\r\nHost: 127.0.0.1:%d\r\nUpgrade: websocket\r\n'
               'Connection: Upgrade\r\nSec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n'
               % (path, port, key))
        self.sock.sendall(req.encode())
        buf = b''
        while b'\r\n\r\n' not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                break
            buf += chunk
        self.handshake = buf.split(b'\r\n', 1)[0].decode('latin-1')
        self._buf = buf.split(b'\r\n\r\n', 1)[1] if b'\r\n\r\n' in buf else b''
        self.open = '101' in self.handshake

    def send(self, obj, opcode=0x1, raw=None):
        payload = raw if raw is not None else json.dumps(obj).encode('utf-8')
        mask = os.urandom(4)
        header = bytearray([0x80 | opcode])
        n = len(payload)
        if n < 126:
            header.append(0x80 | n)
        elif n < 65536:
            header.append(0x80 | 126)
            header += struct.pack('>H', n)
        else:
            header.append(0x80 | 127)
            header += struct.pack('>Q', n)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        self.sock.sendall(bytes(header) + mask + masked)

    def _read(self, n):
        while len(self._buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise ConnectionError('baglanyşyk ýapyldy')
            self._buf += chunk
        out, self._buf = self._buf[:n], self._buf[n:]
        return out

    def recv(self, timeout=5.0):
        """Bir çarçawa okap, JSON bolsa obýekti gaýtarýar (close → None)."""
        self.sock.settimeout(timeout)
        head = self._read(2)
        opcode = head[0] & 0x0F
        length = head[1] & 0x7F
        if length == 126:
            length = struct.unpack('>H', self._read(2))[0]
        elif length == 127:
            length = struct.unpack('>Q', self._read(8))[0]
        payload = self._read(length) if length else b''
        if opcode == 0x8:
            return None
        if opcode == 0x9:
            self.send(None, opcode=0xA, raw=payload)
            return self.recv(timeout)
        try:
            return json.loads(payload.decode('utf-8'))
        except Exception:
            return {'raw': payload}

    def wait_for(self, kind, timeout=5.0):
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                msg = self.recv(max(0.2, deadline - time.time()))
            except (socket.timeout, TimeoutError):
                break
            if isinstance(msg, dict) and msg.get('type') == kind:
                return msg
        raise AssertionError('%s görnüşli habar gelmedi' % kind)

    def closed(self, timeout=3.0):
        """Serwer baglanyşygy ýapdymy?"""
        self.sock.settimeout(timeout)
        try:
            while True:
                head = self._read(2)
                if head[0] & 0x0F == 0x8:
                    return True
        except (ConnectionError, socket.timeout, TimeoutError, OSError):
            return True

    def close(self):
        try:
            self.send(None, opcode=0x8, raw=b'')
        except Exception:
            pass
        try:
            self.sock.close()
        except Exception:
            pass

    # ---------- hasaplar ----------

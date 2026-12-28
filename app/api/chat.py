"""Chat HTTP/WebSocket endpoint handlers."""

class ChatAPI:
    def ws_handshake(self, parsed):
        # Browser WebSocket handshakes carry Origin. Reject cross-origin
        # browser connections to prevent cross-site WebSocket hijacking.
        # Non-browser clients may omit Origin and still authenticate by ticket.
        origin = self.headers.get('Origin')
        if origin:
            # Bozuk Origin (mes.: `https://[`) urlparse-da ValueError öndürýär;
            # ony 403 bilen ret etmeli, ýogsam işleýji ýykylyp 502 gaýtarylýar.
            try:
                origin_url = urlparse(origin)
                request_host = (self.headers.get('Host') or '').strip().lower()
                origin_ok = (origin_url.scheme in ('http', 'https') and origin_url.netloc
                             and origin_url.netloc.lower() == request_host
                             and not origin_url.username and not origin_url.password
                             and not origin_url.path and not origin_url.params
                             and not origin_url.query and not origin_url.fragment)
            except ValueError:
                origin_ok = False
            if not origin_ok:
                return self._send_json(403, {'error': 'WebSocket origin rugsat berilmedi'})
        query = parse_qs(parsed.query)
        ticket = (query.get('ticket') or [''])[0]
        token = (query.get('token') or [''])[0]
        room = (query.get('room') or [''])[0]
        user = None
        if ticket:
            # Täze, howpsuz ýol: bir gezeklik, gysga ömürli bilet (Bearer gerek däl)
            with db(immediate=True) as conn:
                uid = ws_tickets.consume(conn, ticket)
                if uid:
                    urow = conn.execute('SELECT * FROM users WHERE id = ?', (uid,)).fetchone()
                    user = dict(urow) if urow else None
            if not user:
                return self._send_json(401, {'error': 'bilet nädogry ýa-da möhleti gutardy'})
        elif token and cfg.WS_ALLOW_TOKEN:
            # Gabatlyk üçin: köne usul (token URL-de) — BILIM_WS_ALLOW_TOKEN=0 bilen ýapylýar
            user = user_for_token(token)
        if not user:
            return self._send_json(401, {'error': 'giriş talap edilýär'})
        key = self.headers.get('Sec-WebSocket-Key')
        if not key or self.headers.get('Upgrade', '').lower() != 'websocket':
            return self._send_json(400, {'error': 'upgrade required'})

        # Baglanyşyk çäkleri: bir otagda we umumy iň köp birikme
        if ws_total_clients() >= cfg.WS_TOTAL_MAX:
            return self._send_json(503, {'error': 'Serwerde boş ýer ýok, birazdan synanyşyň'})
        if room and ws_room_full(room):
            return self._send_json(503, {'error': 'Otag doldy, birazdan synanyşyň'})

        accept = base64.b64encode(hashlib.sha1((key + WS_GUID).encode()).digest()).decode()
        self.send_response(101, 'Switching Protocols')
        self.send_header('Upgrade', 'websocket')
        self.send_header('Connection', 'Upgrade')
        self.send_header('Sec-WebSocket-Accept', accept)
        self.end_headers()

        client = Client(self.wfile, user)
        if room in content_rooms():
            ws_join(client, room)
        try:
            self.ws_loop(client)
        finally:
            ws_leave(client)
            client.alive = False
            self.close_connection = True
            applog.info('ws.disconnect', uid=user['id'])


    def ws_loop(self, client):
        reader = self.rfile
        while client.alive:
            head = reader.read(2)
            if not head or len(head) < 2:
                break
            first, second = head[0], head[1]
            opcode = first & 0x0F
            masked = second & 0x80
            length = second & 0x7F
            if length == 126:
                raw = reader.read(2)
                if len(raw) < 2:
                    break
                length = struct.unpack('>H', raw)[0]
            elif length == 127:
                raw = reader.read(8)
                if len(raw) < 8:
                    break
                length = struct.unpack('>Q', raw)[0]
            if length > cfg.WS_MAX_PAYLOAD:
                # Örän uly çarçawa — baglanyşyk ýapylýar (ýat çäkden aşmaz)
                applog.warn('ws.oversized_frame', uid=client.user['id'], size=int(length))
                client.send_control(0x8)
                break
            if not masked:
                # RFC 6455: müşderi çarçuwalary maskaly bolmaly
                applog.warn('ws.unmasked_frame', uid=client.user['id'])
                break
            mask = reader.read(4)
            payload = reader.read(length) if length else b''
            if len(payload) < length:
                break
            payload = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))

            if opcode == 0x8:
                break
            if opcode == 0x9:
                client.send_control(0xA, payload)
                continue
            if opcode == 0xA:
                client.last_pong = time.time()
                continue
            if opcode in (0x1, 0x0):
                client.last_pong = time.time()
                try:
                    msg = json.loads(payload.decode('utf-8', 'replace'))
                except Exception:
                    continue
                if isinstance(msg, dict):
                    self.ws_message(client, msg)


    def _ws_rate_ok(self, user_id):
        """Otly habar/hereket çägi (her ulanyja, SQLite esasyly)."""
        try:
            with db() as conn:
                return rl_allow(conn, 'chat_u', user_id)
        except Exception:
            return True


    def ws_message(self, client, msg):
        kind = msg.get('type')
        if kind not in ('message', 'vote', 'typing', 'switch'):
            return
        if kind in ('message', 'vote') and not self._ws_rate_ok(client.user['id']):
            client.send({'type': 'error', 'error': 'Kän habar iberdiňiz, birazdan synanyşyň'})
            return
        if kind == 'message':
            if not client.room:
                return
            name = msg.get('kind') or 'text'
            if name not in MESSAGE_KINDS:
                name = 'text'
            text = str(msg.get('text', '')).strip()[:600]
            meta = msg.get('meta') if isinstance(msg.get('meta'), dict) else {}
            if name == 'text' and not text:
                return
            if name in ('image', 'video', 'file', 'audio') and not str(meta.get('url', '')).strip():
                return
            if name == 'location' and (meta.get('lat') is None or meta.get('lng') is None):
                return
            if name == 'poll':
                opts = [str(o).strip()[:80] for o in (meta.get('options') or []) if str(o).strip()][:6]
                if not text or len(opts) < 2:
                    return
                meta = {'options': opts, 'votes': [0] * len(opts), 'voters': {}}
            message = save_message(client.room, client.user, text, name, meta)
            ws_broadcast(client.room, {'type': 'message', 'room': client.room, 'message': message})
        elif kind == 'vote':
            if not client.room:
                return
            try:
                msg_id = int(msg.get('id'))
                option = int(msg.get('option'))
            except Exception:
                return
            updated = apply_poll_vote(msg_id, client.user['id'], option, room=client.room)
            if updated:
                ws_broadcast(client.room, {'type': 'poll', 'room': client.room, 'message': updated})
        elif kind == 'typing':
            if client.room:
                ws_broadcast(client.room,
                             {'type': 'typing', 'room': client.room, 'name': client.user['name']},
                             exclude=client)
        elif kind == 'switch':
            room = str(msg.get('room', ''))
            if room in content_rooms() and room != client.room:
                if ws_room_full(room):
                    client.send({'type': 'error', 'error': 'Otag doldy'})
                    return
                ws_leave(client)
                ws_join(client, room)


# ----------------------------------------------------------------------

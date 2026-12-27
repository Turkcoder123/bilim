"""Çat (WebSocket): auth, otag, habar çäkleri, poll ses berişi, sahypalama."""
import json
import unittest

from _support import TestServer, WsClient

ROOM = 'General Chat'


class ChatTest(unittest.TestCase):
    server = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer(BILIM_WS_MAX_PAYLOAD='4096')
        cls.t1, cls.u1 = cls.server.login('chat-a@example.com')
        cls.t2, cls.u2 = cls.server.login('chat-b@example.com')

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def connect(self, token, room=ROOM):
        return WsClient(self.server.port, token, room)

    def test_ws_requires_valid_token(self):
        ws = WsClient(self.server.port, 'not-a-real-token', ROOM)
        self.assertFalse(ws.open)
        self.assertIn('401', ws.handshake)
        ws.close()

    def test_join_receives_history_and_presence(self):
        ws = self.connect(self.t1)
        self.assertTrue(ws.open, ws.handshake)
        try:
            history = ws.wait_for('history')
            self.assertEqual(history['room'], ROOM)
            self.assertIsInstance(history['messages'], list)
            presence = ws.wait_for('presence')
            self.assertGreaterEqual(presence['online'], 1)
        finally:
            ws.close()

    def test_message_is_broadcast_to_room(self):
        a = self.connect(self.t1)
        b = self.connect(self.t2)
        try:
            a.wait_for('history')
            b.wait_for('history')
            a.send({'type': 'message', 'kind': 'text', 'text': 'salam chat'})
            got = b.wait_for('message')
            self.assertEqual(got['message']['text'], 'salam chat')
            self.assertEqual(got['message']['user'], self.u1['id'])
            self.assertEqual(got['room'], ROOM)
            # Taryha-da ýazylýar
            rows = self.server.sql('SELECT text FROM messages WHERE room = ? AND text = ?',
                                   (ROOM, 'salam chat'), fetch=True)
            self.assertTrue(rows)
        finally:
            a.close()
            b.close()

    def test_unknown_kind_is_normalised_and_empty_text_ignored(self):
        a = self.connect(self.t1)
        try:
            a.wait_for('history')
            a.send({'type': 'message', 'kind': 'evil-kind', 'text': 'normallaşdyrylan'})
            got = a.wait_for('message')
            self.assertEqual(got['message']['kind'], 'text')
            a.send({'type': 'message', 'kind': 'text', 'text': '   '})
            a.send({'type': 'delete-everything'})
            a.send({'type': 'message', 'kind': 'text', 'text': 'soňky habar'})
            got = a.wait_for('message')
            self.assertEqual(got['message']['text'], 'soňky habar')
        finally:
            a.close()

    def test_poll_vote_is_scoped_to_room(self):
        a = self.connect(self.t1)
        b = self.connect(self.t2, room='English Lovers')
        try:
            a.wait_for('history')
            a.send({'type': 'message', 'kind': 'poll', 'text': 'Haýsy?',
                    'meta': {'options': ['Bir', 'Iki']}})
            poll = a.wait_for('message')['message']
            self.assertEqual(poll['meta']['votes'], [0, 0])
            # Başga otagdaky müşderi ses berip bilmeýär
            b.wait_for('history')
            b.send({'type': 'vote', 'id': poll['id'], 'option': 0})
            a.send({'type': 'message', 'kind': 'text', 'text': 'arakesme'})
            a.wait_for('message')
            row = self.server.sql('SELECT meta FROM messages WHERE id = ?', (poll['id'],),
                                  fetch=True)[0]
            self.assertEqual(json.loads(row['meta'])['votes'], [0, 0])
            # Şol otagdaky müşderi ses berip bilýär
            a.send({'type': 'vote', 'id': poll['id'], 'option': 1})
            updated = a.wait_for('poll')
            self.assertEqual(updated['message']['meta']['votes'], [0, 1])
        finally:
            a.close()
            b.close()

    def test_oversized_frame_closes_connection(self):
        ws = self.connect(self.t1)
        try:
            ws.wait_for('history')
            ws.send({'type': 'message', 'kind': 'text', 'text': 'x' * 6000})
            self.assertTrue(ws.closed(timeout=4.0))
        finally:
            ws.close()

    def test_history_pagination_endpoint(self):
        import urllib.request
        token = self.t1
        base = '/api/rooms/messages?room=%s' % urllib.request.quote(ROOM)
        first = self.server.ok('GET', base + '&limit=2', token=token)
        self.assertTrue(first['ok'])
        self.assertLessEqual(len(first['messages']), 2)
        if first['oldest']:
            older = self.server.ok('GET', base + '&limit=2&before=%d' % first['oldest'], token=token)
            self.assertTrue(older['ok'])
            self.assertLessEqual(len(older['messages']), 2)
        status, _ = self.server.request('GET', base)
        self.assertEqual(status, 401)
        status, _ = self.server.request('GET', '/api/rooms/messages?room=nope', token=token)
        self.assertEqual(status, 400)

    # ---------- WS auth: bir gezeklik bilet (P1) ----------
    def ticket(self, token):
        return self.server.ok('POST', '/api/ws/ticket', {}, token=token)['ticket']

    def test_ticket_connection(self):
        ticket = self.ticket(self.t1)
        ws = WsClient(self.server.port, '', ROOM)
        ws.close()
        ws = self.connect_ticket(ticket)
        self.assertTrue(ws.open, ws.handshake)
        try:
            self.assertEqual(ws.wait_for('history')['room'], ROOM)
        finally:
            ws.close()

    def test_ticket_is_single_use_and_not_the_session_token(self):
        ticket = self.ticket(self.t1)
        self.assertNotIn(self.t1, ticket)
        first = self.connect_ticket(ticket)
        self.assertTrue(first.open, first.handshake)
        first.close()
        second = self.connect_ticket(ticket)
        self.assertFalse(second.open, 'bilet ikinji gezek ulanyldy')
        self.assertIn('401', second.handshake)
        second.close()

    def test_ticket_requires_auth_and_expires(self):
        status, _ = self.server.request('POST', '/api/ws/ticket', {})
        self.assertEqual(status, 401)
        ticket = self.ticket(self.t1)
        self.server.sql('UPDATE ws_tickets SET expires = ? WHERE ticket = ?', (1, ticket))
        ws = self.connect_ticket(ticket)
        self.assertFalse(ws.open)
        self.assertIn('401', ws.handshake)
        ws.close()
        ws = self.connect_ticket('ýok-bilet')
        self.assertFalse(ws.open)
        ws.close()

    def test_logout_revokes_unused_tickets(self):
        tok, _ = self.server.login('chat-logout@example.com')
        ticket = self.ticket(tok)
        self.server.ok('POST', '/api/logout', {}, token=tok)
        ws = self.connect_ticket(ticket)
        self.assertFalse(ws.open, 'çykyşdan soň bilet işleýär')
        ws.close()

    def test_token_in_url_can_be_disabled(self):
        srv = TestServer(BILIM_WS_ALLOW_TOKEN='0')
        try:
            tok, _ = srv.login('chat-ticketon@example.com')
            old = WsClient(srv.port, tok, ROOM)
            self.assertFalse(old.open, 'token bilen WS açyldy (BILIM_WS_ALLOW_TOKEN=0)')
            old.close()
            ticket = srv.ok('POST', '/api/ws/ticket', {}, token=tok)['ticket']
            ws = WsClient(srv.port, ticket, ROOM)   # ikinji parametr => ?token=
            ws.close()
            ws = WsClient(srv.port, '', ROOM, ticket=ticket)
            self.assertTrue(ws.open, ws.handshake)
            ws.close()
        finally:
            srv.stop()

    def connect_ticket(self, ticket):
        return WsClient(self.server.port, '', ROOM, ticket=ticket)


if __name__ == '__main__':
    unittest.main()

"""Unit tests for the extracted content service."""
import json
import sqlite3
import unittest

from app.services.content import row_content, content_list, save_content


class ContentServiceTest(unittest.TestCase):
    def setUp(self):
        self.conn = sqlite3.connect(':memory:')
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("""
            CREATE TABLE content (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                kind TEXT NOT NULL, key TEXT NOT NULL, title TEXT NOT NULL,
                data TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0,
                created INTEGER NOT NULL, updated INTEGER NOT NULL,
                owner_id INTEGER, owner_name TEXT, owner_role TEXT
            )
        """)

    def tearDown(self):
        self.conn.close()

    def test_save_and_list_content_sanitizes_svg(self):
        raw = '<path d="M0 0" onload="alert(1)"/><script>alert(1)</script>'
        row, error = save_content(
            self.conn, 'event', {'title': 'SVG event', 'svg': raw},
            owner={'id': 7, 'name': 'Owner', 'role': 'owner'},
        )
        self.assertIsNone(error)
        stored = json.loads(row['data'])
        self.assertIn('<path', stored['svg'])
        self.assertNotIn('onload', stored['svg'])
        self.assertNotIn('script', stored['svg'])
        listed = content_list(self.conn, 'event')
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0]['_owner']['id'], 7)
        self.assertEqual(listed[0]['title'], 'SVG event')

    def test_legacy_row_serialization_sanitizes_svg(self):
        self.conn.execute(
            'INSERT INTO content(kind, key, title, data, sort, created, updated) '
            'VALUES (?, ?, ?, ?, ?, ?, ?)',
            ('game', 'legacy', 'Legacy game',
             json.dumps({'title': 'Legacy game', 'svg': '<script>alert(1)</script><circle r="3"/>'}),
             0, 1, 1),
        )
        row = self.conn.execute('SELECT * FROM content').fetchone()
        result = row_content(row)
        self.assertIn('<circle', result['svg'])
        self.assertNotIn('script', result['svg'])

    def test_unknown_content_kind_is_rejected(self):
        row, error = save_content(self.conn, 'unknown', {'title': 'Invalid'})
        self.assertIsNone(row)
        self.assertTrue(error)


if __name__ == '__main__':
    unittest.main()

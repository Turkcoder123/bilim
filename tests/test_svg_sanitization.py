"""Stored SVG sanitization tests."""
import unittest

from app.security.svg import sanitize_svg_fragment


class SvgSanitizationTest(unittest.TestCase):
    def test_keeps_safe_geometry(self):
        raw = '<path d="M1 2 L3 4" fill="none" stroke="#123456" stroke-width="2"/>'
        result = sanitize_svg_fragment(raw)
        self.assertIn('<path', result)
        self.assertIn('stroke="#123456"', result)
        self.assertIn('stroke-width="2"', result)

    def test_removes_script_event_handlers_and_external_references(self):
        raw = (
            '<path d="M0 0" onload="alert(1)" fill="url(https://evil.example/x)"/>'
            '<script>alert(1)</script>'
            '<foreignObject><iframe src="https://evil.example"></iframe></foreignObject>'
        )
        result = sanitize_svg_fragment(raw)
        self.assertIn('<path', result)
        self.assertNotIn('onload', result)
        self.assertNotIn('url(', result)
        self.assertNotIn('script', result)
        self.assertNotIn('foreignObject', result)
        self.assertNotIn('iframe', result)

    def test_malformed_and_oversized_fragments_are_rejected(self):
        self.assertEqual(sanitize_svg_fragment('<path>'), '')
        self.assertEqual(sanitize_svg_fragment('<path d="x"/>', max_length=3), '')

    def test_non_string_values_are_rejected(self):
        self.assertEqual(sanitize_svg_fragment({'path': 'x'}), '')


if __name__ == '__main__':
    unittest.main()

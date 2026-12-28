"""Allowlist sanitizer for inline SVG fragments stored in portal content."""
import re
import xml.etree.ElementTree as ET

_ALLOWED_TAGS = {
    'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'g',
}
_ALLOWED_ATTRIBUTES = {
    'd', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
    'fill-rule', 'clip-rule', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y',
    'x1', 'x2', 'y1', 'y2', 'width', 'height', 'points', 'transform',
    'opacity', 'fill-opacity', 'stroke-opacity',
}
_UNSAFE_VALUE = re.compile(r'(?:javascript:|data:|https?:|url\\s*\\(|//)', re.I)


def sanitize_svg_fragment(value, max_length=12000):
    """Return only simple geometry SVG markup; unsafe or malformed input becomes empty."""
    if not isinstance(value, str):
        return ''
    raw = value.strip()
    if not raw or len(raw) > max_length:
        return ''
    try:
        root = ET.fromstring('<root>' + raw + '</root>')
    except (ET.ParseError, ValueError):
        return ''

    def clean(element):
        if not isinstance(element.tag, str):
            return None
        tag = element.tag.rsplit('}', 1)[-1].lower()
        if tag not in _ALLOWED_TAGS:
            return None
        safe = ET.Element(tag)
        for raw_name, raw_value in element.attrib.items():
            name = raw_name.rsplit('}', 1)[-1].lower()
            value = str(raw_value).strip()
            if name not in _ALLOWED_ATTRIBUTES or len(value) > 2000:
                continue
            if _UNSAFE_VALUE.search(value):
                continue
            safe.set(name, value)
        for child in element:
            sanitized = clean(child)
            if sanitized is not None:
                safe.append(sanitized)
        return safe

    output = []
    for child in root:
        sanitized = clean(child)
        if sanitized is not None:
            output.append(ET.tostring(sanitized, encoding='unicode', short_empty_elements=True))
    return ''.join(output)

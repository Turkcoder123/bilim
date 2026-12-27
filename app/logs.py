"""Gurluşly log — her setir JSON (stderr).

Hiç haçan ýazylmaýar: parol, sessiýa tokeni, API açar, tassyklama kody.
`log_event()` diňe berlen meýdanlary ýazýar; `path` arassalanýar
(sorag setiri, `?token=...` aýrylýar).
"""
import json
import re
import secrets
import sys
import time

_SECRET_RE = re.compile(r'(token|code|password|pass|key|secret|authorization)=([^&\s]+)', re.I)


def request_id():
    return secrets.token_hex(6)


def clean_path(path):
    """URL-den sorag setirini aýyrýar (token/kod loga düşmez)."""
    text = str(path or '')
    text = text.split('#', 1)[0]
    return text.split('?', 1)[0][:200]


def redact(text):
    """Erkin tekstdäki `token=...`, `code=...` ýaly bölekleri gizleýär."""
    return _SECRET_RE.sub(r'\1=***', str(text or ''))


def log_event(level, event, **fields):
    rec = {'ts': int(time.time() * 1000), 'level': str(level), 'event': str(event)}
    for key, val in fields.items():
        if val is None:
            continue
        if key in ('token', 'password', 'code', 'secret', 'key'):
            continue
        rec[key] = val
    try:
        sys.stderr.write(json.dumps(rec, ensure_ascii=False, default=str)[:2000] + '\n')
        sys.stderr.flush()
    except Exception:
        pass
    return rec


def info(event, **fields):
    return log_event('info', event, **fields)


def warn(event, **fields):
    return log_event('warn', event, **fields)


def error(event, **fields):
    return log_event('error', event, **fields)

"""Giriş maglumatlaryny barlamak: geografik koordinatalar we sanlar.

Esasy düzgün: `NaN`, `Infinity`, aralykdan çykan sanlar we san däl bahalar
kabul edilmeýär — olar hasaplamada «dogry görünýän» netije berip bilýär
(meselem: 37.95 + 360 = 397.95 → haversine boýunça 0 metr).
"""
import math


def _finite(value):
    """San (float) hökmünde çaklaýar; `NaN`/`Infinity`/tekst → None."""
    if isinstance(value, bool) or value is None:
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(num):
        return None
    return num


def coord_lat(value):
    """Giňlik: -90..+90. Näsazlyk bolsa None."""
    num = _finite(value)
    if num is None or num < -90.0 or num > 90.0:
        return None
    return num


def coord_lng(value):
    """Uzunlyk: -180..+180. Näsazlyk bolsa None."""
    num = _finite(value)
    if num is None or num < -180.0 or num > 180.0:
        return None
    return num


def coords_pair(lat, lng):
    """(lat, lng) → (lat, lng) ýa-da None."""
    a = coord_lat(lat)
    b = coord_lng(lng)
    if a is None or b is None:
        return None
    return a, b


def score_int(value, lo, hi):
    """Gatnaşyk/oyun netijesi üçin bitewi san (aralykdan çyksa None)."""
    if isinstance(value, bool) or value is None:
        return None
    try:
        num = int(value)
    except (TypeError, ValueError):
        return None
    if num < lo or num > hi:
        return None
    return num

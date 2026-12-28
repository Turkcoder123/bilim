"""Role-based permission catalog and pure permission helpers."""
import json

# ----------------------------------------------------------------------
# Izinler (permissions): rol deslapky hukuklary + ulanyjynyň / kodunyň grant-deny
# ----------------------------------------------------------------------
PERM_CATALOG = (
    {'id': 'content.course', 'label': 'Kurslar', 'group': 'Mazmun'},
    {'id': 'content.lesson', 'label': 'Wideo sapaklar', 'group': 'Mazmun'},
    {'id': 'content.exam', 'label': 'Synaglar', 'group': 'Mazmun'},
    {'id': 'content.book', 'label': 'Kitaplar', 'group': 'Mazmun'},
    {'id': 'content.event', 'label': 'Çäreler', 'group': 'Mazmun'},
    {'id': 'content.game', 'label': 'Kiçi oýunlar', 'group': 'Mazmun'},
    {'id': 'content.room', 'label': 'Çat otaglar', 'group': 'Mazmun'},
    {'id': 'content.share', 'label': 'Mazmuny paýlaşmak (ortak erişim)', 'group': 'Mazmun'},
    {'id': 'attendance.manage', 'label': 'Ýoklamany elle bellemek', 'group': 'Ýoklama'},
    {'id': 'attendance.session', 'label': 'Canly ýoklama sessiýasy (QR/kod)', 'group': 'Ýoklama'},
    {'id': 'exam.codes', 'label': 'Synag kodlaryny görmek', 'group': 'Synag'},
    {'id': 'codes.manage', 'label': 'Access code döretmek', 'group': 'Dolandyryş'},
    {'id': 'codes.admin', 'label': 'Admin kody döretmek (diňe Baş ýönetim)', 'group': 'Dolandyryş'},
    {'id': 'users.view', 'label': 'Ulanyjylary görmek', 'group': 'Dolandyryş'},
    {'id': 'users.role', 'label': 'Rol bellemek', 'group': 'Dolandyryş'},
    {'id': 'users.perms', 'label': 'Izin bellemek', 'group': 'Dolandyryş'},
    {'id': 'enrollments.manage', 'label': 'Kurs ýazylmalaryny dolandyrmak', 'group': 'Dolandyryş'},
    {'id': 'logs.view', 'label': 'Hereket loglaryny görmek', 'group': 'Loglar'},
    {'id': 'logs.all', 'label': 'Ähli ulanyjylaryň loglaryny görmek', 'group': 'Loglar'},
)
PERM_IDS = tuple(p['id'] for p in PERM_CATALOG)

ROLE_PERMS = {
    'owner': set(PERM_IDS),
    'admin': set(PERM_IDS) - {'codes.admin'},
    'teacher': {
        'content.course', 'content.lesson', 'content.exam', 'content.book',
        'content.event', 'content.game', 'content.share',
        'attendance.manage', 'attendance.session', 'exam.codes',
    },
    'student': set(),
}


def _perm_lists(raw):
    """`perms` JSON-y (ýa-da dict) → (grant, deny) sanawlary."""
    if isinstance(raw, str):
        try:
            raw = json.loads(raw or '{}')
        except Exception:
            raw = {}
    grant, deny = set(), set()
    if isinstance(raw, dict):
        for key, target in (('grant', grant), ('deny', deny), ('perms', grant)):
            val = raw.get(key)
            if isinstance(val, (list, tuple, set)):
                target.update(str(x) for x in val if str(x) in PERM_IDS)
    elif isinstance(raw, (list, tuple, set)):
        grant.update(str(x) for x in raw if str(x) in PERM_IDS)
    return grant, deny


def effective_perms(role, raw=None):
    """Rol deslapky hukuklary + grant − deny (owner hemişe ählisi)."""
    base = set(ROLE_PERMS.get(role or 'student', set()))
    if (role or '') == 'owner':
        return base
    grant, deny = _perm_lists(raw)
    return (base | grant) - deny


def user_perms(user):
    if not user:
        return set()
    return effective_perms(user.get('role') or 'student', user.get('perms') or '{}')


def has_perm(user, *needed):
    if not user:
        return False
    have = user_perms(user)
    return all(p in have for p in needed)


def perm_payload(role, raw=None):
    """Ulanyjy/kod üçin UI-a beriljek izin maglumaty."""
    grant, deny = _perm_lists(raw)
    return {'perms': sorted(effective_perms(role, raw)), 'grant': sorted(grant), 'deny': sorted(deny)}


def clean_perm_input(value):
    """Kod/ulanyjy üçin girizilen izinleri arassala → {'perms': [...], 'deny': [...]}."""
    grant, deny = _perm_lists(value)
    return {'perms': sorted(grant), 'deny': sorted(deny)}

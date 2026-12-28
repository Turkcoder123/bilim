"""SMTP email verification delivery helpers."""
import json
import os
import smtplib
import ssl
import threading
from email.message import EmailMessage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# ----------------------------------------------------------------------
# E-poçta tassyklaýyş kody (SMTP). Açar diňe serwerde: mail.local.json
# ýa-da BILIM_SMTP_* daşky gurşaw üýtgeýänleri. BILIM_MAIL_DEV=1 bolsa
# hat iberilmeýär, kod jogapda gaýtarylýar ( synag/önümçilik däl).
# ----------------------------------------------------------------------
def _mail_config():
    cfg = {'host': 'smtp.gmail.com', 'port': 587, 'user': '', 'password': '', 'from': '', 'dev': False}
    try:
        with open(os.path.join(ROOT, 'mail.local.json'), 'r', encoding='utf-8') as fh:
            local = json.load(fh)
        if isinstance(local, dict):
            for k in ('host', 'user', 'password', 'from'):
                if isinstance(local.get(k), str) and local[k]:
                    cfg[k] = local[k]
            if local.get('port'):
                try:
                    cfg['port'] = int(local['port'])
                except (TypeError, ValueError):
                    pass
    except Exception:
        pass
    cfg['host'] = os.environ.get('BILIM_SMTP_HOST', cfg['host'])
    try:
        cfg['port'] = int(os.environ.get('BILIM_SMTP_PORT', cfg['port']) or 587)
    except (TypeError, ValueError):
        cfg['port'] = 587
    cfg['user'] = os.environ.get('BILIM_SMTP_USER', cfg['user'])
    cfg['password'] = os.environ.get('BILIM_SMTP_PASS', cfg['password'])
    cfg['from'] = os.environ.get('BILIM_MAIL_FROM', cfg['from'] or cfg['user'])
    dev = os.environ.get('BILIM_MAIL_DEV', '')
    cfg['dev'] = dev.strip().lower() in ('1', 'true', 'yes', 'on')
    return cfg


MAIL_CFG = _mail_config()
MAIL_ENABLED = bool(MAIL_CFG['dev'] or (MAIL_CFG['user'] and MAIL_CFG['password']))

CODE_TTL_MS = 10 * 60 * 1000          # kod 10 minut ýaraýar
CODE_RESEND_MS = 45 * 1000            # täzeden ibermek üçin arakesme
CODE_MAX_ATTEMPTS = 5                 # nädogry synanyşyk çägi
CODE_LOCK = threading.Lock()


def mail_text(code, minutes):
    return (
        'Salam!\n\n'
        'BILIM Education Center portalyna giriş üçin tassyklaýyş kodyňyz:\n\n'
        '    %s\n\n'
        'Kod %d minutdan soň güýjüni ýitirýär.\n'
        'Bu soragy siz ibermedik bolsaňyz, hatyňyzy äsgermäň — parolyňyz üýtgänok.\n\n'
        'BILIM Education Center\n' % (code, minutes)
    )


def send_mail_code(to_email, code):
    """6 sanly kody SMTP (Gmail) arkaly iberýär. Ýalňyşlyk bolsa ýokaryk atýar."""
    msg = EmailMessage()
    msg['Subject'] = 'BILIM — giriş tassyklaýyş kody'
    msg['From'] = MAIL_CFG['from'] or MAIL_CFG['user']
    msg['To'] = to_email
    msg.set_content(mail_text(code, CODE_TTL_MS // 60000))
    ctx = ssl.create_default_context()
    if int(MAIL_CFG['port']) == 465:
        with smtplib.SMTP_SSL(MAIL_CFG['host'], 465, timeout=25, context=ctx) as smtp:
            smtp.login(MAIL_CFG['user'], MAIL_CFG['password'])
            smtp.send_message(msg)
    else:
        with smtplib.SMTP(MAIL_CFG['host'], int(MAIL_CFG['port']), timeout=25) as smtp:
            smtp.ehlo()
            smtp.starttls(context=ctx)
            smtp.ehlo()
            smtp.login(MAIL_CFG['user'], MAIL_CFG['password'])
            smtp.send_message(msg)

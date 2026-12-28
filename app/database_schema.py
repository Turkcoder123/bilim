"""BILIM SQLite database schema. Kept separate from HTTP and API handlers."""

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  created INTEGER NOT NULL,
  code TEXT,
  perms TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS progress (
  user_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  code TEXT, title TEXT NOT NULL, sub TEXT, level TEXT,
  modules INTEGER NOT NULL, fig TEXT,
  author_id INTEGER, author_name TEXT, created INTEGER
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL, date TEXT, svg TEXT,
  author_id INTEGER, author_name TEXT, created INTEGER
);
CREATE TABLE IF NOT EXISTS room_members (
  user_id INTEGER NOT NULL, room TEXT NOT NULL, created INTEGER,
  PRIMARY KEY (user_id, room),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT NOT NULL, user_id INTEGER,
  name TEXT NOT NULL, text TEXT NOT NULL, ts INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text', meta TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_messages_room ON messages(room, id);
CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  course TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'present',
  note TEXT NOT NULL DEFAULT '',
  marked_by INTEGER,
  created INTEGER NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_attendance_user ON attendance(user_id, date);
CREATE TABLE IF NOT EXISTS email_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  role TEXT,
  pw_salt TEXT,
  pw_hash TEXT,
  access_code TEXT
);
CREATE TABLE IF NOT EXISTS access_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  code_hash TEXT,
  role TEXT NOT NULL DEFAULT 'student',
  purpose TEXT NOT NULL DEFAULT 'invite',
  uses_total INTEGER NOT NULL DEFAULT 1,
  uses_left INTEGER NOT NULL DEFAULT 1,
  expires INTEGER NOT NULL,
  created_by INTEGER,
  created_by_name TEXT,
  created INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  course_id TEXT,
  meta TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_access_codes_created ON access_codes(created);
CREATE TABLE IF NOT EXISTS content (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  key TEXT,
  title TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  sort INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  owner_id INTEGER,
  owner_name TEXT,
  owner_role TEXT
);
CREATE INDEX IF NOT EXISTS idx_content_kind ON content(kind, sort, id);
CREATE TABLE IF NOT EXISTS enrollments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  course_id TEXT NOT NULL,
  teacher TEXT NOT NULL DEFAULT '',
  cls TEXT NOT NULL DEFAULT '',
  cls_id TEXT NOT NULL DEFAULT '',
  time TEXT NOT NULL DEFAULT '',
  room TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_enroll_user_course ON enrollments(user_id, course_id);
CREATE TABLE IF NOT EXISTS content_shares (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  can_edit INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER,
  created INTEGER NOT NULL,
  UNIQUE(content_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_content_shares_user ON content_shares(user_id);
CREATE TABLE IF NOT EXISTS att_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  course_id TEXT NOT NULL DEFAULT '',
  course_title TEXT NOT NULL DEFAULT '',
  cls TEXT NOT NULL DEFAULT '',
  cls_id TEXT NOT NULL DEFAULT '',
  teacher_id INTEGER,
  teacher_name TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL DEFAULT '',
  starts INTEGER NOT NULL,
  ends INTEGER NOT NULL,
  geo_on INTEGER NOT NULL DEFAULT 1,
  lat REAL,
  lng REAL,
  radius_m INTEGER NOT NULL DEFAULT 80,
  status TEXT NOT NULL DEFAULT 'open',
  closed_at INTEGER,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_att_sessions_status ON att_sessions(status, ends);
CREATE TABLE IF NOT EXISTS att_marks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'present',
  method TEXT NOT NULL DEFAULT 'code',
  lat REAL,
  lng REAL,
  distance_m INTEGER,
  note TEXT NOT NULL DEFAULT '',
  marked_by INTEGER,
  created INTEGER NOT NULL,
  UNIQUE(session_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_att_marks_user ON att_marks(user_id, created);
CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  user_id INTEGER,
  email TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  entity TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '{}',
  ip TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_activity_ts ON activity_log(ts);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log(user_id, ts);
CREATE TABLE IF NOT EXISTS exam_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  exam_key TEXT NOT NULL,
  exam_title TEXT NOT NULL DEFAULT '',
  started INTEGER NOT NULL,
  ends INTEGER NOT NULL,
  order_json TEXT NOT NULL DEFAULT '[]',
  answers_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open',
  score INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  finished INTEGER
);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_user ON exam_attempts(user_id, started);
CREATE TABLE IF NOT EXISTS xp_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  event_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  amount INTEGER NOT NULL,
  entity TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  UNIQUE(user_id, event_id)
);
CREATE INDEX IF NOT EXISTS idx_xp_events_user ON xp_events(user_id, created);
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits ON rate_limits(key, ts);
CREATE TABLE IF NOT EXISTS uploads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  fname TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_uploads_user ON uploads(user_id, created);
CREATE TABLE IF NOT EXISTS progress_sessions (
  sid TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL DEFAULT '',
  started INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  created INTEGER NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_progress_sessions_user ON progress_sessions(user_id, kind, ref);
CREATE TABLE IF NOT EXISTS ws_tickets (
  ticket TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ws_tickets_expires ON ws_tickets(expires);
"""

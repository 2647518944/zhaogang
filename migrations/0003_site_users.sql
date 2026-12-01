PRAGMA foreign_keys = ON;

-- 访客用户：与后台管理员账号完全分离，仅用于网站前台的注册与登录。
CREATE TABLE IF NOT EXISTS site_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS site_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES site_users (id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_site_sessions_user ON site_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_site_sessions_expires ON site_sessions (expires_at);

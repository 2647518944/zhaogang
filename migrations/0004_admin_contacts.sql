PRAGMA foreign_keys = ON;

-- 管理员账号的找回联系方式。与登录凭据分开存放，便于单独更新，
-- 也让建表语句可以安全地重复执行（init-local-db 每次启动都会重跑全部迁移）。
CREATE TABLE IF NOT EXISTS admin_contacts (
  admin_id TEXT PRIMARY KEY REFERENCES admin_users (id) ON DELETE CASCADE,
  email TEXT,
  phone TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
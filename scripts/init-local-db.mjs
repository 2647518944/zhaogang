// 本地/单机环境的 SQLite 初始化：按顺序执行 migrations/*.sql。
// 用法：node --experimental-sqlite scripts/init-local-db.mjs [db-path]
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(import.meta.dirname, '..');
const dbPath =
  process.argv[2] || path.join(root, 'tmp', 'photoblock.sqlite');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const database = new DatabaseSync(dbPath);
database.exec('PRAGMA journal_mode = WAL');
database.exec('PRAGMA foreign_keys = ON');

const migrationDir = path.join(root, 'migrations');
for (const file of fs.readdirSync(migrationDir).sort()) {
  if (!file.endsWith('.sql')) continue;
  database.exec(fs.readFileSync(path.join(migrationDir, file), 'utf8'));
  console.log(`[init-local-db] applied ${file}`);
}

const tables = database
  .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
  .all();
console.log(
  `[init-local-db] ${dbPath} -> ${tables.map((row) => row.name).join(', ')}`,
);
database.close();

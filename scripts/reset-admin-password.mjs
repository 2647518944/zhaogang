import crypto from 'node:crypto';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

// 重置管理后台密码。后台只有一个管理员账号且未绑定邮箱，忘记密码时在服务器上运行本脚本：
//   pnpm run admin:reset                       交互输入新密码（只有一个账号时无需指定用户名）
//   pnpm run admin:reset -- --username <用户名>
// 数据库位置与服务一致，读取环境变量 DB_PATH。
// 生成的哈希与 worker/auth.ts 的 createPasswordHash 格式相同（PBKDF2-SHA256）。

const PBKDF2_ITERATIONS = 50_000;
const MIN_PASSWORD_LENGTH = 12;

const USAGE = `用法：node scripts/reset-admin-password.mjs [--username <用户名>] [--password <新密码>]
环境变量：DB_PATH（数据库路径）、ADMIN_NEW_PASSWORD（新密码，用于免交互执行）`;

function parseArgs(argv) {
  const options = { help: false, username: '', password: '' };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--username' || arg === '-u') {
      options.username = argv[index + 1] ?? '';
      index += 1;
    } else if (arg === '--password' || arg === '-p') {
      options.password = argv[index + 1] ?? '';
      index += 1;
    } else if (!arg.startsWith('-') && !options.username) {
      options.username = arg;
    } else {
      throw new Error(`无法识别的参数：${arg}\n\n${USAGE}`);
    }
  }
  return options;
}

let bufferedInput = '';
let skipLeadingNewline = false;

function takeBufferedLine() {
  const lineEnd = bufferedInput.search(/[\r\n]/);
  if (lineEnd < 0) return null;
  const line = bufferedInput.slice(0, lineEnd);
  const endedWithCarriageReturn = bufferedInput[lineEnd] === '\r';
  bufferedInput = bufferedInput.slice(lineEnd + 1);
  if (endedWithCarriageReturn && bufferedInput === '') {
    skipLeadingNewline = true;
  } else if (endedWithCarriageReturn && bufferedInput.startsWith('\n')) {
    bufferedInput = bufferedInput.slice(1);
  }
  return line;
}

// 读取一行输入。终端下隐藏输入内容，管道输入时按行读取。
function askLine(question, { hidden = false } = {}) {
  const stdin = process.stdin;
  const useRawMode =
    hidden && stdin.isTTY && typeof stdin.setRawMode === 'function';

  process.stdout.write(question);
  const buffered = takeBufferedLine();
  if (buffered !== null) {
    process.stdout.write('\n');
    return Promise.resolve(buffered);
  }

  stdin.setEncoding('utf8');
  if (useRawMode) stdin.setRawMode(true);
  stdin.resume();

  return new Promise((resolve) => {
    let value = '';
    const finish = () => {
      stdin.off('data', onData);
      stdin.off('end', onEnd);
      stdin.pause();
      if (useRawMode) stdin.setRawMode(false);
      process.stdout.write('\n');
      resolve(value);
    };
    const onEnd = () => finish();
    const onData = (chunk) => {
      let text = chunk;
      if (skipLeadingNewline) {
        skipLeadingNewline = false;
        if (text.startsWith('\n')) text = text.slice(1);
      }
      for (let index = 0; index < text.length; index += 1) {
        const char = text[index];
        if (char === '\r' || char === '\n') {
          // Windows 换行是 \r\n，回车后紧跟的换行属于同一行结尾，不当作空行。
          let rest = text.slice(index + 1);
          if (char === '\r' && rest.startsWith('\n')) rest = rest.slice(1);
          bufferedInput += rest;
          if (!useRawMode && char === '\r' && bufferedInput === '') {
            skipLeadingNewline = true;
          }
          return finish();
        }
        if (useRawMode && char === '\u0003') {
          stdin.setRawMode(false);
          process.stdout.write('\n');
          process.exit(130);
        }
        if (useRawMode && (char === '\u007f' || char === '\b')) {
          value = value.slice(0, -1);
          continue;
        }
        value += char;
      }
    };
    stdin.on('data', onData);
    stdin.on('end', onEnd);
  });
}

function createPasswordHash(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.pbkdf2Sync(
    password,
    salt,
    PBKDF2_ITERATIONS,
    32,
    'sha256',
  );
  return [
    'pbkdf2_sha256',
    String(PBKDF2_ITERATIONS),
    salt.toString('base64url'),
    derived.toString('base64url'),
  ].join('$');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const databasePath =
    process.env.DB_PATH || '/srv/photoblock/shared/photoblock.sqlite';
  if (!fs.existsSync(databasePath)) {
    throw new Error(
      `找不到数据库文件：${databasePath}，请用环境变量 DB_PATH 指定`,
    );
  }

  const database = new DatabaseSync(databasePath);
  try {
    database.exec('PRAGMA busy_timeout = 5000');

    const usernames = database
      .prepare('SELECT username FROM admin_users ORDER BY created_at, username')
      .all()
      .map((row) => String(row.username));

    if (usernames.length === 0) {
      throw new Error(
        '数据库中还没有管理员账号，无需重置。首次登录会使用 ADMIN_BOOTSTRAP_USERNAME 和 ADMIN_BOOTSTRAP_PASSWORD 创建账号。',
      );
    }

    // 未指定用户名时取最早创建的账号。
    const username = options.username.trim() || usernames[0];
    if (!usernames.includes(username)) {
      const known =
        usernames.length > 1 ? `（现有账号：${usernames.join('、')}）` : '';
      throw new Error(`管理员账号不存在：${username}${known}`);
    }

    // 顺带打印账号绑定的联系方式，便于确认改的是哪个账号；旧库没有该表时跳过。
    try {
      const contact = database
        .prepare(
          `SELECT email, phone FROM admin_contacts
           WHERE admin_id = (SELECT id FROM admin_users WHERE username = ?)`,
        )
        .get(username);
      const parts = [
        contact?.email ? `邮箱 ${contact.email}` : '',
        contact?.phone ? `电话 ${contact.phone}` : '',
      ].filter(Boolean);
      console.log(
        parts.length > 0
          ? `账号「${username}」已绑定：${parts.join('，')}`
          : `账号「${username}」尚未绑定邮箱或电话`,
      );
    } catch {
      console.log('提示：数据库尚未包含联系方式表，可忽略');
    }

    let password = options.password || process.env.ADMIN_NEW_PASSWORD || '';
    if (!password) {
      password = await askLine('请输入新密码（至少 12 个字符，输入时不显示）：', {
        hidden: true,
      });
      const confirmation = await askLine('请再次输入新密码：', { hidden: true });
      if (password !== confirmation) {
        throw new Error('两次输入的密码不一致，未做任何修改');
      }
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(
        `新密码至少需要 ${MIN_PASSWORD_LENGTH} 个字符，未做任何修改`,
      );
    }

    const passwordHash = createPasswordHash(password);
    password = '';

    database.exec('BEGIN IMMEDIATE');
    try {
      const updated = database
        .prepare(
          `UPDATE admin_users
           SET password_hash = ?, updated_at = CURRENT_TIMESTAMP
           WHERE username = ?`,
        )
        .run(passwordHash, username);
      if (Number(updated.changes) !== 1) {
        throw new Error('密码写入失败，未做任何修改');
      }
      // 旧密码与旧会话同时失效。
      database
        .prepare(
          `DELETE FROM admin_sessions
           WHERE admin_id = (SELECT id FROM admin_users WHERE username = ?)`,
        )
        .run(username);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }

    console.log(
      `已重置管理员「${username}」的密码，该账号所有已登录的后台会话已退出。`,
    );
  } finally {
    database.close();
  }
}

main().catch((error) => {
  console.error(
    `重置失败：${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
});

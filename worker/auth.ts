import { HttpError } from './http';
import { getAccessIdentity } from './access';
import type { Env } from './types';

const COOKIE_NAME = 'pb_admin_session';
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const PBKDF2_ITERATIONS = 50_000;

interface AdminUserRow {
  id: string;
  username: string;
  password_hash: string;
}

interface AdminContactRow {
  email: string | null;
  phone: string | null;
}

export interface AdminContact {
  email: string;
  phone: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+?[0-9][0-9\s-]{5,19}$/;

export interface AdminSession {
  adminId: string;
  username: string;
  tokenHash: string;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(
    normalized.length + ((4 - (normalized.length % 4)) % 4),
    '=',
  );
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return bytesToHex(new Uint8Array(digest));
}

async function derivePassword(
  password: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: salt.buffer.slice(
        salt.byteOffset,
        salt.byteOffset + salt.byteLength,
      ) as ArrayBuffer,
      iterations,
    },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function createPasswordHash(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePassword(password, salt);
  return [
    'pbkdf2_sha256',
    String(PBKDF2_ITERATIONS),
    bytesToBase64Url(salt),
    bytesToBase64Url(derived),
  ].join('$');
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a[index] ^ b[index];
  }
  return difference === 0;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const [algorithm, iterationsRaw, saltRaw, hashRaw] =
    storedHash.split('$');
  const iterations = Number(iterationsRaw);
  if (
    algorithm !== 'pbkdf2_sha256' ||
    !Number.isInteger(iterations) ||
    iterations < PBKDF2_ITERATIONS ||
    iterations > 600_000 ||
    !saltRaw ||
    !hashRaw
  ) {
    return false;
  }
  const salt = base64UrlToBytes(saltRaw);
  const expected = base64UrlToBytes(hashRaw);
  const actual = await derivePassword(password, salt, iterations);
  return constantTimeEqual(actual, expected);
}

function sessionCookie(
  token: string,
  url: URL,
  maxAge = SESSION_SECONDS,
): string {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function clearedSessionCookie(url: URL): string {
  return sessionCookie('', url, 0);
}

export function readSessionToken(request: Request): string | null {
  const cookies = request.headers.get('cookie');
  if (!cookies) return null;
  for (const item of cookies.split(';')) {
    const [name, ...valueParts] = item.trim().split('=');
    if (name === COOKIE_NAME) {
      return valueParts.join('=') || null;
    }
  }
  return null;
}

export async function authenticateRequest(
  request: Request,
  env: Env,
): Promise<AdminSession | null> {
  const token = readSessionToken(request);
  if (!token) {
    let accessIdentity: { username: string } | null = null;
    try {
      accessIdentity = await getAccessIdentity(request, env);
    } catch (error) {
      console.error('Cloudflare Access verification failed', error);
    }
    if (!accessIdentity) return null;
    return {
      adminId: 'cloudflare-access',
      username: accessIdentity.username,
      tokenHash: '',
    };
  }
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(`
    SELECT
      s.admin_id,
      u.username
    FROM admin_sessions s
    INNER JOIN admin_users u ON u.id = s.admin_id
    WHERE s.token_hash = ? AND s.expires_at > ?
    LIMIT 1
  `)
    .bind(tokenHash, new Date().toISOString())
    .first<{ admin_id: string; username: string }>();
  if (!row) return null;
  return {
    adminId: row.admin_id,
    username: row.username,
    tokenHash,
  };
}

export async function requireAdmin(
  request: Request,
  env: Env,
): Promise<AdminSession> {
  const session = await authenticateRequest(request, env);
  if (!session) throw new HttpError(401, '请先登录管理后台');
  return session;
}

export async function getAdminContact(
  env: Env,
  adminId: string,
): Promise<AdminContact> {
  const row = await env.DB.prepare(`
    SELECT email, phone
    FROM admin_contacts
    WHERE admin_id = ?
    LIMIT 1
  `)
    .bind(adminId)
    .first<AdminContactRow>();
  return {
    email: row?.email?.trim() ?? '',
    phone: row?.phone?.trim() ?? '',
  };
}

// 空字符串表示解绑，返回空串；其余情况返回规范化后的值。
function normalizeEmailInput(value: unknown): string {
  if (typeof value !== 'string') throw new HttpError(400, '邮箱格式不正确');
  const email = value.trim();
  if (!email) return '';
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new HttpError(400, '邮箱格式不正确');
  }
  return email.toLowerCase();
}

function normalizePhoneInput(value: unknown): string {
  if (typeof value !== 'string') throw new HttpError(400, '电话号码格式不正确');
  const phone = value.trim();
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6 || digits.length > 20 || !PHONE_PATTERN.test(phone)) {
    throw new HttpError(400, '电话号码格式不正确，例如 13800000000 或 +86 138 0000 0000');
  }
  return phone;
}

/** 登录页展示用：保留首字母与域名。 */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '';
  const hidden = '*'.repeat(Math.min(Math.max(local.length - 1, 2), 3));
  return `${local.slice(0, 1)}${hidden}@${domain}`;
}

/** 登录页展示用：保留前 3 位与后 4 位。 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '';
  return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
}

async function findUser(
  env: Env,
  username: string,
): Promise<AdminUserRow | null> {
  return env.DB.prepare(`
    SELECT id, username, password_hash
    FROM admin_users
    WHERE username = ?
    LIMIT 1
  `)
    .bind(username)
    .first<AdminUserRow>();
}

async function bootstrapUser(
  env: Env,
  username: string,
  password: string,
): Promise<AdminUserRow | null> {
  const configuredUsername =
    env.ADMIN_BOOTSTRAP_USERNAME?.trim() || 'admin';
  const configuredPassword = env.ADMIN_BOOTSTRAP_PASSWORD;
  if (
    !configuredPassword ||
    configuredPassword.length < 12 ||
    username !== configuredUsername ||
    password !== configuredPassword
  ) {
    return null;
  }

  const id = crypto.randomUUID();
  const passwordHash = await createPasswordHash(configuredPassword);
  const result = await env.DB.prepare(`
    INSERT INTO admin_users (id, username, password_hash)
    SELECT ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM admin_users)
  `)
    .bind(id, configuredUsername, passwordHash)
    .run();
  if (result.meta.changes !== 1) return findUser(env, configuredUsername);


  return {
    id,
    username: configuredUsername,
    password_hash: passwordHash,
  };
}

export async function loginAdmin(
  request: Request,
  env: Env,
  username: string,
  password: string,
): Promise<{
  username: string;
  cookie: string;
}> {
  const normalizedUsername = username.trim();
  if (!normalizedUsername || !password) {
    throw new HttpError(400, '请输入用户名和密码');
  }

  let user = await findUser(env, normalizedUsername);
  if (!user) {
    user = await bootstrapUser(
      env,
      normalizedUsername,
      password,
    );
  }
  if (
    !user ||
    !(await verifyPassword(password, user.password_hash))
  ) {
    throw new HttpError(401, '用户名或密码错误');
  }

  const token = bytesToBase64Url(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const tokenHash = await sha256(token);
  const expiresAt = new Date(
    Date.now() + SESSION_SECONDS * 1000,
  ).toISOString();

  await env.DB.prepare(`
    DELETE FROM admin_sessions
    WHERE expires_at <= ?
  `)
    .bind(new Date().toISOString())
    .run();
  const result = await env.DB.prepare(`
    INSERT INTO admin_sessions (token_hash, admin_id, expires_at)
    SELECT ?, id, ? FROM admin_users
    WHERE id = ? AND username = ? AND password_hash = ?
  `)
    .bind(tokenHash, expiresAt, user.id, user.username, user.password_hash)
    .run();
  if (result.meta.changes !== 1) {
    throw new HttpError(401, '用户名或密码错误');
  }

  return {
    username: user.username,
    cookie: sessionCookie(token, new URL(request.url)),
  };
}

export async function logoutAdmin(
  request: Request,
  env: Env,
): Promise<string> {
  const token = readSessionToken(request);
  if (token) {
    await env.DB.prepare(`
      DELETE FROM admin_sessions
      WHERE token_hash = ?
    `)
      .bind(await sha256(token))
      .run();
  }
  return clearedSessionCookie(new URL(request.url));
}

export async function updateAdminAccount(
  env: Env,
  session: AdminSession,
  changes: {
    oldPassword?: unknown;
    username?: unknown;
    newPassword?: unknown;
    email?: unknown;
    phone?: unknown;
  },
): Promise<{ username: string; email: string; phone: string }> {
  const { oldPassword, username, newPassword, email, phone } = changes;
  if (!session.tokenHash) {
    throw new HttpError(403, '请使用管理员账号登录后修改账号信息');
  }
  if (
    username !== undefined &&
    (typeof username !== 'string' || !username.trim())
  ) {
    throw new HttpError(400, '请填写用户名');
  }
  if (
    newPassword !== undefined &&
    (typeof newPassword !== 'string' || newPassword.length < 12)
  ) {
    throw new HttpError(400, '新密码至少需要 12 个字符');
  }
  if (typeof oldPassword !== 'string' || !oldPassword) {
    throw new HttpError(400, '请填写原密码');
  }
  const user = await env.DB.prepare(`
    SELECT id, username, password_hash FROM admin_users WHERE id = ?
  `).bind(session.adminId).first<AdminUserRow>();
  if (!user || !(await verifyPassword(oldPassword, user.password_hash))) {
    throw new HttpError(400, '原密码错误');
  }

  const nextUsername = typeof username === 'string' ? username.trim() : user.username;
  const passwordChanged = typeof newPassword === 'string';
  const emailChanged = email !== undefined;
  const phoneChanged = phone !== undefined;

  if (
    !passwordChanged &&
    !emailChanged &&
    !phoneChanged &&
    nextUsername === user.username
  ) {
    throw new HttpError(400, '请填写要修改的内容');
  }

  // 联系方式可以只改其中一项，未提交的另一项保持原值。
  const nextEmail = emailChanged ? normalizeEmailInput(email) : '';
  const nextPhone = phoneChanged ? normalizePhoneInput(phone) : '';
  let emailToStore = nextEmail;
  let phoneToStore = nextPhone;
  if (emailChanged !== phoneChanged) {
    const current = await getAdminContact(env, user.id);
    if (!emailChanged) emailToStore = current.email;
    if (!phoneChanged) phoneToStore = current.phone;
  }

  // 只有改密码才重新生成哈希并吊销其他会话；改联系方式不影响已登录设备。
  const passwordHash = passwordChanged
    ? await createPasswordHash(newPassword)
    : user.password_hash;
  try {
    const statements = [
      env.DB.prepare(`
        UPDATE admin_users
        SET username = ?, password_hash = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND password_hash = ?
          AND EXISTS (
            SELECT 1 FROM admin_sessions
            WHERE admin_id = admin_users.id AND token_hash = ? AND expires_at > ?
          )
      `).bind(
        nextUsername,
        passwordHash,
        user.id,
        user.password_hash,
        session.tokenHash,
        new Date().toISOString(),
      ),
    ];
    if (passwordChanged || nextUsername !== user.username) {
      statements.push(
        env.DB.prepare(`
          DELETE FROM admin_sessions
          WHERE admin_id = ? AND token_hash <> ?
            AND EXISTS (SELECT 1 FROM admin_users WHERE id = ? AND password_hash = ?)
        `).bind(user.id, session.tokenHash, user.id, passwordHash),
      );
    }
    if (emailChanged || phoneChanged) {
      statements.push(
        env.DB.prepare(`
          INSERT INTO admin_contacts (admin_id, email, phone, updated_at)
          VALUES (?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(admin_id) DO UPDATE SET
            email = excluded.email,
            phone = excluded.phone,
            updated_at = CURRENT_TIMESTAMP
        `).bind(user.id, emailToStore || null, phoneToStore || null),
      );
    }
    const [updated] = await env.DB.batch(statements);
    if (updated.meta.changes !== 1) {
      throw new HttpError(409, '账号信息或登录状态已变化，请刷新页面后重试');
    }
  } catch (error) {
    if (
      error instanceof Error &&
      /UNIQUE constraint failed: admin_users\.username/i.test(error.message)
    ) {
      throw new HttpError(409, '该用户名已被使用');
    }
    throw error;
  }
  return { username: nextUsername, email: emailToStore, phone: phoneToStore };
}

export function assertSameOrigin(request: Request): void {
  // 浏览器会为跨站请求带 sec-fetch-site: cross-site，先拦掉这类来源
  if (request.headers.get('sec-fetch-site') === 'cross-site') {
    throw new HttpError(403, '请求来源无效');
  }
  const origin = request.headers.get('origin');
  if (!origin) return;
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    throw new HttpError(403, '请求来源无效');
  }
  const expected = new URL(request.url);
  const sameLocalHost =
    (originUrl.hostname === 'localhost' ||
      originUrl.hostname === '127.0.0.1') &&
    (expected.hostname === 'localhost' ||
      expected.hostname === '127.0.0.1');
  if (originUrl.origin !== expected.origin && !sameLocalHost) {
    throw new HttpError(403, '请求来源无效');
  }
}

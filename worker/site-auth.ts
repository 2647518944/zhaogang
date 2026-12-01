import {
  bytesToBase64Url,
  createPasswordHash,
  sha256,
  verifyPassword,
} from './auth';
import { HttpError } from './http';
import { assertLoginAllowed, recordLoginAttempt } from './rate-limit';
import type { Env } from './types';

const COOKIE_NAME = 'pb_site_session';
const SESSION_SECONDS = 30 * 24 * 60 * 60;

interface SiteUserRow {
  id: string;
  username: string;
  password_hash: string;
}

export interface SiteAuthResult {
  username: string;
  cookie: string;
}

async function readCredentials(request: Request): Promise<{
  username: string;
  password: string;
}> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, '请求格式不正确');
  }
  const { username, password } = (body ?? {}) as Record<string, unknown>;
  if (typeof username !== 'string' || typeof password !== 'string') {
    throw new HttpError(400, '请输入用户名和密码');
  }
  return { username: username.trim(), password };
}

function validateUsername(username: string): void {
  if (username.length < 2 || username.length > 24) {
    throw new HttpError(400, '用户名需为 2-24 个字符');
  }
  if (!/^[\p{L}\p{N}_-]+$/u.test(username)) {
    throw new HttpError(400, '用户名只能包含字母、数字、中文、下划线或短横线');
  }
}

function validatePassword(password: string): void {
  if (password.length < 8 || password.length > 64) {
    throw new HttpError(400, '密码需为 8-64 个字符');
  }
}

export function readSiteToken(request: Request): string | null {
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

function sessionCookie(
  token: string,
  url: URL,
  maxAge = SESSION_SECONDS,
): string {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

async function findUser(
  env: Env,
  username: string,
): Promise<SiteUserRow | null> {
  return env.DB.prepare(`
    SELECT id, username, password_hash
    FROM site_users
    WHERE username = ?
    LIMIT 1
  `)
    .bind(username)
    .first<SiteUserRow>();
}

async function createSession(
  request: Request,
  env: Env,
  userId: string,
): Promise<string> {
  const token = bytesToBase64Url(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const tokenHash = await sha256(token);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + SESSION_SECONDS * 1000,
  ).toISOString();

  await env.DB.batch([
    env.DB.prepare('DELETE FROM site_sessions WHERE expires_at <= ?').bind(
      now.toISOString(),
    ),
    env.DB.prepare(`
      INSERT INTO site_sessions (token_hash, user_id, expires_at)
      VALUES (?, ?, ?)
    `).bind(tokenHash, userId, expiresAt),
  ]);

  return sessionCookie(token, new URL(request.url));
}

export async function registerSiteUser(
  request: Request,
  env: Env,
): Promise<SiteAuthResult> {
  const { username, password } = await readCredentials(request);
  validateUsername(username);
  validatePassword(password);
  await assertLoginAllowed(env, request);

  if (await findUser(env, username)) {
    await recordLoginAttempt(env, request, false);
    throw new HttpError(409, '该用户名已被注册');
  }

  const id = crypto.randomUUID();
  const passwordHash = await createPasswordHash(password);
  try {
    await env.DB.prepare(`
      INSERT INTO site_users (id, username, password_hash)
      VALUES (?, ?, ?)
    `)
      .bind(id, username, passwordHash)
      .run();
  } catch (error) {
    // 并发注册同一用户名时唯一约束兜底
    if (error instanceof Error && /unique/i.test(error.message)) {
      throw new HttpError(409, '该用户名已被注册');
    }
    throw error;
  }
  await recordLoginAttempt(env, request, true);

  return { username, cookie: await createSession(request, env, id) };
}

export async function loginSiteUser(
  request: Request,
  env: Env,
): Promise<SiteAuthResult> {
  const { username, password } = await readCredentials(request);
  if (!username || !password) {
    throw new HttpError(400, '请输入用户名和密码');
  }
  await assertLoginAllowed(env, request);

  const user = await findUser(env, username);
  const succeeded = Boolean(
    user && (await verifyPassword(password, user.password_hash)),
  );
  await recordLoginAttempt(env, request, succeeded);
  if (!user || !succeeded) {
    throw new HttpError(401, '用户名或密码错误');
  }

  return {
    username: user.username,
    cookie: await createSession(request, env, user.id),
  };
}

export async function logoutSiteUser(
  request: Request,
  env: Env,
): Promise<string> {
  const token = readSiteToken(request);
  if (token) {
    await env.DB.prepare('DELETE FROM site_sessions WHERE token_hash = ?')
      .bind(await sha256(token))
      .run();
  }
  return sessionCookie('', new URL(request.url), 0);
}

export async function getSiteUser(
  request: Request,
  env: Env,
): Promise<{ username: string } | null> {
  const token = readSiteToken(request);
  if (!token) return null;
  const row = await env.DB.prepare(`
    SELECT u.username
    FROM site_sessions s
    INNER JOIN site_users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
    LIMIT 1
  `)
    .bind(await sha256(token), new Date().toISOString())
    .first<{ username: string }>();
  return row ? { username: row.username } : null;
}

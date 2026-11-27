import { HttpError } from './http';
import type { Env } from './types';

/** 失败次数统计窗口 */
const WINDOW_MS = 15 * 60 * 1000;
/** 窗口内允许的失败次数 */
const MAX_FAILURES = 5;
/** 记录保留时长，避免表无限增长 */
const RETENTION_MS = 24 * 60 * 60 * 1000;

export function clientIp(request: Request): string {
  const direct = request.headers.get('cf-connecting-ip')?.trim();
  if (direct) return direct;
  const forwarded = request.headers
    .get('x-forwarded-for')
    ?.split(',')[0]
    ?.trim();
  return forwarded || 'unknown';
}

async function ipFingerprint(env: Env, ip: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${env.VIEW_HASH_SECRET ?? ''}|${ip}`),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * 登录前调用。超过阈值直接抛 429。
 * 迁移未执行或 D1 异常时放行并记录日志——宁可少拦，也不要把后台彻底锁死。
 */
export async function assertLoginAllowed(
  env: Env,
  request: Request,
): Promise<void> {
  try {
    const since = new Date(Date.now() - WINDOW_MS).toISOString();
    const row = await env.DB.prepare(`
      SELECT COUNT(*) AS failures
      FROM admin_login_attempts
      WHERE ip_hash = ? AND succeeded = 0 AND attempted_at > ?
    `)
      .bind(await ipFingerprint(env, clientIp(request)), since)
      .first<{ failures: number }>();
    if (Number(row?.failures ?? 0) >= MAX_FAILURES) {
      throw new HttpError(429, '登录尝试过于频繁，请 15 分钟后再试');
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Login rate limit check skipped', error);
  }
}

export async function recordLoginAttempt(
  env: Env,
  request: Request,
  succeeded: boolean,
): Promise<void> {
  try {
    const now = new Date();
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO admin_login_attempts (id, ip_hash, succeeded, attempted_at)
        VALUES (?, ?, ?, ?)
      `).bind(
        crypto.randomUUID(),
        await ipFingerprint(env, clientIp(request)),
        succeeded ? 1 : 0,
        now.toISOString(),
      ),
      env.DB.prepare(`
        DELETE FROM admin_login_attempts WHERE attempted_at <= ?
      `).bind(new Date(now.getTime() - RETENTION_MS).toISOString()),
    ]);
  } catch (error) {
    console.error('Login attempt not recorded', error);
  }
}

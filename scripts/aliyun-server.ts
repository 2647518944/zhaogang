import fs from 'node:fs';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import worker from '../worker/index';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  Env,
  ExecutionContext,
  R2Bucket,
  R2Object,
  R2ObjectBody,
} from '../worker/types';

type SqlValue = string | number | bigint | null | Uint8Array;

function normalizeValue(value: unknown): SqlValue {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  return value as SqlValue;
}

class NodeD1Statement implements D1PreparedStatement {
  constructor(
    private readonly database: DatabaseSync,
    readonly query: string,
    private readonly values: SqlValue[] = [],
  ) {}

  bind(...values: unknown[]): D1PreparedStatement {
    return new NodeD1Statement(
      this.database,
      this.query,
      values.map(normalizeValue),
    );
  }

  private prepare(): StatementSync {
    return this.database.prepare(this.query);
  }

  async first<T = Record<string, unknown>>(
    columnName?: string,
  ): Promise<T | null> {
    const row = this.prepare().get(...this.values) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    if (columnName) return (row[columnName] as T) ?? null;
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const results = this.prepare().all(...this.values) as T[];
    return {
      success: true,
      results,
      meta: {
        rows_read: results.length,
      },
    };
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const result = this.prepare().run(...this.values);
    return {
      success: true,
      meta: {
        changes: Number(result.changes),
        last_row_id: Number(result.lastInsertRowid),
        rows_written: Number(result.changes),
      },
    };
  }
}

class NodeD1Database implements D1Database {
  constructor(private readonly database: DatabaseSync) {}

  prepare(query: string): D1PreparedStatement {
    return new NodeD1Statement(this.database, query);
  }

  async batch<T = Record<string, unknown>>(
    statements: D1PreparedStatement[],
  ): Promise<D1Result<T>[]> {
    this.database.exec('BEGIN IMMEDIATE');
    try {
      const results: D1Result<T>[] = [];
      for (const statement of statements) {
        const nodeStatement = statement as NodeD1Statement;
        const operation = nodeStatement.query
          .trimStart()
          .split(/\s+/, 1)[0]
          .toUpperCase();
        results.push(
          operation === 'SELECT' || operation === 'PRAGMA'
            ? await statement.all<T>()
            : await statement.run<T>(),
        );
      }
      this.database.exec('COMMIT');
      return results;
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }
}

const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
};

function contentTypeFor(key: string): string {
  const extension = path.extname(key).slice(1).toLowerCase();
  return CONTENT_TYPE_BY_EXTENSION[extension] ?? 'application/octet-stream';
}

async function toBuffer(
  value: ArrayBuffer | Blob | ReadableStream | string,
): Promise<Buffer> {
  if (typeof value === 'string') return Buffer.from(value, 'utf8');
  if (value instanceof Blob) return Buffer.from(await value.arrayBuffer());
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  }
  return Buffer.from(await new Response(value).arrayBuffer());
}

function parseRange(
  header: string | null,
  size: number,
): { offset: number; length: number } | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;

  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    const length = Math.min(suffix, size);
    return { offset: size - length, length };
  }

  const start = Number(rawStart);
  if (!Number.isFinite(start) || start >= size) return null;
  const end = rawEnd ? Math.min(Number(rawEnd), size - 1) : size - 1;
  if (!Number.isFinite(end) || end < start) return null;
  return { offset: start, length: end - start + 1 };
}

/**
 * 用本地目录模拟 Cloudflare R2。生产环境把 MEDIA_DIR 指向持久化目录即可，
 * 与 worker 里的 MEDIA_BUCKET 绑定行为保持一致（get/head/put/delete + 分段读取）。
 */
class FileMediaBucket implements R2Bucket {
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
    fs.mkdirSync(this.root, { recursive: true });
  }

  private resolveKey(key: string): string {
    const normalized = String(key ?? '').replace(/^\/+/, '');
    if (!normalized || normalized.includes('..')) {
      throw new Error(`媒体路径无效：${key}`);
    }
    const target = path.resolve(this.root, normalized);
    if (!target.startsWith(`${this.root}${path.sep}`)) {
      throw new Error(`媒体路径越界：${key}`);
    }
    return target;
  }

  private describe(
    key: string,
    stats: fs.Stats,
  ): R2Object & { contentType: string; range?: { offset: number; length: number } } {
    const contentType = contentTypeFor(key);
    const etag = `"${stats.size}-${Math.round(stats.mtimeMs)}"`;
    return {
      key,
      size: stats.size,
      httpEtag: etag,
      httpMetadata: { contentType },
      contentType,
      writeHttpMetadata(headers: Headers) {
        headers.set('content-type', contentType);
        headers.set('last-modified', stats.mtime.toUTCString());
        headers.set('etag', etag);
      },
    };
  }

  async head(key: string): Promise<R2Object | null> {
    const target = this.resolveKey(key);
    try {
      const stats = await fs.promises.stat(target);
      if (!stats.isFile()) return null;
      return this.describe(key, stats);
    } catch {
      return null;
    }
  }

  async get(
    key: string,
    options: { range?: Headers; onlyIf?: Headers } = {},
  ): Promise<R2ObjectBody | null> {
    const target = this.resolveKey(key);
    let stats: fs.Stats;
    try {
      stats = await fs.promises.stat(target);
    } catch {
      return null;
    }
    if (!stats.isFile()) return null;

    const base = this.describe(key, stats);
    const ifNoneMatch = options.onlyIf?.get('if-none-match');
    if (ifNoneMatch && ifNoneMatch === base.httpEtag) {
      return { ...base, body: null } as unknown as R2ObjectBody;
    }

    const range = parseRange(options.range?.get('range') ?? null, stats.size);
    if (range) {
      const stream = createReadStream(target, {
        start: range.offset,
        end: range.offset + range.length - 1,
      });
      return {
        ...base,
        range,
        body: Readable.toWeb(stream) as ReadableStream,
      } as unknown as R2ObjectBody;
    }

    const stream = createReadStream(target);
    return {
      ...base,
      body: Readable.toWeb(stream) as ReadableStream,
    } as unknown as R2ObjectBody;
  }

  async put(
    key: string,
    value: ArrayBuffer | Blob | ReadableStream | string,
    options: { httpMetadata?: { contentType?: string } } = {},
  ): Promise<R2Object> {
    const target = this.resolveKey(key);
    const buffer = await toBuffer(value);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, buffer);

    const stats = await fs.promises.stat(target);
    const object = this.describe(key, stats);
    const contentType = options.httpMetadata?.contentType?.trim();
    if (contentType) {
      object.httpMetadata = { contentType };
    }
    return object;
  }

  async delete(key: string): Promise<void> {
    const target = this.resolveKey(key);
    await fs.promises.rm(target, { force: true });
  }
}

function requestHeaders(request: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      value.forEach((item) => headers.append(name, item));
    } else {
      headers.set(name, value);
    }
  }
  return headers;
}

async function toWebRequest(request: IncomingMessage): Promise<Request> {
  const forwardedProto = String(request.headers['x-forwarded-proto'] || 'http')
    .split(',')[0]
    .trim();
  const host = request.headers.host || '127.0.0.1';
  const method = request.method || 'GET';
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const init: RequestInit & { duplex?: 'half' } = {
    method,
    headers: requestHeaders(request),
    redirect: 'manual',
  };
  if (hasBody) {
    init.body = Readable.toWeb(request) as ReadableStream<Uint8Array>;
    init.duplex = 'half';
  }
  return new Request(
    `${forwardedProto}://${host}${request.url || '/'}`,
    init,
  );
}

async function sendWebResponse(
  response: Response,
  target: ServerResponse,
): Promise<void> {
  target.statusCode = response.status;
  target.statusMessage = response.statusText;

  const setCookies =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [];
  response.headers.forEach((value, name) => {
    if (name.toLowerCase() !== 'set-cookie') {
      target.setHeader(name, value);
    }
  });
  setCookies.forEach((cookie) => target.appendHeader('set-cookie', cookie));

  if (!response.body || response.status === 204 || response.status === 304) {
    target.end();
    return;
  }

  const body = Buffer.from(await response.arrayBuffer());
  target.setHeader('content-length', String(body.length));
  target.end(body);
}

const dbPath = process.env.DB_PATH || '/srv/photoblock/shared/photoblock.sqlite';
const mediaDir =
  process.env.MEDIA_DIR || path.resolve(process.cwd(), 'media');
const port = Number(process.env.PORT || '8787');
const database = new DatabaseSync(dbPath);
database.exec('PRAGMA journal_mode = WAL');
database.exec('PRAGMA foreign_keys = ON');
database.exec('PRAGMA busy_timeout = 5000');

const env = {
  ...process.env,
  MEDIA_BASE_URL: process.env.MEDIA_BASE_URL ?? '',
  ALIYUN_OSS_REGION: process.env.ALIYUN_OSS_REGION ?? '',
  ALIYUN_OSS_BUCKET: process.env.ALIYUN_OSS_BUCKET ?? '',
  ALIYUN_OSS_ENDPOINT: process.env.ALIYUN_OSS_ENDPOINT ?? '',
  ALIYUN_OSS_ACCESS_KEY_ID: process.env.ALIYUN_OSS_ACCESS_KEY_ID ?? '',
  ALIYUN_OSS_ACCESS_KEY_SECRET:
    process.env.ALIYUN_OSS_ACCESS_KEY_SECRET ?? '',
  ALIYUN_OSS_PREFIX: process.env.ALIYUN_OSS_PREFIX ?? '',
  PUBLIC_SITE_URL: process.env.PUBLIC_SITE_URL ?? '',
  DB: new NodeD1Database(database),
  MEDIA_BUCKET: new FileMediaBucket(mediaDir),
  ASSETS: {
    async fetch() {
      return new Response('Not found', { status: 404 });
    },
  },
} as unknown as Env;

const context: ExecutionContext = {
  waitUntil() {},
  passThroughOnException() {},
};

const server = createServer(async (request, response) => {
  try {
    const webRequest = await toWebRequest(request);
    const webResponse = await worker.fetch(webRequest, env, context);
    await sendWebResponse(webResponse, response);
  } catch (error) {
    console.error('[aliyun-server] request failed', error);
    if (!response.headersSent) response.statusCode = 500;
    response.end('Internal Server Error');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[aliyun-server] listening on 127.0.0.1:${port}`);
  console.log(`[aliyun-server] database: ${dbPath}`);
  console.log(`[aliyun-server] media dir: ${mediaDir}`);
});

function shutdown() {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

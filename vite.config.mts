import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

// 托管平台在构建前注入应用根路径（形如 /app/app_xxx），本地缺省为 /。
const base = process.env.MIAODA_CLIENT_BASE_PATH || '/';

// 开发态自描述端点：实时伺服项目根的 spark.json，供发布命令校验身份。
function sparkJsonPlugin(): Plugin {
  return {
    name: 'spark-json-endpoint',
    configureServer(server) {
      server.middlewares.use('/spark.json', (_req, res) => {
        try {
          const body = fs.readFileSync(
            path.resolve(rootDir, 'spark.json'),
            'utf8',
          );
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.end(body);
        } catch {
          res.statusCode = 404;
          res.end('{"error":"spark.json not found"}');
        }
      });
    },
  };
}

// 本地开发代理：http-proxy 在本机 loopback 下会间歇性 ECONNRESET，
// 这里用 Node fetch 直接转发 /api 与 /media，保持同源开发体验。
function devApiProxyPlugin(): Plugin {
  // 默认连本地 8787；用 DEV_API_TARGET 可以指向临时实例做验证。
  const target = process.env.DEV_API_TARGET || 'http://127.0.0.1:8787';
  const hopHeaders = new Set([
    'host',
    'connection',
    'content-length',
    'transfer-encoding',
    'keep-alive',
  ]);

  return {
    name: 'dev-api-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || '';
        if (!url.startsWith('/api') && !url.startsWith('/media')) {
          next();
          return;
        }
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) {
          if (hopHeaders.has(key)) continue;
          if (typeof value === 'string') headers.set(key, value);
          else if (Array.isArray(value)) headers.set(key, value.join(', '));
        }
        const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
        // 本机 loopback 偶发 ECONNRESET（环境性干扰）：幂等请求自动重试，
        // 避免把瞬时断连变成 502 导致前端图片/预览加载失败。
        const retryable = req.method === 'GET' || req.method === 'HEAD';
        const maxAttempts = retryable ? 4 : 1;
        try {
          let response: Response | null = null;
          let lastError: unknown = null;
          for (let attempt = 0; attempt < maxAttempts; attempt++) {
            try {
              response = await fetch(target + url, {
                method: req.method,
                headers,
                body,
                redirect: 'manual',
              });
              break;
            } catch (err) {
              lastError = err;
              if (attempt < maxAttempts - 1)
                await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
            }
          }
          if (!response) throw lastError;
          res.statusCode = response.status;
          response.headers.forEach((value, key) => {
            if (hopHeaders.has(key) || key === 'set-cookie') return;
            res.setHeader(key, value);
          });
          const cookies = response.headers.getSetCookie();
          if (cookies.length > 0) {
            // 本地是 http，去掉 Secure 才能让后台登录 cookie 落到 localhost。
            res.setHeader(
              'set-cookie',
              cookies.map((cookie) => cookie.replace(/;\s*secure/gi, '')),
            );
          }
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch {
          res.statusCode = 502;
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.end('{"success":false,"message":"开发代理连接失败"}');
        }
      });
    },
  };
}

export default defineConfig({
  root: path.resolve(rootDir, 'client'),
  base,
  plugins: [react(), sparkJsonPlugin(), devApiProxyPlugin()],
  resolve: {
    alias: [
      {
        find: '@lark-apaas/client-toolkit/logger',
        replacement: path.resolve(
          rootDir,
          'client/src/lib/logger.ts',
        ),
      },
      {
        find: '@client',
        replacement: path.resolve(rootDir, 'client'),
      },
      {
        find: '@shared',
        replacement: path.resolve(rootDir, 'shared'),
      },
      {
        find: '@',
        replacement: path.resolve(rootDir, 'client/src'),
      },
    ],
  },
  build: {
    outDir: path.resolve(rootDir, 'dist/client'),
    emptyOutDir: true,
  },
  server: {
    port: 5173,
  },
});

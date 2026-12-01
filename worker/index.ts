import {
  getArtwork,
  getCategory,
  getHeroSlides,
  getHomepageCopy,
  getLocationMarkers,
  getSeries,
  getSitemapEntries,
  getSiteSettings,
  getStats,
  incrementArtworkView,
  listArtworks,
  listCategories,
  listFeaturedArtworks,
  listFeaturedSeries,
  listSeries,
  normalizeMediaType,
} from './data';
import { handleAdminApi } from './admin';
import {
  assertSameOrigin,
} from './auth';
import {
  getSiteUser,
  loginSiteUser,
  logoutSiteUser,
  registerSiteUser,
  type SiteAuthResult,
} from './site-auth';
import { HttpError, fail, ok, positiveInt } from './http';
import { createOssSignedUrl } from './oss';
import type { Env, ExecutionContext } from './types';

function notFound(message: string): never {
  throw new HttpError(404, message);
}

function siteAuthOk(result: SiteAuthResult, status = 200): Response {
  const response = ok({ username: result.username }, { status });
  response.headers.set('set-cookie', result.cookie);
  return response;
}

/** 访客注册 / 登录 / 退出 / 当前用户，与 /api/admin/* 的管理员体系互不相通。 */
async function siteAuthApi(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response | null> {
  const { pathname } = url;
  if (!pathname.startsWith('/api/auth/')) return null;

  if (pathname === '/api/auth/me' && request.method === 'GET') {
    return ok({ user: await getSiteUser(request, env) });
  }

  if (request.method !== 'POST') {
    throw new HttpError(405, '请求方法不支持');
  }
  assertSameOrigin(request);

  if (pathname === '/api/auth/register') {
    return siteAuthOk(await registerSiteUser(request, env), 201);
  }
  if (pathname === '/api/auth/login') {
    return siteAuthOk(await loginSiteUser(request, env));
  }
  if (pathname === '/api/auth/logout') {
    const response = ok({ loggedOut: true });
    response.headers.set(
      'set-cookie',
      await logoutSiteUser(request, env),
    );
    return response;
  }
  throw new HttpError(404, '接口不存在');
}

async function publicApi(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response> {
  const { pathname, searchParams } = url;
  const authResponse = await siteAuthApi(request, env, url);
  if (authResponse) return authResponse;
  const mediaType = normalizeMediaType(searchParams.get('mediaType'));
  const isViewRequest =
    request.method === 'POST' &&
    /^\/api\/artworks\/[^/]+\/view$/.test(pathname);
  if (
    request.method !== 'GET' &&
    request.method !== 'HEAD' &&
    !isViewRequest
  ) {
    throw new HttpError(405, '请求方法不支持');
  }

  if (pathname === '/api/health') {
    return ok({
      service: 'photoblock-api',
      status: 'ok',
      runtime: 'cloudflare-worker',
    });
  }

  if (pathname === '/api/series/featured') {
    return ok(await listFeaturedSeries(env, mediaType), {
      cacheSeconds: 60,
    });
  }

  if (pathname === '/api/series') {
    return ok(await listSeries(env, mediaType));
  }

  const seriesMatch = pathname.match(/^\/api\/series\/([^/]+)$/);
  if (seriesMatch) {
    try {
      return ok(await getSeries(env, decodeURIComponent(seriesMatch[1])), {
        cacheSeconds: 60,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'SERIES_NOT_FOUND') {
        notFound('系列不存在');
      }
      throw error;
    }
  }

  if (pathname === '/api/categories') {
    return ok(await listCategories(env, mediaType));
  }

  const categoryMatch = pathname.match(
    /^\/api\/categories\/([^/]+)$/,
  );
  if (categoryMatch) {
    try {
      return ok(
        await getCategory(
          env,
          decodeURIComponent(categoryMatch[1]),
        ),
        { cacheSeconds: 60 },
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'CATEGORY_NOT_FOUND'
      ) {
        notFound('分类不存在');
      }
      throw error;
    }
  }

  if (pathname === '/api/artworks/featured-videos') {
    const limit = positiveInt(searchParams.get('limit'), 8, 20);
    return ok(await listFeaturedArtworks(env, 'video', limit), {
      cacheSeconds: 30,
    });
  }

  if (pathname === '/api/artworks/featured-images') {
    const limit = positiveInt(searchParams.get('limit'), 6, 20);
    return ok(await listFeaturedArtworks(env, 'image', limit), {
      cacheSeconds: 30,
    });
  }

  if (pathname === '/api/artworks') {
    const cursor = searchParams.get('cursor') ?? undefined;
    try {
      return ok(
        await listArtworks(env, {
          seriesId: searchParams.get('seriesId') ?? undefined,
          categoryId:
            searchParams.get('categoryId') ?? undefined,
          mediaType,
          location: searchParams.get('location') ?? undefined,
          cursor,
          limit: positiveInt(searchParams.get('limit'), 20, 200),
        }),
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'INVALID_CURSOR'
      ) {
        throw new HttpError(400, 'cursor 格式错误');
      }
      throw error;
    }
  }

  const viewMatch = pathname.match(
    /^\/api\/artworks\/([^/]+)\/view$/,
  );
  if (viewMatch && request.method === 'POST') {
    const visitor =
      request.headers.get('cf-connecting-ip') ??
      request.headers.get('x-forwarded-for') ??
      'unknown';
    const userAgent = request.headers.get('user-agent') ?? '';
    try {
      return ok(
        await incrementArtworkView(
          env,
          decodeURIComponent(viewMatch[1]),
          `${visitor}|${userAgent}`,
        ),
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'ARTWORK_NOT_FOUND'
      ) {
        notFound('作品不存在');
      }
      throw error;
    }
  }

  const artworkMatch = pathname.match(
    /^\/api\/artworks\/([^/]+)$/,
  );
  if (artworkMatch) {
    try {
      return ok(
        await getArtwork(
          env,
          decodeURIComponent(artworkMatch[1]),
        ),
        { cacheSeconds: 30 },
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'ARTWORK_NOT_FOUND'
      ) {
        notFound('作品不存在');
      }
      throw error;
    }
  }

  if (pathname === '/api/site-settings') {
    return ok(await getSiteSettings(env), { cacheSeconds: 30 });
  }

  if (pathname === '/api/homepage-copy') {
    return ok(await getHomepageCopy(env), {
      cacheSeconds: 30,
    });
  }

  if (pathname === '/api/hero-slides') {
    return ok(
      await getHeroSlides(
        env,
        searchParams.get('activeOnly') === 'true',
      ),
      { cacheSeconds: 30 },
    );
  }

  if (pathname === '/api/location-markers') {
    return ok(await getLocationMarkers(env), {
      cacheSeconds: 0,
    });
  }

  if (pathname === '/api/stats') {
    return ok(await getStats(env), { cacheSeconds: 30 });
  }

  throw new HttpError(404, '接口不存在');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function serveSeo(
  env: Env,
  url: URL,
): Promise<Response | null> {
  const siteUrl = (env.PUBLIC_SITE_URL || url.origin).replace(/\/+$/, '');
  if (url.pathname === '/robots.txt') {
    return new Response(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        '',
        `Sitemap: ${siteUrl}/sitemap.xml`,
        '',
      ].join('\n'),
      {
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'public, max-age=3600',
        },
      },
    );
  }

  if (url.pathname !== '/sitemap.xml') return null;
  const staticPaths = [
    '/',
    '/works/photos',
    '/works/videos',
    '/about',
    '/cooperation',
  ];
  const dynamicEntries = await getSitemapEntries(env);
  const entries = [
    ...staticPaths.map((path) => ({ path, updatedAt: '' })),
    ...dynamicEntries,
  ];
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map((entry) =>
      [
        '  <url>',
        `    <loc>${escapeXml(`${siteUrl}${entry.path}`)}</loc>`,
        entry.updatedAt
          ? `    <lastmod>${escapeXml(entry.updatedAt.slice(0, 10))}</lastmod>`
          : '',
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n'),
    ),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(body, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
}

const OSS_HOST_SUFFIX = 'aliyuncs.com';

function mediaOrigins(env: Env): string[] {
  const origins: string[] = [];
  const mediaBase = env.MEDIA_BASE_URL?.trim();
  if (mediaBase) {
    try {
      origins.push(new URL(mediaBase).origin);
    } catch {
      // 配置写错时不影响页面自身加载
    }
  }
  const endpoint = env.ALIYUN_OSS_ENDPOINT?.trim();
  if (endpoint) {
    try {
      const host = new URL(endpoint).host;
      if (host.endsWith(OSS_HOST_SUFFIX)) {
        origins.push(`https://*.${OSS_HOST_SUFFIX}`);
      } else {
        origins.push(`https://${host}`);
      }
    } catch {
      // 同上
    }
  }
  return Array.from(new Set(origins));
}

function contentSecurityPolicy(env: Env): string {
  const media = mediaOrigins(env);
  const mediaSrc = media.length ? ` ${media.join(' ')}` : '';
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "script-src 'self'",
    // 动效组件通过 style 属性写入内联样式，无法完全避免 unsafe-inline
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${mediaSrc}`,
    `media-src 'self' blob:${mediaSrc}`,
    "font-src 'self' data:",
    `connect-src 'self'${mediaSrc}`,
    "frame-ancestors 'self'",
    "form-action 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
}

function secureResponse(response: Response, env: Env, url: URL): Response {
  const secured = new Response(response.body, response);
  secured.headers.set('x-content-type-options', 'nosniff');
  secured.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  secured.headers.set(
    'permissions-policy',
    'camera=(), microphone=(), geolocation=(self)',
  );
  secured.headers.set('x-frame-options', 'SAMEORIGIN');
  secured.headers.set('cross-origin-opener-policy', 'same-origin');
  secured.headers.set('content-security-policy', contentSecurityPolicy(env));
  if (url.protocol === 'https:') {
    secured.headers.set(
      'strict-transport-security',
      'max-age=31536000; includeSubDomains',
    );
  }
  return secured;
}

function noStore(response: Response): Response {
  response.headers.set('cache-control', 'no-store');
  return response;
}

export default {
  async fetch(
    request: Request,
    env: Env,
    _context: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'GET' || request.method === 'HEAD') {
      const seoResponse = await serveSeo(env, url);
      if (seoResponse) return secureResponse(seoResponse, env, url);
    }

    if (url.pathname.startsWith('/api/admin/')) {
      try {
        return secureResponse(
          noStore(await handleAdminApi(request, env, url)),
          env,
          url,
        );
      } catch (error) {
        return secureResponse(fail(error), env, url);
      }
    }

    if (url.pathname.startsWith('/api/')) {
      try {
        return secureResponse(await publicApi(request, env, url), env, url);
      } catch (error) {
        return secureResponse(fail(error), env, url);
      }
    }

    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      url.pathname.startsWith('/media/')
    ) {
      return secureResponse(await serveMedia(request, env, url), env, url);
    }

    try {
      return secureResponse(await env.ASSETS.fetch(request), env, url);
    } catch (error) {
      console.error('Static asset request failed', error);
      return secureResponse(
        new Response('Asset not found', { status: 404 }),
        env,
        url,
      );
    }
  },
};
async function serveMedia(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response> {
  const key = decodeURIComponent(
    url.pathname.slice('/media/'.length),
  );
  if (!key || key.startsWith('/') || key.includes('..')) {
    return new Response('Not found', { status: 404 });
  }

  if (request.method === 'HEAD') {
    const head = await env.MEDIA_BUCKET.head(key);
    if (head) {
      const headers = new Headers();
      head.writeHttpMetadata(headers);
      headers.set('etag', head.httpEtag);
      headers.set('content-length', String(head.size));
      headers.set('cache-control', 'public, max-age=3600');
      return new Response(null, { headers });
    }
  } else {
    const object = await env.MEDIA_BUCKET.get(key, {
      range: request.headers,
      onlyIf: request.headers,
    });
    if (object) {
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set('etag', object.httpEtag);
      headers.set('accept-ranges', 'bytes');
      headers.set('cache-control', 'public, max-age=3600');
      if (!object.body) {
        const status =
          request.headers.get('if-none-match') ||
          request.headers.get('if-modified-since')
            ? 304
            : 412;
        return new Response(null, { status, headers });
      }
      let status = 200;
      if (object.range && 'offset' in object.range) {
        const { offset, length } = object.range;
        headers.set(
          'content-range',
          `bytes ${offset}-${offset + length - 1}/${object.size}`,
        );
        headers.set('content-length', String(length));
        status = 206;
      } else {
        headers.set('content-length', String(object.size));
      }
      return new Response(object.body, { status, headers });
    }
  }

  const signed = await createOssSignedUrl(
    env,
    key,
    request.method === 'HEAD' ? 'HEAD' : 'GET',
    { expiresSeconds: 10 * 60 },
  );
  return new Response(null, {
    status: 302,
    headers: {
      location: signed.url,
      'cache-control': 'private, no-store',
    },
  });
}

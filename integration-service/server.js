'use strict';

const http = require('node:http');

const port = Number.parseInt(process.env.PORT || '8100', 10);
const bacaBaseUrl = (process.env.BACA_API_BASE_URL || 'http://127.0.0.1:8080/api').replace(/\/$/, '');
const partnerBaseUrl = (process.env.PARTNER_MOCK_BASE_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
const partnerKey = process.env.MOCK_PARTNER_KEY || 'local-mock-key-change-me';
const mobileOrigins = new Set((process.env.MOBILE_ORIGINS || 'http://localhost:8081,http://127.0.0.1:8081')
  .split(',').map((origin) => origin.trim()).filter(Boolean));
const upstreamTimeoutMs = 1500;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

function sendJson(response, statusCode, value) {
  const body = JSON.stringify(value);
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  response.end(body);
}

async function requestJson(url, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), upstreamTimeoutMs);
  try {
    const upstreamResponse = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', ...headers },
      signal: controller.signal,
    });
    const text = await upstreamResponse.text();
    let body = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        return {
          ok: false,
          httpStatus: upstreamResponse.status,
          errorCode: 'UPSTREAM_INVALID_JSON',
          body: null,
        };
      }
    }
    return {
      ok: upstreamResponse.ok,
      httpStatus: upstreamResponse.status,
      errorCode: upstreamResponse.ok ? null : body?.error?.code || body?.error || `UPSTREAM_HTTP_${upstreamResponse.status}`,
      body,
    };
  } catch (error) {
    const timedOut = controller.signal.aborted || error?.name === 'AbortError' || error?.name === 'TimeoutError';
    return {
      ok: false,
      httpStatus: null,
      errorCode: timedOut ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE',
      body: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

function statusOf(result) {
  return {
    degraded: !result.ok,
    httpStatus: result.httpStatus,
    ...(result.errorCode ? { errorCode: String(result.errorCode).slice(0, 80) } : {}),
  };
}

function makeUrl(base, path, query = {}) {
  const url = new URL(`${base}${path}`);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value));
  return url;
}

async function compositeChildFeed(url, request) {
  const childId = url.searchParams.get('childId');
  const mode = url.searchParams.get('mode') || 'ok';
  if (!childId || childId.length > 200) {
    sendJson(request.response, 400, { error: 'CHILD_ID_REQUIRED' });
    return;
  }
  if (!['ok', 'empty', 'error', 'slow'].includes(mode)) {
    sendJson(request.response, 400, { error: 'INVALID_MODE' });
    return;
  }

  const authorization = request.headers.authorization;
  const coreHeaders = authorization ? { Authorization: authorization } : {};
  const calls = await Promise.all([
    requestJson(makeUrl(bacaBaseUrl, `/path/${encodeURIComponent(childId)}/next`), coreHeaders),
    requestJson(makeUrl(bacaBaseUrl, '/library', { level: 1, limit: 20 }), coreHeaders),
    requestJson(makeUrl(bacaBaseUrl, `/progress/${encodeURIComponent(childId)}`), coreHeaders),
    requestJson(makeUrl(partnerBaseUrl, '/partner-a/stories', { level: 1, theme: 'animals', mode }), {
      'X-API-Key': partnerKey,
    }),
    requestJson(makeUrl(partnerBaseUrl, '/partner-b/recommendations', { childId, mode }), {
      'X-API-Key': partnerKey,
    }),
  ]);

  const [learningPath, library, progress, partnerA, partnerB] = calls;
  const bacaDegraded = !learningPath.ok || !library.ok || !progress.ok;
  const sourceStatus = {
    baca: {
      degraded: bacaDegraded,
      endpoints: {
        nextPath: statusOf(learningPath),
        library: statusOf(library),
        progress: statusOf(progress),
      },
    },
    partnerA: statusOf(partnerA),
    partnerB: statusOf(partnerB),
  };
  const degraded = bacaDegraded || !partnerA.ok || !partnerB.ok;

  sendJson(request.response, 200, {
    childId,
    mode,
    degraded,
    data: {
      nextPath: learningPath.ok ? learningPath.body : null,
      libraryStories: library.ok && Array.isArray(library.body?.stories) ? library.body.stories : [],
      progress: progress.ok ? progress.body : null,
      partnerStories: partnerA.ok && Array.isArray(partnerA.body?.items) ? partnerA.body.items : [],
      recommendations: partnerB.ok && Array.isArray(partnerB.body?.recommendations) ? partnerB.body.recommendations : [],
    },
    sourceStatus,
  });
}

const server = http.createServer((request, response) => {
  const origin = request.headers.origin;
  if (origin) {
    if (!mobileOrigins.has(origin)) {
      sendJson(response, 403, { error: 'ORIGIN_NOT_ALLOWED' });
      return;
    }
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
  }
  if (request.method === 'OPTIONS') {
    if (origin && mobileOrigins.has(origin)) {
      response.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Accept',
        'Access-Control-Max-Age': '600',
      });
      response.end();
      return;
    }
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const requestUrl = new URL(request.url, 'http://127.0.0.1');
  if (request.method === 'GET' && requestUrl.pathname === '/api/composite/child-feed') {
    void compositeChildFeed(requestUrl, { headers: request.headers, response });
    return;
  }
  sendJson(response, 404, { error: 'NOT_FOUND' });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Baca integration service listening on http://127.0.0.1:${port}`);
});

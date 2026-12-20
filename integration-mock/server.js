'use strict';

const express = require('express');

const app = express();
const port = Number.parseInt(process.env.PORT || '8090', 10);
const partnerKey = process.env.MOCK_PARTNER_KEY || 'local-mock-key-change-me';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

app.use((request, response, next) => {
  const isPublicRoute = request.path === '/' || request.path.endsWith('/health');
  if (isPublicRoute) return next();

  if (request.get('X-API-Key') !== partnerKey) {
    return response.status(401).json({ error: 'INVALID_API_KEY' });
  }
  return next();
});

app.get('/', (_request, response) => {
  response.type('html').send(`<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Baca Integration Mock</title></head>
  <body>
    <main>
      <h1>Baca integration mock hub</h1>
      <p>Local simulation for 2 external groups: Partner A and Partner B.</p>
      <p>Mock only; responses do not come from real partner systems.</p>
    </main>
  </body>
</html>`);
});

app.get('/partner-a/health', (_request, response) => {
  response.json({ status: 'ok', group: 'partner-a' });
});

app.get('/partner-b/health', (_request, response) => {
  response.json({ status: 'ok', group: 'partner-b' });
});

function parseMode(value) {
  const mode = value || 'ok';
  if (!['ok', 'empty', 'error', 'slow'].includes(mode)) return null;
  return mode;
}

function delayForSlowMode(mode) {
  return mode === 'slow' ? new Promise((resolve) => setTimeout(resolve, 4000)) : Promise.resolve();
}

app.get('/partner-a/stories', async (request, response) => {
  const mode = parseMode(request.query.mode);
  if (!mode) return response.status(400).json({ error: 'INVALID_MODE' });

  const level = request.query.level === undefined ? 1 : Number(request.query.level);
  if (!Number.isInteger(level) || level < 1) {
    return response.status(400).json({ error: 'INVALID_LEVEL' });
  }

  const theme = typeof request.query.theme === 'string' ? request.query.theme : undefined;
  if (mode === 'error') {
    return response.status(503).json({ error: 'MOCK_PARTNER_A_UNAVAILABLE', isMock: true });
  }
  await delayForSlowMode(mode);

  const items = mode === 'empty' ? [] : [
    { id: 'partner-a-story-1', level, theme: theme || 'animals', title: 'The Patient Deer', isMock: true },
    { id: 'partner-a-story-2', level, theme: theme || 'nature', title: 'A Walk by the River', isMock: true },
  ];
  return response.json({ group: 'partner-a', level, theme: theme || null, items, isMock: true });
});

app.get('/partner-b/recommendations', async (request, response) => {
  const mode = parseMode(request.query.mode);
  if (!mode) return response.status(400).json({ error: 'INVALID_MODE' });
  const childId = typeof request.query.childId === 'string' ? request.query.childId.trim() : '';
  if (!childId) return response.status(400).json({ error: 'CHILD_ID_REQUIRED' });

  if (mode === 'error') {
    return response.status(502).json({ error: 'MOCK_PARTNER_B_BAD_GATEWAY', isMock: true });
  }
  await delayForSlowMode(mode);

  const recommendations = mode === 'empty' ? [] : [
    { id: 'partner-b-rec-1', title: 'Animal Words for Beginners', reason: 'Practice short reading passages', isMock: true },
    { id: 'partner-b-rec-2', title: 'Read Aloud: River Story', reason: 'Build reading fluency', isMock: true },
  ];
  return response.json({ group: 'partner-b', childId, recommendations, isMock: true });
});

app.use((_request, response) => {
  response.status(404).json({ error: 'NOT_FOUND' });
});

app.listen(port, '127.0.0.1', () => {
  console.log(`Baca integration mock listening on http://127.0.0.1:${port}`);
});

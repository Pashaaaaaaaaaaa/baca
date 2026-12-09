const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');

const baseUrl = (process.env.BACA_API_BASE_URL || 'http://localhost:8080/api').replace(/\/$/, '');
const partnerKey = process.env.BACA_TEST_PARTNER_API_KEY || 'B6_TEST_PARTNER_KEY_ONLY_1234567890abcdef';
const password = 'B6_Test_Only_Password_123!';
const email = `b6-${randomUUID().replaceAll('-', '')}@example.invalid`;
let passed = 0;

function request(method, path, headers = {}, body) {
  const args = ['--silent', '--show-error', '--write-out', '\n__STATUS__:%{http_code}', '-X', method, `${baseUrl}${path}`, '--header', 'Accept: application/json'];
  for (const [name, value] of Object.entries(headers)) args.push('--header', `${name}: ${value}`);
  if (body !== undefined) args.push('--header', 'Content-Type: application/json', '--data-binary', JSON.stringify(body));
  const result = spawnSync('curl.exe', args, { encoding: 'utf8', windowsHide: true });
  if (result.error || result.status !== 0) throw new Error(`curl.exe failed for ${method} ${path}`);
  const marker = '\n__STATUS__:';
  const offset = result.stdout.lastIndexOf(marker);
  if (offset < 0) throw new Error(`No HTTP response status for ${method} ${path}`);
  const status = Number(result.stdout.slice(offset + marker.length));
  const rawBody = result.stdout.slice(0, offset);
  return { status, body: rawBody ? JSON.parse(rawBody) : null };
}

function expect(name, response, expected) {
  if (response.status !== expected) throw new Error(`${name} returned HTTP ${response.status}; expected ${expected}`);
  passed += 1;
  console.log(`PASS ${name} (${expected})`);
}

async function main() {
  expect('health', request('GET', '/health'), 200);
  expect('register', request('POST', '/auth/register', {}, { name: 'Wali Uji', email, password }), 201);
  const login = request('POST', '/auth/login', {}, { email, password });
  expect('login', login, 200);
  const token = login.body.accessToken;
  if (!token || login.body.tokenType !== 'Bearer') throw new Error('Login response did not contain a Bearer token');
  const auth = { Authorization: `Bearer ${token}` };

  const created = request('POST', '/children', auth, { name: 'Anak Uji', age: 6, pin: '4826' });
  expect('create child', created, 201);
  const childId = created.body.id;
  if (!childId || created.body.pin) throw new Error('Child response is missing ID or exposed a PIN');
  const children = request('GET', '/children', auth);
  expect('list children', children, 200);
  if (children.body.count !== 1) throw new Error('Child list count was not 1');

  expect('next lesson', request('GET', `/path/${childId}/next`, auth), 200);
  const library = request('GET', '/library?level=1&tema=hewan&limit=20', auth);
  expect('library', library, 200);
  if (!library.body.stories.length) throw new Error('Seeded library story was not returned');

  const question = request('GET', `/quiz/next?childId=${childId}&difficulty=1`, auth);
  expect('next quiz', question, 200);
  if (Object.hasOwn(question.body, 'answer')) throw new Error('Quiz response leaked its correct answer');
  expect('quiz answer', request('POST', '/quiz/answer', auth, {
    childId, questionId: question.body.questionId, selectedOptionId: 'a', letterFocus: 'b',
  }), 200);
  expect('reading practice', request('POST', '/practice/reading', auth, {
    childId, storyId: 'story-1', spokenText: 'Kancil berlari cepat di tepi sungai.',
  }), 201);
  expect('child progress', request('GET', `/progress/${childId}`, auth), 200);
  expect('non-owned child hidden', request('GET', `/progress/${randomUUID()}`, auth), 404);
  expect('JWT required', request('GET', '/children'), 401);

  const otherEmail = `b6-${randomUUID().replaceAll('-', '')}@example.invalid`;
  expect('register second test account', request('POST', '/auth/register', {}, { name: 'Wali Uji Kedua', email: otherEmail, password }), 201);
  const otherLogin = request('POST', '/auth/login', {}, { email: otherEmail, password });
  expect('login second test account', otherLogin, 200);
  expect('cross-account child access hidden', request('GET', `/progress/${childId}`, {
    Authorization: `Bearer ${otherLogin.body.accessToken}`,
  }), 404);

  const partner = request('GET', '/partner/progress-summary?dateFrom=2026-12-01&dateTo=2026-12-10', { 'X-API-Key': partnerKey });
  expect('partner aggregate', partner, 200);
  if (Object.hasOwn(partner.body, 'children') || Object.hasOwn(partner.body, 'childId')) throw new Error('Partner response exposed individual child data');
  expect('partner API key required', request('GET', '/partner/progress-summary', { 'X-API-Key': 'INVALID_DOCUMENTATION_KEY' }), 401);

  expect('auth rate-limit warmup', request('POST', '/auth/login', {}, { email, password: 'Wrong_Documentation_Password_123!' }), 401);
  const limited = request('POST', '/auth/login', {}, { email, password: 'Wrong_Documentation_Password_123!' });
  expect('auth rate limit', limited, 429);
  if (!limited.body.error.requestId) throw new Error('429 response did not include requestId');

  console.log(`Completed ${passed} curl.exe checks against ${baseUrl}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

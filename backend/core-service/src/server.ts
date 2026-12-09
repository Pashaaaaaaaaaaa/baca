import { randomUUID, createHmac } from 'node:crypto';
import Fastify, { LogController, type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { z, ZodError, type ZodType } from 'zod';
import { authenticatePartner, authenticateUser, hashSecret, HttpError, issueAccessToken, requireChildOwnership, verifySecret } from './auth';
import { config } from './config';
import { pool } from './db';
import { applyAuthIpLimit, applyUserLimit, clearBucket, enforceLimit, isLocked } from './rate-limit';

const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: z.string().min(8).max(128),
}).strict();
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) }).strict();
const createChildSchema = z.object({
  name: z.string().trim().min(1).max(100),
  age: z.coerce.number().int().min(1).max(18),
  pin: z.string().regex(/^\d{4}$/),
}).strict();
const answerSchema = z.object({
  childId: z.string().uuid(),
  questionId: z.string().min(1).max(64),
  selectedOptionId: z.string().min(1).max(32),
  letterFocus: z.string().min(1).max(5).optional(),
}).strict();
const readingSchema = z.object({
  childId: z.string().uuid(),
  storyId: z.string().min(1).max(64),
  spokenText: z.string().trim().min(1).max(5000),
}).strict();

type PrincipalRequest = FastifyRequest & { principal?: { userId?: string; partnerId?: string } };

function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Permintaan tidak valid');
  return result.data;
}

function userIdOf(request: FastifyRequest): string {
  const userId = (request as PrincipalRequest).principal?.userId;
  if (!userId) throw new HttpError(401, 'UNAUTHORIZED', 'Autentikasi diperlukan');
  return userId;
}

function userHooks(write = false) {
  return {
    onRequest: [authenticateUser],
    preHandler: async (request: FastifyRequest, reply: FastifyReply) => {
      await applyUserLimit(request, reply, write);
    },
  };
}

function normalizeWords(text: string): string[] {
  return text.toLocaleLowerCase('id-ID').match(/[\p{L}\p{N}]+/gu) ?? [];
}

function parseCursor(cursor?: string): number {
  if (!cursor) return 0;
  try {
    const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
    const offset = Number(decoded);
    if (Number.isSafeInteger(offset) && offset >= 0 && offset <= 100_000) return offset;
  } catch {
    // Fall through to the validation error below.
  }
  throw new HttpError(400, 'VALIDATION_ERROR', 'Cursor tidak valid');
}

function nextCursor(offset: number, limit: number, count: number): string | null {
  return offset + limit < count ? Buffer.from(String(offset + limit)).toString('base64url') : null;
}

function logAccountKey(value: string): string {
  return createHmac('sha256', config.jwtSecret).update(value).digest('hex').slice(0, 16);
}

export function buildServer(): FastifyInstance {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
      redact: ['req.headers.authorization', 'req.headers.x-api-key', 'req.headers.cookie', 'req.body', 'req.query'],
    },
    logController: new LogController({ disableRequestLogging: true }),
    trustProxy: true,
    genReqId: (request) => {
      const suppliedId = request.headers['x-request-id'];
      return typeof suppliedId === 'string' && /^[a-zA-Z0-9._-]{1,80}$/.test(suppliedId)
        ? suppliedId
        : randomUUID();
    },
    bodyLimit: 1_048_576,
  });

  app.register(helmet, { contentSecurityPolicy: false });
  app.register(cors, { origin: config.appOrigins, methods: ['GET', 'POST'], allowedHeaders: ['Authorization', 'Content-Type', 'X-API-Key'] });

  app.addHook('onRequest', async (request, reply) => {
    reply.header('X-Request-ID', request.id);
  });

  app.addHook('onResponse', async (request, reply) => {
    app.log.info({
      event: 'http_request',
      requestId: request.id,
      method: request.method,
      route: request.routeOptions.url ?? 'unmatched',
      status: reply.statusCode,
      durationMs: Math.round(reply.elapsedTime),
      ratePolicy: request.ratePolicy ?? 'edge',
      rateLimited: reply.statusCode === 429,
    }, 'request completed');
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: { code: error.code, message: error.message, requestId: request.id } });
    }
    if (error instanceof ZodError || (error as { statusCode?: number }).statusCode === 400) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Permintaan tidak valid', requestId: request.id } });
    }
    if ((error as { code?: string }).code === '23505') {
      return reply.code(409).send({ error: { code: 'EMAIL_ALREADY_REGISTERED', message: 'Email sudah terdaftar', requestId: request.id } });
    }
    app.log.error({ event: 'request_failed', requestId: request.id, route: request.routeOptions.url ?? 'unmatched' }, 'request failed');
    return reply.code(500).send({ error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan', requestId: request.id } });
  });

  app.get('/api/health', async (_request, reply) => {
    await pool.query('SELECT 1');
    return reply.send({ status: 'ok', service: 'baca-core', timestamp: new Date().toISOString() });
  });

  app.post('/api/auth/register', async (request, reply) => {
    if (!await applyAuthIpLimit(request, reply)) return;
    const body = parse(registerSchema, request.body);
    const passwordHash = await hashSecret(body.password);
    const result = await pool.query<{ id: string; name: string; email: string }>(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
      [body.name, body.email, passwordHash],
    );
    return reply.code(201).send(result.rows[0]);
  });

  app.post('/api/auth/login', async (request, reply) => {
    if (!await applyAuthIpLimit(request, reply)) return;
    const body = parse(loginSchema, request.body);
    const failedKey = `login-fail:${body.email}`;
    const failedWindow = 15 * 60_000;
    if (await isLocked(failedKey, 10, failedWindow)) {
      await enforceLimit(request, reply, 'auth', failedKey, { count: 10, windowMs: failedWindow });
      return;
    }
    const result = await pool.query<{ id: string; password_hash: string }>(
      'SELECT id, password_hash FROM users WHERE email = $1', [body.email],
    );
    const user = result.rows[0];
    if (!user || !await verifySecret(body.password, user.password_hash)) {
      const failed = await enforceLimit(request, reply, 'auth', failedKey, { count: 10, windowMs: failedWindow });
      if (!failed) return;
      request.log.warn({ event: 'login_failed', requestId: request.id, accountKey: logAccountKey(body.email) }, 'login rejected');
      return reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Email atau password salah', requestId: request.id } });
    }
    await clearBucket(failedKey);
    return reply.send({ accessToken: issueAccessToken(user.id), tokenType: 'Bearer', expiresIn: 3600 });
  });

  app.get('/api/children', userHooks(), async (request, reply) => {
    const result = await pool.query(
      'SELECT id, name, age, level, stars FROM children WHERE parent_id = $1 ORDER BY created_at, id',
      [userIdOf(request)],
    );
    return reply.send({ items: result.rows, count: result.rowCount ?? 0 });
  });

  app.post('/api/children', userHooks(true), async (request, reply) => {
    const body = parse(createChildSchema, request.body);
    const level = body.age <= 6 ? 1 : body.age <= 9 ? 2 : 3;
    const pinHash = await hashSecret(body.pin);
    const result = await pool.query(
      `INSERT INTO children (parent_id, name, age, level, pin_hash)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, name, age, level, stars`,
      [userIdOf(request), body.name, body.age, level, pinHash],
    );
    return reply.code(201).send(result.rows[0]);
  });

  app.get<{ Params: { childId: string } }>('/api/path/:childId/next', userHooks(), async (request, reply) => {
    const childId = z.string().uuid().parse(request.params.childId);
    const result = await pool.query<{ id: string; level: number }>(
      'SELECT id, level FROM children WHERE id = $1 AND parent_id = $2', [childId, userIdOf(request)],
    );
    const child = result.rows[0];
    if (!child) throw new HttpError(404, 'NOT_FOUND', 'Resource tidak ditemukan');
    const lessons = [
      { module: 'Huruf A-E', lesson: 'Mengenal bunyi huruf B dan D', targetWords: ['bola', 'buku', 'daun', 'dada'] },
      { module: 'Suku kata', lesson: 'Membaca suku kata sederhana', targetWords: ['ba', 'bi', 'bu', 'da', 'di'] },
      { module: 'Kata dan kalimat', lesson: 'Membaca kalimat pendek', targetWords: ['saya', 'baca', 'buku'] },
    ];
    const lesson = lessons[child.level - 1];
    return reply.send({ childId: child.id, level: child.level, ...lesson });
  });

  app.get('/api/library', userHooks(), async (request, reply) => {
    const querySchema = z.object({
      level: z.coerce.number().int().min(1).max(3).optional(),
      tema: z.string().trim().max(50).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      cursor: z.string().optional(),
    });
    const query = parse(querySchema, request.query);
    const offset = parseCursor(query.cursor);
    const values: unknown[] = [];
    const filters: string[] = [];
    if (query.level !== undefined) {
      values.push(query.level);
      filters.push(`level = $${values.length}`);
    }
    if (query.tema) {
      values.push(query.tema.toLocaleLowerCase('id-ID'));
      filters.push(`lower(tema) = $${values.length}`);
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countResult = await pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM stories ${where}`, values);
    const count = Number(countResult.rows[0].count);
    const pageValues = [...values, query.limit, offset];
    const stories = await pool.query(
      `SELECT id, level, tema, title, word_count AS words, text FROM stories ${where}
       ORDER BY level, id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      pageValues,
    );
    return reply.send({ count, nextCursor: nextCursor(offset, query.limit, count), stories: stories.rows });
  });

  app.get('/api/quiz/next', userHooks(), async (request, reply) => {
    const query = parse(z.object({
      childId: z.string().uuid(),
      difficulty: z.coerce.number().int().min(1).max(5).default(1),
    }), request.query);
    await requireChildOwnership(query.childId, userIdOf(request));
    const result = await pool.query<{
      question_id: string; difficulty: number; prompt: string; options: { id: string; text: string }[];
    }>(
      `SELECT q.id AS question_id, q.difficulty, q.prompt,
              json_agg(json_build_object('id', o.id, 'text', o.text) ORDER BY o.id) AS options
       FROM quiz_questions q JOIN quiz_options o ON o.question_id = q.id
       WHERE q.difficulty = $2
         AND NOT EXISTS (SELECT 1 FROM quiz_attempts a WHERE a.child_id = $1 AND a.question_id = q.id)
       GROUP BY q.id ORDER BY q.id LIMIT 1`,
      [query.childId, query.difficulty],
    );
    const question = result.rows[0];
    if (!question) throw new HttpError(404, 'NOT_FOUND', 'Soal tidak tersedia');
    return reply.send({ questionId: question.question_id, childId: query.childId, difficulty: question.difficulty, prompt: question.prompt, options: question.options });
  });

  app.post('/api/quiz/answer', userHooks(true), async (request, reply) => {
    const body = parse(answerSchema, request.body);
    const parentId = userIdOf(request);
    await requireChildOwnership(body.childId, parentId);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM children WHERE id = $1 AND parent_id = $2 FOR UPDATE', [body.childId, parentId]);
      const questionResult = await client.query<{ difficulty: number; letter_focus: string }>(
        'SELECT difficulty, letter_focus FROM quiz_questions WHERE id = $1', [body.questionId],
      );
      if (!questionResult.rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Soal tidak ditemukan');
      const optionResult = await client.query<{ is_correct: boolean; text: string }>(
        'SELECT is_correct, text FROM quiz_options WHERE question_id = $1 AND id = $2', [body.questionId, body.selectedOptionId],
      );
      if (!optionResult.rows[0]) throw new HttpError(400, 'VALIDATION_ERROR', 'Pilihan jawaban tidak valid');
      const existing = await client.query<{ is_correct: boolean }>(
        'SELECT is_correct FROM quiz_attempts WHERE child_id = $1 AND question_id = $2', [body.childId, body.questionId],
      );
      const recorded = existing.rows[0]?.is_correct ?? optionResult.rows[0].is_correct;
      if (!existing.rows[0]) {
        await client.query(
          `INSERT INTO quiz_attempts (child_id, question_id, selected_option_id, is_correct, letter_focus)
           VALUES ($1, $2, $3, $4, $5)`,
          [body.childId, body.questionId, body.selectedOptionId, recorded, body.letterFocus ?? questionResult.rows[0].letter_focus],
        );
        if (recorded) {
          await client.query('UPDATE children SET stars = stars + 1 WHERE id = $1', [body.childId]);
          await client.query('INSERT INTO child_mastered_words (child_id, word) VALUES ($1, $2) ON CONFLICT DO NOTHING', [body.childId, optionResult.rows[0].text.toLocaleLowerCase('id-ID')]);
        }
        await client.query('INSERT INTO child_activity (child_id) VALUES ($1) ON CONFLICT DO NOTHING', [body.childId]);
      }
      await client.query('COMMIT');
      const difficulty = questionResult.rows[0].difficulty;
      return reply.send({
        childId: body.childId,
        recorded: true,
        correct: recorded,
        nextDifficulty: recorded ? Math.min(5, difficulty + 1) : Math.max(1, difficulty - 1),
        recommendation: recorded ? 'Lanjut ke suku kata berikutnya!' : `Latih pembedaan huruf ${questionResult.rows[0].letter_focus}`,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });

  app.post('/api/practice/reading', userHooks(true), async (request, reply) => {
    const body = parse(readingSchema, request.body);
    await requireChildOwnership(body.childId, userIdOf(request));
    const storyResult = await pool.query<{ text: string }>('SELECT text FROM stories WHERE id = $1', [body.storyId]);
    if (!storyResult.rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Bahan bacaan tidak ditemukan');
    const target = new Set(normalizeWords(storyResult.rows[0].text));
    const spoken = new Set(normalizeWords(body.spokenText));
    const matched = [...target].filter((word) => spoken.has(word)).length;
    const accuracyPercent = target.size ? Math.round((matched / target.size) * 1000) / 10 : 0;
    await pool.query(
      'INSERT INTO reading_practices (child_id, story_id, accuracy_percent) VALUES ($1, $2, $3)',
      [body.childId, body.storyId, accuracyPercent],
    );
    await pool.query('INSERT INTO child_activity (child_id) VALUES ($1) ON CONFLICT DO NOTHING', [body.childId]);
    return reply.code(201).send({ childId: body.childId, storyId: body.storyId, accuracyPercent, recordedAt: new Date().toISOString() });
  });

  app.get<{ Params: { childId: string } }>('/api/progress/:childId', userHooks(), async (request, reply) => {
    const childId = z.string().uuid().parse(request.params.childId);
    const childResult = await pool.query<{ stars: number }>(
      'SELECT stars FROM children WHERE id = $1 AND parent_id = $2', [childId, userIdOf(request)],
    );
    const child = childResult.rows[0];
    if (!child) throw new HttpError(404, 'NOT_FOUND', 'Resource tidak ditemukan');
    const [mastered, weak, activity] = await Promise.all([
      pool.query<{ count: string }>(
        'SELECT count(*)::text AS count FROM child_mastered_words WHERE child_id = $1', [childId],
      ),
      pool.query<{ letter_focus: string }>(
        `SELECT letter_focus FROM quiz_attempts WHERE child_id = $1 AND NOT is_correct
         GROUP BY letter_focus ORDER BY count(*) DESC, letter_focus LIMIT 10`, [childId],
      ),
      pool.query<{ activity_date: string }>(
        'SELECT activity_date::text FROM child_activity WHERE child_id = $1 AND activity_date >= current_date - 365 ORDER BY activity_date DESC', [childId],
      ),
    ]);
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    let streakDays = 0;
    let expected = activity.rows[0]?.activity_date === today ? today : yesterday;
    for (const row of activity.rows) {
      if (row.activity_date !== expected) break;
      streakDays += 1;
      expected = new Date(new Date(`${expected}T00:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10);
    }
    const stars = Number(child.stars);
    const badges = stars >= 10 ? ['Pembaca Pemula', 'Bintang Fonik'] : stars > 0 ? ['Pembaca Pemula'] : [];
    return reply.send({
      childId,
      streakDays,
      stars,
      masteredWords: Number(mastered.rows[0].count),
      weakLetters: weak.rows.map((row) => row.letter_focus),
      badges,
    });
  });

  app.get('/api/partner/progress-summary', {
    onRequest: [authenticatePartner],
    preHandler: async (request, reply) => {
      const partnerId = request.principal?.partnerId;
      if (!partnerId) throw new HttpError(401, 'UNAUTHORIZED', 'Autentikasi mitra diperlukan');
      await enforceLimit(request, reply, 'partner', `partner:${partnerId}`);
    },
  }, async (request, reply) => {
    const query = parse(z.object({
      dateFrom: z.string().date().optional(),
      dateTo: z.string().date().optional(),
    }), request.query);
    const dateTo = query.dateTo ?? new Date().toISOString().slice(0, 10);
    const dateFrom = query.dateFrom ?? new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
    if (dateFrom > dateTo || Date.parse(`${dateTo}T00:00:00Z`) - Date.parse(`${dateFrom}T00:00:00Z`) > 366 * 86_400_000) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Rentang tanggal tidak valid');
    }
    const [active, topics, levels] = await Promise.all([
      pool.query<{ count: string }>(
        `SELECT count(DISTINCT child_id)::text AS count FROM child_activity
         WHERE activity_date BETWEEN $1::date AND $2::date`, [dateFrom, dateTo],
      ),
      pool.query<{ tema: string }>('SELECT DISTINCT tema FROM stories ORDER BY tema'),
      pool.query<{ level: number }>('SELECT DISTINCT level FROM stories ORDER BY level'),
    ]);
    return reply.send({
      platform: 'Baca (K01)',
      activeLearners: Number(active.rows[0].count),
      recommendedTopics: topics.rows.map((row) => row.tema),
      availableLevels: levels.rows.map((row) => row.level),
    });
  });

  return app;
}

const app = buildServer();

async function start(): Promise<void> {
  await app.listen({ host: config.host, port: config.port });
}

start().catch(() => {
  console.error(JSON.stringify({ event: 'startup_failed' }));
  process.exitCode = 1;
});

const cleanupTimer = setInterval(() => {
  void pool.query("DELETE FROM rate_limit_buckets WHERE window_started_at < now() - interval '1 hour'")
    .catch(() => app.log.warn({ event: 'rate_limit_cleanup_failed' }, 'rate limit cleanup skipped'));
}, 10 * 60_000);
cleanupTimer.unref();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void app.close().finally(() => pool.end().finally(() => process.exit(0)));
  });
}

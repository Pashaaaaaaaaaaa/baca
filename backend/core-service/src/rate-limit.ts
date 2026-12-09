import { createHmac } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config';
import { pool } from './db';

export type RatePolicy = 'auth' | 'authenticated' | 'write' | 'partner';

type LimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
};

const limits: Record<RatePolicy, { count: number; windowMs: number }> = {
  auth: { count: 5, windowMs: 60_000 },
  authenticated: { count: 60, windowMs: 60_000 },
  write: { count: 30, windowMs: 60_000 },
  partner: { count: 120, windowMs: 60_000 },
};

function bucketDigest(value: string): string {
  return createHmac('sha256', config.jwtSecret).update(value).digest('hex');
}

async function increment(bucket: string, limit: number, windowMs: number): Promise<LimitResult> {
  const bucketKey = bucketDigest(bucket);
  const result = await pool.query<{ request_count: number; window_started_at: Date }>(
    `INSERT INTO rate_limit_buckets (bucket_key, window_started_at, request_count)
     VALUES ($1, now(), 1)
     ON CONFLICT (bucket_key) DO UPDATE SET
       request_count = CASE
         WHEN rate_limit_buckets.window_started_at + ($2::bigint * interval '1 millisecond') <= now()
           THEN 1 ELSE rate_limit_buckets.request_count + 1 END,
       window_started_at = CASE
         WHEN rate_limit_buckets.window_started_at + ($2::bigint * interval '1 millisecond') <= now()
           THEN now() ELSE rate_limit_buckets.window_started_at END
     RETURNING request_count, window_started_at`,
    [bucketKey, windowMs],
  );
  const row = result.rows[0];
  const resetAt = row.window_started_at.getTime() + windowMs;
  const resetSeconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  return {
    allowed: row.request_count <= limit,
    limit,
    remaining: Math.max(0, limit - row.request_count),
    resetSeconds,
  };
}

async function peek(bucket: string, limit: number, windowMs: number): Promise<boolean> {
  const result = await pool.query<{ request_count: number; window_started_at: Date }>(
    'SELECT request_count, window_started_at FROM rate_limit_buckets WHERE bucket_key = $1',
    [bucketDigest(bucket)],
  );
  const row = result.rows[0];
  return Boolean(row && row.window_started_at.getTime() + windowMs > Date.now() && row.request_count >= limit);
}

function applyHeaders(reply: FastifyReply, result: LimitResult): void {
  reply.header('RateLimit-Limit', result.limit);
  reply.header('RateLimit-Remaining', result.remaining);
  reply.header('RateLimit-Reset', result.resetSeconds);
  if (!result.allowed) reply.header('Retry-After', result.resetSeconds);
}

export async function enforceLimit(
  request: FastifyRequest,
  reply: FastifyReply,
  policy: RatePolicy,
  identity: string,
  override?: { count: number; windowMs: number },
): Promise<boolean> {
  const limit = override ?? limits[policy];
  const result = await increment(`${policy}:${identity}`, limit.count, limit.windowMs);
  applyHeaders(reply, result);
  request.ratePolicy = policy;
  if (!result.allowed) {
    reply.code(429).send({
      error: {
        code: 'RATE_LIMITED',
        message: 'Terlalu banyak permintaan',
        requestId: request.id,
      },
    });
    return false;
  }
  return true;
}

export async function isLocked(bucket: string, count: number, windowMs: number): Promise<boolean> {
  return peek(bucket, count, windowMs);
}

export async function clearBucket(bucket: string): Promise<void> {
  await pool.query('DELETE FROM rate_limit_buckets WHERE bucket_key = $1', [bucketDigest(bucket)]);
}

export async function applyUserLimit(request: FastifyRequest, reply: FastifyReply, write = false): Promise<boolean> {
  const userId = request.principal?.userId;
  if (!userId) throw new Error('Authenticated route missing principal');
  const ok = await enforceLimit(request, reply, 'authenticated', `user:${userId}`);
  if (!ok || !write) return ok;
  return enforceLimit(request, reply, 'write', `user:${userId}`);
}

export async function applyAuthIpLimit(request: FastifyRequest, reply: FastifyReply): Promise<boolean> {
  return enforceLimit(request, reply, 'auth', `ip:${request.ip}`);
}

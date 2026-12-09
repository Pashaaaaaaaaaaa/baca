import { createHash, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config';
import { pool } from './db';

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function authenticateUser(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const authorization = request.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Autentikasi diperlukan');
  }
  try {
    const decoded = jwt.verify(authorization.slice(7), config.jwtSecret, {
      algorithms: ['HS256'],
      issuer: config.issuer,
      audience: config.audience,
    }) as JwtPayload;
    if (typeof decoded.sub !== 'string') throw new Error('Invalid subject');
    request.principal = { userId: decoded.sub };
  } catch {
    throw new HttpError(401, 'UNAUTHORIZED', 'Token tidak valid atau kedaluwarsa');
  }
}

export async function authenticatePartner(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const candidate = request.headers['x-api-key'];
  if (typeof candidate !== 'string' || candidate.length < 1 || candidate.length > 512) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Autentikasi mitra diperlukan');
  }
  const received = createHash('sha256').update(candidate).digest();
  const expected = createHash('sha256').update(config.partnerApiKey).digest();
  if (!timingSafeEqual(received, expected)) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Kredensial mitra tidak valid');
  }
  request.principal = { partnerId: config.partnerId };
}

export async function requireChildOwnership(childId: string, parentId: string): Promise<void> {
  const result = await pool.query('SELECT 1 FROM children WHERE id = $1 AND parent_id = $2', [childId, parentId]);
  if (result.rowCount === 0) throw new HttpError(404, 'NOT_FOUND', 'Resource tidak ditemukan');
}

export async function hashSecret(value: string): Promise<string> {
  return bcrypt.hash(value, 12);
}

export async function verifySecret(value: string, hash: string): Promise<boolean> {
  return bcrypt.compare(value, hash);
}

export function issueAccessToken(userId: string): string {
  return jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: userId,
    issuer: config.issuer,
    audience: config.audience,
    expiresIn: '1h',
  });
}

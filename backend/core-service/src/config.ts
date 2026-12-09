import { config as loadDotEnv } from 'dotenv';

if (process.env.NODE_ENV !== 'production') {
  loadDotEnv({ path: process.env.ENV_FILE ?? '../.env' });
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  host: process.env.HOST ?? (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'),
  port: Number(process.env.PORT ?? 8000),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret,
  partnerApiKey: required('PARTNER_API_KEY'),
  partnerId: process.env.PARTNER_ID ?? 'partner',
  appOrigins: (process.env.APP_ORIGINS ?? 'http://localhost:19006')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  issuer: 'baca-core',
  audience: 'baca-app',
};

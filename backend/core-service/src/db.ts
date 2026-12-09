import pg from 'pg';
import { config } from './config';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  application_name: 'baca-core-service',
});

pool.on('error', () => {
  // Do not print driver error text; it may include connection metadata.
  console.error(JSON.stringify({ event: 'database_pool_error' }));
});

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const host = process.env['SQL_HOST'] ?? '';
    const isUnixSocket = host.startsWith('/');
    const portEnv = process.env['SQL_PORT'];
    const sslEnv = process.env['SQL_SSL'];
    global._postgresPool = new Pool({
      host,
      port: !isUnixSocket && portEnv ? Number(portEnv) : undefined,
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      ssl: !isUnixSocket && sslEnv === 'true' ? { rejectUnauthorized: false } : undefined,
      // A small host or a test database may take fewer connections.
      max: Number(process.env['SQL_POOL_MAX'] ?? 10) || 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

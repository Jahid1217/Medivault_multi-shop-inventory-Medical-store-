import dotenv from 'dotenv';
import pg from 'pg';
import * as sqlite from './sqlite.js';

dotenv.config();

// Determine which database to use
const USE_SQLITE = process.env.USE_SQLITE === 'true' || !process.env.DATABASE_URL;
let pool: any = null;

// Initialize PostgreSQL if DATABASE_URL is provided
if (!USE_SQLITE) {
  const { Pool } = pg;
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  pool.on('error', (err: any) => {
    console.error('Unexpected error on idle PostgreSQL client', err);
    // Don't exit, allow fallback to SQLite
  });
}

export default pool;

// Query function that works with both PostgreSQL and SQLite
export async function query(text: string, params?: any[]) {
  if (USE_SQLITE) {
    return await sqlite.query(text, params);
  }

  // PostgreSQL
  if (!pool) {
    throw new Error('PostgreSQL pool not initialized');
  }

  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (duration > 100) {
    console.log('Slow query:', { text: text.substring(0, 80), duration, rows: res.rowCount });
  }
  return res;
}

// Get client for transactions
export async function getClient() {
  if (USE_SQLITE) {
    return await sqlite.getClient();
  }

  if (!pool) {
    throw new Error('PostgreSQL pool not initialized');
  }
  
  const client = await pool.connect();
  return client;
}

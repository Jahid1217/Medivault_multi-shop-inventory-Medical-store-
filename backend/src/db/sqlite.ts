import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '../../medivault.db');

// Create SQLite database connection
const db = new Database(dbPath, {
  verbose: process.env.DEBUG_SQL ? console.log : undefined,
});

// Enable foreign keys
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

console.log(`📁 SQLite Database: ${dbPath}`);

// Query function to match PostgreSQL API
export async function query(text: string, params?: any[]) {
  try {
    // Convert PostgreSQL-style $1, $2 to ? placeholders
    const sqliteText = text.replace(/\$\d+/g, '?');

    if (text.toUpperCase().startsWith('SELECT')) {
      const stmt = db.prepare(sqliteText);
      const rows = stmt.all(...(params || []));
      return {
        rows,
        rowCount: rows.length,
      };
    } else {
      const stmt = db.prepare(sqliteText);
      const result = stmt.run(...(params || []));
      return {
        rows: [],
        rowCount: result.changes,
      };
    }
  } catch (error) {
    console.error('SQLite Query Error:', { text, params, error });
    throw error;
  }
}

// Get client for transactions
export async function getClient() {
  return {
    query: query,
    release: () => {
      // No-op for SQLite
    },
  };
}

export default db;

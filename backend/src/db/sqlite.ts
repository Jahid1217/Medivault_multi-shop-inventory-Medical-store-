import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '../../medivault.db');

// Create SQLite database connection
const db = new Database(dbPath, {
  verbose: process.env.DEBUG_SQL ? console.log : undefined,
});

// Enable foreign keys
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

console.log(`SQLite Database: ${dbPath}`);

const tablesWithGeneratedIds = new Set([
  'shops',
  'users',
  'medicines',
  'medicines_master_data',
  'customers',
  'sales',
  'sale_items',
  'purchase_records',
  'audit_logs',
  'customer_deliveries',
  'notifications',
  'password_recovery_tokens',
]);

function normalizeParam(value: any) {
  if (Array.isArray(value) || (value && typeof value === 'object' && !(value instanceof Date) && !Buffer.isBuffer(value))) {
    return JSON.stringify(value);
  }

  return value;
}

function prepareSqliteQuery(text: string, params: any[] = []) {
  let sqliteText = text.replace(/\bNOW\s*\(\s*\)/gi, 'CURRENT_TIMESTAMP');
  let sqliteParams = params.map(normalizeParam);

  const insertMatch = sqliteText.match(/^\s*INSERT\s+INTO\s+([a-z_][\w]*)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
  if (insertMatch) {
    const [, tableName, columns, values] = insertMatch;
    const columnNames = columns.split(',').map((column) => column.trim().replace(/["`]/g, '').toLowerCase());

    if (tablesWithGeneratedIds.has(tableName.toLowerCase()) && !columnNames.includes('id')) {
      sqliteText = sqliteText.replace(
        insertMatch[0],
        insertMatch[0].replace(`(${columns})`, `(id, ${columns})`).replace(`(${values})`, `(?, ${values})`)
      );
      sqliteParams = [randomUUID(), ...sqliteParams];
    }
  }

  sqliteText = sqliteText.replace(/\$\d+/g, '?');

  return { sqliteText, sqliteParams };
}

// Query function to match PostgreSQL API
export async function query(text: string, params?: any[]) {
  try {
    const { sqliteText, sqliteParams } = prepareSqliteQuery(text, params || []);

    if (/^\s*(SELECT|PRAGMA)\b/i.test(sqliteText) || /\bRETURNING\b/i.test(sqliteText)) {
      const stmt = db.prepare(sqliteText);
      const rows = stmt.all(...sqliteParams);
      return {
        rows,
        rowCount: rows.length,
      };
    } else {
      const stmt = db.prepare(sqliteText);
      const result = stmt.run(...sqliteParams);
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

import { Pool, neon } from "@neondatabase/serverless";
import { drizzle as drizzleHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzlePool } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

function createHttpDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }
  const sqlClient = neon(url);
  return drizzleHttp(sqlClient, { schema });
}

function createTxDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }
  const pool = new Pool({ connectionString: url });
  return { pool, db: drizzlePool(pool, { schema }) };
}

let _httpDb: ReturnType<typeof createHttpDb> | null = null;
let _txBundle: ReturnType<typeof createTxDb> | null = null;

/**
 * Lazy HTTP Drizzle client (safe at Next.js build time, no Proxy wrapper).
 */
export function getDb() {
  if (!_httpDb) {
    _httpDb = createHttpDb();
  }
  return _httpDb;
}

/**
 * Lazy Pool-backed Drizzle client for interactive ACID SQL transactions (e.g., atomic sale + stock deduction).
 */
export function getTxDb() {
  if (!_txBundle) {
    _txBundle = createTxDb();
  }
  return _txBundle.db;
}

export async function closeTxPool() {
  if (_txBundle) {
    await _txBundle.pool.end();
    _txBundle = null;
  }
}

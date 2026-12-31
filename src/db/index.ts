import "server-only";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(`Environment variable ${name} wajib diisi.`);
  }
  return value.trim();
}

function getPoolLimit(): number {
  const raw = getRequiredEnv("DB_POOL_LIMIT");
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error("Environment variable DB_POOL_LIMIT harus berupa angka bulat >= 1.");
  }
  return parsed;
}

const globalForDb = globalThis as unknown as {
  rentalPlusPool?: mysql.Pool;
};

function createPool(): mysql.Pool {
  const databaseUrl = getRequiredEnv("DATABASE_URL");
  const connectionLimit = getPoolLimit();
  return mysql.createPool({
    uri: databaseUrl,
    connectionLimit,
    waitForConnections: true,
    queueLimit: 0,
  });
}

const pool = globalForDb.rentalPlusPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.rentalPlusPool = pool;
}

export const db = drizzle({ client: pool, schema, mode: "planetscale" });
export { pool };

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// NETLIFY_DATABASE_URL diisi otomatis bila memakai Netlify DB.
const databaseUrl = () => process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL;

export const hasDatabase = () => Boolean(databaseUrl());

const globalForDb = globalThis as typeof globalThis & { __bianglalaDb?: NodePgDatabase };

function getDb() {
  if (!globalForDb.__bianglalaDb) {
    const connectionString = databaseUrl();
    if (!connectionString) throw new Error("DATABASE_URL is required");
    const pool = new Pool({ connectionString, max: 5 });
    // Koneksi menganggur yang diputus server tidak boleh mematikan proses.
    pool.on("error", (e) => console.error("Postgres pool:", e.message));
    globalForDb.__bianglalaDb = drizzle(pool);
  }
  return globalForDb.__bianglalaDb;
}

/** Koneksi dibuat saat pertama dipakai, sehingga build tidak membutuhkan DATABASE_URL. */
export const db = new Proxy({} as NodePgDatabase, {
  get(_target, key) {
    const real = getDb();
    const value = Reflect.get(real, key);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

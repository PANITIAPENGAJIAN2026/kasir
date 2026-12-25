// Membuat atau memperbarui tabel database. Dijalankan Netlify sebelum build.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const connectionString = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL;

if (!connectionString) {
  console.warn("PERINGATAN: DATABASE_URL belum diisi. Tabel tidak dibuat dan aplikasi belum bisa dipakai.");
} else {
  const pool = new pg.Pool({ connectionString, max: 1, connectionTimeoutMillis: 20_000 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
    console.log("Tabel database siap.");
  } finally {
    await pool.end();
  }
}

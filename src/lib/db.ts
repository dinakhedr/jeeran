import "server-only";
import postgres from "postgres";

// One connection pool per server instance. On Vercel, DATABASE_URL should be
// Supabase's transaction pooler (port 6543), which needs prepare: false.
const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

export const sql =
  globalForDb.sql ??
  postgres(process.env.DATABASE_URL ?? "", {
    prepare: false,
    max: 5,
    idle_timeout: 20,
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;

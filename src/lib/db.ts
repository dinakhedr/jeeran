import "server-only";
import postgres from "postgres";

// One connection pool per server instance. On Vercel, DATABASE_URL should be
// Supabase's transaction pooler (port 6543), which needs prepare: false.
// The pooler can hang when several queries are pipelined on one connection,
// so each connection runs one query at a time (max_pipeline: 1).
const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

export const sql =
  globalForDb.sql ??
  postgres(process.env.DATABASE_URL ?? "", {
    prepare: false,
    max: 8,
    max_pipeline: 1,
    idle_timeout: 20,
    connect_timeout: 10,
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;

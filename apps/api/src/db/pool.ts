import pg from "pg";
export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ??
    "postgres://fieldops:fieldops@localhost:5432/fieldops",
});

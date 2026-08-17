import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";
const dir = resolve(
  fileURLToPath(new URL("../../migrations", import.meta.url)),
);
await pool.query(
  "CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
);
for (const name of (await readdir(dir))
  .filter((x) => x.endsWith(".sql"))
  .sort()) {
  const done = await pool.query(
    "SELECT 1 FROM schema_migrations WHERE name=$1",
    [name],
  );
  if (done.rowCount) continue;
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query(await readFile(resolve(dir, name), "utf8"));
    await c.query("INSERT INTO schema_migrations(name) VALUES($1)", [name]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
await pool.end();
console.log("Migrations applied");

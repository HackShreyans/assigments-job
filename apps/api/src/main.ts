import "reflect-metadata";
import { pool } from "./db/pool.js";
import { createApp } from "./create-app.js";

const port = Number(process.env.PORT ?? 4000);
const app = await createApp();
await app.listen(port, "0.0.0.0");
console.log(`NestJS API listening on http://localhost:${port}`);

async function shutdown() {
  await app.close();
  await pool.end();
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

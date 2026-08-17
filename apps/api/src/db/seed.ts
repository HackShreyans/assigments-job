import { pool } from "./pool.js";
const workers = [
  ["11111111-1111-4111-8111-111111111111", "Alex Rivera", "alex@example.com"],
  ["22222222-2222-4222-8222-222222222222", "Sam Chen", "sam@example.com"],
];
for (const w of workers)
  await pool.query(
    "INSERT INTO workers(id,name,email) VALUES($1,$2,$3) ON CONFLICT(id) DO NOTHING",
    w,
  );
const count = await pool.query("SELECT count(*)::int n FROM jobs");
if (count.rows[0].n === 0) {
  for (const [i, title, status] of [
    ["1", "Replace air filter", "ASSIGNED"],
    ["2", "Inspect loading bay", "EN_ROUTE"],
    ["3", "Deliver safety kit", "ON_SITE"],
  ] as const) {
    const id = `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${i}`;
    await pool.query(
      "INSERT INTO jobs(id,title,description,address,status,worker_id) VALUES($1,$2,$3,$4,$5,$6)",
      [
        id,
        title,
        "Seeded demonstration job",
        `${i} Market Street`,
        status,
        workers[Number(i) % 2][0],
      ],
    );
    await pool.query(
      "INSERT INTO job_status_events(job_id,from_status,to_status,actor,note) VALUES($1,NULL,$2,'seed',NULL)",
      [id, status],
    );
  }
}
await pool.end();
console.log("Seed data ready");

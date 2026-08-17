import type {
  AdvanceJobInput,
  CreateJobInput,
  Job,
  JobDetail,
  ListJobsQuery,
  Worker,
} from "@field-ops/contracts";
import type { Pool, PoolClient } from "pg";
import { canTransition } from "../domain.js";
import { ConflictError, NotFoundError } from "../errors/app.errors.js";
import type { OperationsModel } from "../models/operations.model.js";

const jobSelect = `SELECT j.id,j.title,j.description,j.address,j.status,j.worker_id "workerId",w.name "workerName",j.created_at "createdAt",j.updated_at "updatedAt" FROM jobs j JOIN workers w ON w.id=j.worker_id`;
const iso = (value: unknown) =>
  value instanceof Date ? value.toISOString() : String(value);
function mapJob(r: Record<string, unknown>): Job {
  return {
    ...r,
    createdAt: iso(r.createdAt),
    updatedAt: iso(r.updatedAt),
  } as Job;
}

export class PostgresOperationsModel implements OperationsModel {
  constructor(private db: Pool) {}
  async listJobs(q: ListJobsQuery) {
    const values: unknown[] = [];
    const where: string[] = [];
    if (q.workerId) {
      values.push(q.workerId);
      where.push(`j.worker_id=$${values.length}`);
    }
    if (q.status) {
      values.push(q.status);
      where.push(`j.status=$${values.length}`);
    }
    if (q.cursor) {
      values.push(q.cursor);
      where.push(`j.id>$${values.length}`);
    }
    values.push(q.limit + 1);
    const result = await this.db.query(
      `${jobSelect} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY j.id LIMIT $${values.length}`,
      values,
    );
    const rows = result.rows.map(mapJob);
    const hasMore = rows.length > q.limit;
    const items = rows.slice(0, q.limit);
    return { items, nextCursor: hasMore ? items.at(-1)!.id : null };
  }
  async findJobById(
    id: string,
    client: Pool | PoolClient = this.db,
  ): Promise<JobDetail | null> {
    const result = await client.query(`${jobSelect} WHERE j.id=$1`, [id]);
    if (!result.rowCount) return null;
    const events = await client.query(
      `SELECT id,job_id "jobId",from_status "fromStatus",to_status "toStatus",actor,note,created_at "createdAt" FROM job_status_events WHERE job_id=$1 ORDER BY created_at,id`,
      [id],
    );
    return {
      ...mapJob(result.rows[0]),
      events: events.rows.map((e) => ({ ...e, createdAt: iso(e.createdAt) })),
    } as JobDetail;
  }
  async createJob(input: CreateJobInput): Promise<JobDetail> {
    const c = await this.db.connect();
    try {
      await c.query("BEGIN");
      const worker = await c.query("SELECT id FROM workers WHERE id=$1", [
        input.workerId,
      ]);
      if (!worker.rowCount) throw new ConflictError("Worker does not exist");
      const j = await c.query(
        `INSERT INTO jobs(title,description,address,status,worker_id) VALUES($1,$2,$3,'ASSIGNED',$4) RETURNING id`,
        [input.title, input.description, input.address, input.workerId],
      );
      await c.query(
        `INSERT INTO job_status_events(job_id,from_status,to_status,actor,note) VALUES($1,NULL,'ASSIGNED',$2,NULL)`,
        [j.rows[0].id, input.actor],
      );
      const result = await this.findJobById(j.rows[0].id, c);
      await c.query("COMMIT");
      return result!;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  }
  async advanceJob(id: string, input: AdvanceJobInput): Promise<JobDetail> {
    const c = await this.db.connect();
    try {
      await c.query("BEGIN");
      // Lock first so concurrent requests for the same job serialize before the
      // idempotency lookup. The second request then observes the first's event.
      const current = await c.query(
        "SELECT status FROM jobs WHERE id=$1 FOR UPDATE",
        [id],
      );
      if (!current.rowCount) throw new NotFoundError("Job not found");
      const existing = await c.query(
        `SELECT to_status FROM job_status_events WHERE job_id=$1 AND idempotency_key=$2`,
        [id, input.idempotencyKey],
      );
      if (existing.rowCount) {
        if (existing.rows[0].to_status !== input.toStatus)
          throw new ConflictError(
            "Idempotency key was used for another transition",
          );
        const same = await this.findJobById(id, c);
        await c.query("COMMIT");
        return same!;
      }
      if (!canTransition(current.rows[0].status, input.toStatus))
        throw new ConflictError(
          `Cannot transition from ${current.rows[0].status} to ${input.toStatus}`,
        );
      await c.query("UPDATE jobs SET status=$1,updated_at=now() WHERE id=$2", [
        input.toStatus,
        id,
      ]);
      await c.query(
        `INSERT INTO job_status_events(job_id,from_status,to_status,actor,note,idempotency_key) VALUES($1,$2,$3,$4,$5,$6)`,
        [
          id,
          current.rows[0].status,
          input.toStatus,
          input.actor,
          input.note ?? null,
          input.idempotencyKey,
        ],
      );
      const result = await this.findJobById(id, c);
      await c.query("COMMIT");
      return result!;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  }
  async listWorkers(): Promise<Worker[]> {
    const r = await this.db.query(
      "SELECT id,name,email FROM workers ORDER BY name",
    );
    return r.rows;
  }
}

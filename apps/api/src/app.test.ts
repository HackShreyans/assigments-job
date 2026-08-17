import type { INestApplication } from "@nestjs/common";
import type {
  AdvanceJobInput,
  CreateJobInput,
  JobDetail,
  ListJobsQuery,
  Worker,
} from "@field-ops/contracts";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./create-app.js";
import { canTransition } from "./domain.js";
import { ConflictError } from "./errors/app.errors.js";
import type { OperationsModel } from "./models/operations.model.js";

const workerId = "11111111-1111-4111-8111-111111111111";
const jobId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

class MemoryModel implements OperationsModel {
  job: JobDetail = {
    id: jobId,
    title: "Job",
    description: "",
    address: "1 Main",
    status: "ASSIGNED",
    workerId,
    workerName: "Alex",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    events: [],
  };
  private readonly keys = new Map<string, string>();

  async listJobs(query: ListJobsQuery) {
    return {
      items: query.status && query.status !== this.job.status ? [] : [this.job],
      nextCursor: null,
    };
  }
  async findJobById(id: string) {
    return id === jobId ? this.job : null;
  }
  async createJob(input: CreateJobInput) {
    this.job = {
      ...this.job,
      title: input.title,
      address: input.address,
      workerId: input.workerId,
    };
    return this.job;
  }
  async advanceJob(id: string, input: AdvanceJobInput) {
    if (id !== jobId) throw new Error("Job not found");
    const prior = this.keys.get(input.idempotencyKey);
    if (prior) {
      if (prior !== input.toStatus) throw new ConflictError("key reused");
      return this.job;
    }
    if (!canTransition(this.job.status, input.toStatus))
      throw new ConflictError("illegal");
    this.keys.set(input.idempotencyKey, input.toStatus);
    this.job = {
      ...this.job,
      status: input.toStatus,
      events: [
        ...this.job.events,
        {
          id: crypto.randomUUID(),
          jobId,
          fromStatus: this.job.status,
          toStatus: input.toStatus,
          actor: input.actor,
          note: input.note ?? null,
          createdAt: new Date().toISOString(),
        },
      ],
    };
    return this.job;
  }
  async listWorkers(): Promise<Worker[]> {
    return [{ id: workerId, name: "Alex", email: "alex@example.com" }];
  }
}

const applications: INestApplication[] = [];
async function api(model = new MemoryModel()) {
  const app = await createApp(model);
  applications.push(app);
  return { client: request(app.getHttpServer()), model };
}
afterEach(async () => {
  await Promise.all(applications.splice(0).map((app) => app.close()));
});

describe("lifecycle", () => {
  it("allows only the next state or cancellation", () => {
    expect(canTransition("ASSIGNED", "EN_ROUTE")).toBe(true);
    expect(canTransition("EN_ROUTE", "COMPLETED")).toBe(false);
    expect(canTransition("ON_SITE", "CANCELED")).toBe(true);
    expect(canTransition("COMPLETED", "CANCELED")).toBe(false);
  });
});

describe("NestJS API", () => {
  it("reports health and workers", async () => {
    const { client } = await api();
    expect((await client.get("/health")).body).toEqual({ ok: true });
    expect((await client.get("/workers")).body).toHaveLength(1);
  });
  it("validates create input", async () => {
    const { client } = await api();
    expect(
      (await client.post("/jobs").send({ title: "", address: "x" })).status,
    ).toBe(400);
  });
  it("creates and fetches a job", async () => {
    const { client } = await api();
    const result = await client
      .post("/jobs")
      .send({
        title: "New",
        description: "",
        address: "2 Main",
        workerId,
        actor: "dispatcher",
      });
    expect(result.status).toBe(201);
    expect(result.body.title).toBe("New");
    expect((await client.get(`/jobs/${jobId}`)).status).toBe(200);
  });
  it("filters lists and rejects invalid pagination", async () => {
    const { client } = await api();
    expect(
      (await client.get("/jobs?status=COMPLETED")).body.items,
    ).toHaveLength(0);
    expect((await client.get("/jobs?limit=1000")).status).toBe(400);
  });
  it("returns missing resources and routes correctly", async () => {
    const { client } = await api();
    expect(
      (await client.get("/jobs/99999999-9999-4999-8999-999999999999")).status,
    ).toBe(404);
    expect((await client.get("/unknown")).status).toBe(404);
  });
  it("rejects illegal transitions", async () => {
    const { client } = await api();
    expect(
      (
        await client
          .post(`/jobs/${jobId}/advance`)
          .send({
            toStatus: "COMPLETED",
            actor: "worker",
            idempotencyKey: "request-1",
          })
      ).status,
    ).toBe(409);
  });
  it("is idempotent and records one event", async () => {
    const { client, model } = await api();
    const payload = {
      toStatus: "EN_ROUTE",
      actor: "worker",
      idempotencyKey: "request-2",
    };
    expect(
      (await client.post(`/jobs/${jobId}/advance`).send(payload)).status,
    ).toBe(200);
    expect(
      (await client.post(`/jobs/${jobId}/advance`).send(payload)).status,
    ).toBe(200);
    expect(model.job.events).toHaveLength(1);
  });
  it("rejects a key reused for another operation", async () => {
    const { client } = await api();
    await client
      .post(`/jobs/${jobId}/advance`)
      .send({
        toStatus: "EN_ROUTE",
        actor: "worker",
        idempotencyKey: "request-3",
      });
    expect(
      (
        await client
          .post(`/jobs/${jobId}/advance`)
          .send({
            toStatus: "ON_SITE",
            actor: "worker",
            idempotencyKey: "request-3",
          })
      ).status,
    ).toBe(409);
  });
  it("supports cancellation with a note", async () => {
    const { client } = await api();
    const result = await client
      .post(`/jobs/${jobId}/advance`)
      .send({
        toStatus: "CANCELED",
        actor: "dispatcher",
        note: "Customer request",
        idempotencyKey: "request-4",
      });
    expect(result.status).toBe(200);
    expect(result.body.status).toBe("CANCELED");
    expect(result.body.events[0].note).toBe("Customer request");
  });
  it("validates transition input", async () => {
    const { client } = await api();
    expect(
      (
        await client
          .post(`/jobs/${jobId}/advance`)
          .send({ toStatus: "EN_ROUTE", actor: "", idempotencyKey: "short" })
      ).status,
    ).toBe(400);
  });
});

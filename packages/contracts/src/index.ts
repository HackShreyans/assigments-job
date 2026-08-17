import { z } from "zod";

export const jobStatuses = ["ASSIGNED", "EN_ROUTE", "ON_SITE", "COMPLETED", "CANCELED"] as const;
export const jobStatusSchema = z.enum(jobStatuses);
export type JobStatus = z.infer<typeof jobStatusSchema>;

export const workerSchema = z.object({ id: z.string().uuid(), name: z.string(), email: z.string().email() });
export const eventSchema = z.object({
  id: z.string().uuid(), jobId: z.string().uuid(), fromStatus: jobStatusSchema.nullable(),
  toStatus: jobStatusSchema, actor: z.string(), note: z.string().nullable(), createdAt: z.string().datetime(),
});
export const jobSchema = z.object({
  id: z.string().uuid(), title: z.string(), description: z.string(), address: z.string(),
  status: jobStatusSchema, workerId: z.string().uuid(), workerName: z.string(),
  createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
});
export const jobDetailSchema = jobSchema.extend({ events: z.array(eventSchema) });

export const createJobSchema = z.object({
  title: z.string().trim().min(1).max(120), description: z.string().trim().max(2000).default(""),
  address: z.string().trim().min(1).max(300), workerId: z.string().uuid(), actor: z.string().trim().min(1).max(120),
}).strict();
export const advanceJobSchema = z.object({
  toStatus: jobStatusSchema, actor: z.string().trim().min(1).max(120), note: z.string().trim().max(1000).optional(),
  idempotencyKey: z.string().trim().min(8).max(200),
}).strict();
export const listJobsQuerySchema = z.object({
  workerId: z.string().uuid().optional(), status: jobStatusSchema.optional(),
  cursor: z.string().uuid().optional(), limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();
export const pageSchema = z.object({ items: z.array(jobSchema), nextCursor: z.string().uuid().nullable() });

export type Worker = z.infer<typeof workerSchema>;
export type Job = z.infer<typeof jobSchema>;
export type JobDetail = z.infer<typeof jobDetailSchema>;
export type CreateJobInput = z.infer<typeof createJobSchema>;
export type AdvanceJobInput = z.infer<typeof advanceJobSchema>;
export type ListJobsQuery = z.infer<typeof listJobsQuerySchema>;

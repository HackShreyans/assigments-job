import type {
  AdvanceJobInput,
  CreateJobInput,
  Job,
  JobDetail,
  ListJobsQuery,
  Worker,
} from "@field-ops/contracts";

export interface OperationsModel {
  listJobs(
    query: ListJobsQuery,
  ): Promise<{ items: Job[]; nextCursor: string | null }>;
  findJobById(id: string): Promise<JobDetail | null>;
  createJob(input: CreateJobInput): Promise<JobDetail>;
  advanceJob(id: string, input: AdvanceJobInput): Promise<JobDetail>;
  listWorkers(): Promise<Worker[]>;
}

import { Inject, Injectable } from "@nestjs/common";
import type {
  AdvanceJobInput,
  CreateJobInput,
  ListJobsQuery,
} from "@field-ops/contracts";
import { OPERATIONS_MODEL } from "../database/database.module.js";
import { NotFoundError } from "../errors/app.errors.js";
import type { OperationsModel } from "../models/operations.model.js";

@Injectable()
export class JobsService {
  constructor(
    @Inject(OPERATIONS_MODEL) private readonly model: OperationsModel,
  ) {}

  list(query: ListJobsQuery) {
    return this.model.listJobs(query);
  }

  async getById(id: string) {
    const job = await this.model.findJobById(id);
    if (!job) throw new NotFoundError("Job not found");
    return job;
  }

  create(input: CreateJobInput) {
    return this.model.createJob(input);
  }

  advance(id: string, input: AdvanceJobInput) {
    return this.model.advanceJob(id, input);
  }
}

import { Inject, Injectable } from "@nestjs/common";
import { OPERATIONS_MODEL } from "../database/database.module.js";
import type { OperationsModel } from "../models/operations.model.js";

@Injectable()
export class WorkersService {
  constructor(
    @Inject(OPERATIONS_MODEL) private readonly model: OperationsModel,
  ) {}

  list() {
    return this.model.listWorkers();
  }
}

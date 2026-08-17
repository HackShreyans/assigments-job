import { DynamicModule, Global, Module } from "@nestjs/common";
import { pool } from "../db/pool.js";
import { PostgresOperationsModel } from "../db/postgres-repository.js";
import type { OperationsModel } from "../models/operations.model.js";

export const OPERATIONS_MODEL = Symbol("OPERATIONS_MODEL");

@Global()
@Module({})
export class DatabaseModule {
  static register(model?: OperationsModel): DynamicModule {
    return {
      module: DatabaseModule,
      providers: [
        {
          provide: OPERATIONS_MODEL,
          useFactory: () => model ?? new PostgresOperationsModel(pool),
        },
      ],
      exports: [OPERATIONS_MODEL],
    };
  }
}

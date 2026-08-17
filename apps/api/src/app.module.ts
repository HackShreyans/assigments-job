import { DynamicModule, Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module.js";
import { HealthController } from "./health/health.controller.js";
import { JobsModule } from "./jobs/jobs.module.js";
import type { OperationsModel } from "./models/operations.model.js";
import { WorkersModule } from "./workers/workers.module.js";

@Module({})
export class AppModule {
  static register(model?: OperationsModel): DynamicModule {
    return {
      module: AppModule,
      imports: [DatabaseModule.register(model), JobsModule, WorkersModule],
      controllers: [HealthController],
    };
  }
}

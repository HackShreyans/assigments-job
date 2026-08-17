import { NestFactory } from "@nestjs/core";
import { HttpExceptionFilter } from "./common/http-exception.filter.js";
import { AppModule } from "./app.module.js";
import type { OperationsModel } from "./models/operations.model.js";

export async function createApp(model?: OperationsModel) {
  const app = await NestFactory.create(AppModule.register(model), {
    logger: false,
  });
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:3000" });
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.init();
  return app;
}

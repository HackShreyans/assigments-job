import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import {
  advanceJobSchema,
  createJobSchema,
  listJobsQuerySchema,
} from "@field-ops/contracts";
import { z } from "zod";
import { JobsService } from "./jobs.service.js";

const jobParamsSchema = z.object({ id: z.string().uuid() });

@Controller("jobs")
export class JobsController {
  constructor(@Inject(JobsService) private readonly jobs: JobsService) {}

  @Get()
  list(@Query() query: unknown) {
    return this.jobs.list(listJobsQuerySchema.parse(query));
  }

  @Get(":id")
  getById(@Param() params: unknown) {
    return this.jobs.getById(jobParamsSchema.parse(params).id);
  }

  @Post()
  create(@Body() body: unknown) {
    return this.jobs.create(createJobSchema.parse(body));
  }

  @Post(":id/advance")
  @HttpCode(200)
  advance(@Param() params: unknown, @Body() body: unknown) {
    return this.jobs.advance(
      jobParamsSchema.parse(params).id,
      advanceJobSchema.parse(body),
    );
  }
}

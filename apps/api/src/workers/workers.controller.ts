import { Controller, Get, Inject } from "@nestjs/common";
import { WorkersService } from "./workers.service.js";

@Controller("workers")
export class WorkersController {
  constructor(
    @Inject(WorkersService) private readonly workers: WorkersService,
  ) {}

  @Get()
  list() {
    return this.workers.list();
  }
}

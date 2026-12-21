import { Module } from '@nestjs/common';
import { LoomPlanController } from './loom-plan.controller';
import { LoomPlanService } from './loom-plan.service';

@Module({
  controllers: [LoomPlanController],
  providers: [LoomPlanService],
  exports: [LoomPlanService],
})
export class LoomPlanModule {}

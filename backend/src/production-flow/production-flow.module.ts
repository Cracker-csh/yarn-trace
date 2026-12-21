import { Module } from '@nestjs/common';
import { ProductionFlowController } from './production-flow.controller';
import { ProductionFlowService } from './production-flow.service';

@Module({
  controllers: [ProductionFlowController],
  providers: [ProductionFlowService],
  exports: [ProductionFlowService],
})
export class ProductionFlowModule {}

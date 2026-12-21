import { Module } from '@nestjs/common';
import { StagesController } from './stages.controller';
import { StagesService } from './stages.service';
import { ProductionFlowModule } from '../production-flow/production-flow.module';

@Module({
  imports: [ProductionFlowModule],
  controllers: [StagesController],
  providers: [StagesService],
  exports: [StagesService],
})
export class StagesModule {}

import { Module } from '@nestjs/common';
import { PlantRollupController } from './plant-rollup.controller';
import { PlantRollupService } from './plant-rollup.service';
import { ProductionFlowModule } from '../production-flow/production-flow.module';

@Module({
  imports: [ProductionFlowModule],
  controllers: [PlantRollupController],
  providers: [PlantRollupService],
  exports: [PlantRollupService],
})
export class PlantRollupModule {}

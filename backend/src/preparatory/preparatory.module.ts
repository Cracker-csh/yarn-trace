import { Module } from '@nestjs/common';
import { PreparatoryController } from './preparatory.controller';
import { PreparatoryService } from './preparatory.service';

@Module({
  controllers: [PreparatoryController],
  providers: [PreparatoryService],
  exports: [PreparatoryService],
})
export class PreparatoryModule {}

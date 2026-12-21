import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { PlantStageType } from '@prisma/client';
import { StagesService } from './stages.service';
import { CreateStageRowDto } from './dto/stage-row.dto';

@ApiTags('Plant — WIP Stage Modules (Folding, Dyeing, Shearing, CSP)')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('stages')
export class StagesController {
  constructor(private readonly stagesService: StagesService) {}

  @Get()
  @RequirePermission('plant.view', 'production.view', 'manage_production', 'view_inventory')
  @ApiOperation({ summary: 'Get WIP stage ledger entries and summary KPIs for a plant stage' })
  @ApiQuery({ name: 'stage', enum: PlantStageType, required: true })
  @ApiQuery({ name: 'route', required: false })
  @ApiQuery({ name: 'subStep', required: false })
  @ApiQuery({ name: 'search', required: false })
  async findByStage(
    @Query('stage') stage: PlantStageType,
    @Query('route') route?: string,
    @Query('subStep') subStep?: string,
    @Query('search') search?: string,
  ) {
    const data = await this.stagesService.findByStage({
      stage,
      route,
      subStep,
      search,
    });
    return {
      success: true,
      message: `${stage} stage ledger retrieved successfully`,
      data,
    };
  }

  @Post()
  @RequirePermission('plant.manage', 'manage_production', 'production.consume', 'record_consumption')
  @ApiOperation({ summary: 'Record stage WIP movement (enforces WIP formula, N/A routing, and prior stage limits)' })
  async create(
    @Body() dto: CreateStageRowDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.stagesService.create(dto, req.user?.id);
    return {
      success: true,
      message: `${dto.stage} entry logged for SO ${data.soNumber} (WIP: ${data.wipPcs} pcs)`,
      data,
    };
  }
}

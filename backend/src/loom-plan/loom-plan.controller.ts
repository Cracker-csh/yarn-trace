import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { LoomPlanService } from './loom-plan.service';
import {
  CreateLoomAllocationDto,
  UpdateWeavingActualsDto,
} from './dto/loom-plan.dto';

@ApiTags('Plant — Loom Plan & Weaving')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('loom-plan')
export class LoomPlanController {
  constructor(private readonly loomPlanService: LoomPlanService) {}

  @Get()
  @RequirePermission('plant.view', 'production.view', 'manage_production', 'view_inventory')
  @ApiOperation({ summary: 'Get weekly loom x day allocations, readiness checks, and weaving efficiency' })
  @ApiQuery({ name: 'weekStart', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'loomNumber', required: false })
  async findAll(
    @Query('weekStart') weekStart?: string,
    @Query('search') search?: string,
    @Query('loomNumber') loomNumber?: string,
  ) {
    const data = await this.loomPlanService.findAll({
      weekStart,
      search,
      loomNumber,
    });
    return {
      success: true,
      message: 'Loom allocations retrieved successfully',
      data,
    };
  }

  @Post()
  @RequirePermission('plant.manage', 'manage_production', 'production.allocate')
  @ApiOperation({ summary: 'Allocate a Sales Order & READY beam to a weekly loom schedule' })
  async create(
    @Body() dto: CreateLoomAllocationDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.loomPlanService.create(dto, req.user?.id);
    return {
      success: true,
      message: `Loom ${data.loomNumber} allocated to SO ${data.soNumber}`,
      data,
    };
  }

  @Patch(':id/actuals')
  @RequirePermission('plant.manage', 'manage_production', 'production.consume', 'record_consumption')
  @ApiOperation({ summary: 'Record daily weaving output (pieces) and compute Efficiency % = Actual / Plan@60% * 100' })
  async updateActuals(
    @Param('id') id: string,
    @Body() dto: UpdateWeavingActualsDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.loomPlanService.updateActuals(id, dto, req.user?.id);
    return {
      success: true,
      message: `Weaving output updated for Loom ${data.loomNumber} (${data.efficiencyPct}% eff.)`,
      data,
    };
  }
}

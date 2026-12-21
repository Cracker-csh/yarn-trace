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
import { PreparatoryService } from './preparatory.service';
import {
  AllocateBeamToLoomDto,
  CreateBeamDto,
  UpdateBeamStatusDto,
} from './dto/beam.dto';

@ApiTags('Plant — Preparatory & Beams')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('preparatory')
export class PreparatoryController {
  constructor(private readonly preparatoryService: PreparatoryService) {}

  @Get()
  @RequirePermission('plant.view', 'production.view', 'manage_production', 'view_inventory')
  @ApiOperation({ summary: 'List warping/sizing beams and yarn consumption summary' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'beamType', required: false })
  @ApiQuery({ name: 'salesOrderId', required: false })
  async findAll(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('beamType') beamType?: string,
    @Query('salesOrderId') salesOrderId?: string,
  ) {
    const data = await this.preparatoryService.findAll({
      search,
      status,
      beamType,
      salesOrderId,
    });
    return {
      success: true,
      message: 'Beams retrieved successfully',
      data,
    };
  }

  @Post()
  @RequirePermission('plant.manage', 'manage_production', 'production.create')
  @ApiOperation({ summary: 'Log a new warping/sizing beam and compute Yarn Used = Length * Ends / (Count * 1693)' })
  async create(
    @Body() dto: CreateBeamDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.preparatoryService.create(dto, req.user?.id);
    return {
      success: true,
      message: `Beam "${data.beamNumber}" logged successfully`,
      data,
    };
  }

  @Patch(':id/status')
  @RequirePermission('plant.manage', 'manage_production', 'production.edit')
  @ApiOperation({ summary: 'Update beam status (e.g., move from SIZING_QUEUE to READY)' })
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateBeamStatusDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.preparatoryService.updateStatus(id, dto, req.user?.id);
    return {
      success: true,
      message: `Beam "${data.beamNumber}" updated to ${data.status}`,
      data,
    };
  }

  @Post(':id/allocate-loom')
  @RequirePermission('plant.manage', 'manage_production', 'production.allocate')
  @ApiOperation({ summary: 'Allocate a READY beam to a loom (blocks beams not READY)' })
  async allocateToLoom(
    @Param('id') id: string,
    @Body() dto: AllocateBeamToLoomDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.preparatoryService.allocateToLoom(
      id,
      dto.loomNumber,
      req.user?.id,
    );
    return {
      success: true,
      message: `Beam "${data.beamNumber}" allotted to loom ${dto.loomNumber}`,
      data,
    };
  }
}

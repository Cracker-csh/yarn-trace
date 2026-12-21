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
import { DispatchService } from './dispatch.service';
import {
  CreateDispatchDto,
  CreateTrimItemDto,
  UpdateTrimItemDto,
} from './dto/dispatch.dto';

@ApiTags('Plant — Dispatch & Commercial Trims / Blockers')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('dispatch')
export class DispatchController {
  constructor(private readonly dispatchService: DispatchService) {}

  @Get()
  @RequirePermission('plant.view', 'orders.view', 'view_inventory')
  @ApiOperation({ summary: 'Get Dispatch Plan with CSP packed pcs, trims, clarity, and blockers' })
  @ApiQuery({ name: 'search', required: false })
  async getDispatchPlan(@Query('search') search?: string) {
    const data = await this.dispatchService.getDispatchPlan({ search });
    return {
      success: true,
      message: 'Dispatch plan retrieved successfully',
      data,
    };
  }

  @Post()
  @RequirePermission('plant.manage', 'orders.edit', 'manage_production')
  @ApiOperation({ summary: 'Record dispatch of eligible CSP-packed pieces (enforces trim & clarity readiness gates)' })
  async createDispatch(
    @Body() dto: CreateDispatchDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.dispatchService.createDispatch(dto, req.user?.id);
    return {
      success: true,
      message: `Dispatched ${data.dispatchedPcs} pcs for SO ${data.soNumber} (${data.dispatchNumber})`,
      data,
    };
  }

  @Get('trims')
  @RequirePermission('orders.view', 'plant.view', 'manage_purchase_orders', 'view_inventory')
  @ApiOperation({ summary: 'List order trims and blocker status' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'search', required: false })
  async listTrims(
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    const data = await this.dispatchService.listTrims({ status, search });
    return {
      success: true,
      message: 'Trim items retrieved successfully',
      data,
    };
  }

  @Post('trims')
  @RequirePermission('orders.edit', 'plant.manage', 'manage_purchase_orders')
  @ApiOperation({ summary: 'Add a required trim item to a Sales Order' })
  async createTrim(
    @Body() dto: CreateTrimItemDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.dispatchService.createTrim(dto, req.user?.id);
    return {
      success: true,
      message: `Trim "${data.trimItem}" added to SO ${data.soNumber}`,
      data,
    };
  }

  @Patch('trims/:id')
  @RequirePermission('orders.edit', 'plant.manage', 'manage_purchase_orders')
  @ApiOperation({ summary: 'Update trim status (PENDING -> ORDERED -> IN_HOUSE)' })
  async updateTrim(
    @Param('id') id: string,
    @Body() dto: UpdateTrimItemDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.dispatchService.updateTrim(id, dto, req.user?.id);
    return {
      success: true,
      message: `Trim "${data.trimItem}" updated to ${data.status}`,
      data,
    };
  }
}

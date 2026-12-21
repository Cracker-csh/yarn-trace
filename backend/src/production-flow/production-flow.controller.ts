import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { ProductionFlowService } from './production-flow.service';

@ApiTags('Plant — Production Flow (8-Stage Spine)')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('production-flow')
export class ProductionFlowController {
  constructor(private readonly productionFlowService: ProductionFlowService) {}

  @Get()
  @RequirePermission(
    'plant.view',
    'orders.view',
    'production.view',
    'manage_production',
    'view_inventory',
  )
  @ApiOperation({
    summary:
      'Get centralized 8-stage pieces Production Flow across all active Sales Orders',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'customerId', required: false })
  @ApiQuery({ name: 'stage', required: false })
  @ApiQuery({ name: 'warningsOnly', required: false, type: Boolean })
  async findAll(
    @Query('search') search?: string,
    @Query('customerId') customerId?: string,
    @Query('stage') stage?: string,
    @Query('warningsOnly') warningsOnly?: string,
  ) {
    const data = await this.productionFlowService.getProductionFlow({
      search,
      customerId,
      stage,
      warningsOnly: warningsOnly === 'true',
    });
    return {
      success: true,
      message: 'Production flow retrieved successfully',
      data,
    };
  }

  @Get(':id')
  @RequirePermission(
    'plant.view',
    'orders.view',
    'production.view',
    'manage_production',
    'view_inventory',
  )
  @ApiOperation({
    summary: 'Get 8-stage Production Flow breakdown for a single Sales Order',
  })
  async findOne(@Param('id') id: string) {
    const data = await this.productionFlowService.getOrderFlow(id);
    return {
      success: true,
      message: 'Order production flow retrieved successfully',
      data,
    };
  }
}

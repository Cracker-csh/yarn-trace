import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { PlantRollupService } from './plant-rollup.service';

@ApiTags('Management Roll-Up — Delay Dashboard, Procurement & DPR')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('plant-rollup')
export class PlantRollupController {
  constructor(private readonly plantRollupService: PlantRollupService) {}

  @Get('delays')
  @RequirePermission('dashboard.view', 'view_dashboard', 'orders.view', 'plant.view', 'view_reports')
  @ApiOperation({ summary: 'Get management delay dashboard metrics, stuck stages, causes, and value at risk' })
  async getDelays() {
    const data = await this.plantRollupService.getManagementDelays();
    return {
      success: true,
      message: 'Management delay analytics retrieved successfully',
      data,
    };
  }

  @Get('net-to-procure')
  @RequirePermission('manage_purchase_orders', 'orders.view', 'view_inventory', 'purchase_orders.view')
  @ApiOperation({ summary: 'Get count-wise Net to Procure = Outstanding Required - Available Stock (All Locations)' })
  @ApiQuery({ name: 'search', required: false })
  async getNetToProcure(@Query('search') search?: string) {
    const data = await this.plantRollupService.getNetToProcure({ search });
    return {
      success: true,
      message: 'Procurement net-to-procure computed successfully',
      data,
    };
  }

  @Get('dpr')
  @RequirePermission('view_reports', 'plant.view', 'orders.view', 'manage_production')
  @ApiOperation({ summary: 'Get Buyer-PO-wise Daily Production Report (DPR) from real stage records' })
  @ApiQuery({ name: 'date', required: false })
  @ApiQuery({ name: 'customerId', required: false })
  @ApiQuery({ name: 'buyerPo', required: false })
  @ApiQuery({ name: 'search', required: false })
  async getDpr(
    @Query('date') date?: string,
    @Query('customerId') customerId?: string,
    @Query('buyerPo') buyerPo?: string,
    @Query('search') search?: string,
  ) {
    const data = await this.plantRollupService.getDprReport({
      date,
      customerId,
      buyerPo,
      search,
    });
    return {
      success: true,
      message: 'Buyer-PO DPR generated successfully',
      data,
    };
  }

  @Get('dpr/export')
  @RequirePermission('view_reports', 'plant.view', 'orders.view', 'manage_production')
  @ApiOperation({ summary: 'Export Buyer-PO-wise DPR as XLSX workbook' })
  async exportDpr(
    @Res() res: Response,
    @Query('date') date?: string,
    @Query('customerId') customerId?: string,
    @Query('buyerPo') buyerPo?: string,
    @Query('search') search?: string,
  ) {
    const result = await this.plantRollupService.exportDprExcel({
      date,
      customerId,
      buyerPo,
      search,
    });
    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.buffer);
  }
}

import { Controller, Get, Post, Put, Delete, Body, UseGuards, Query, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard, PermissionsGuard } from '../common/guards/jwt.guard';
import { SalesOrdersService } from './sales-orders.service';
import { CreateSalesOrderDto } from './create-sales-order.dto';
import { UpdateSalesOrderDto } from './update-sales-order.dto';
import { DeleteSalesOrderDto } from './delete-sales-order.dto';
import { IssueStockForOrderDto } from './issue-stock-for-order.dto';
import { GetInventoryByProductVariantDto } from './get-inventory-by-product-variant.dto';
import { SalesOrderFilterDto } from './sales-order-filter.dto';

@ApiTags('sales-orders')
@Controller('api/sales-orders')
export class SalesOrdersController {
  constructor(private readonly salesOrdersService: SalesOrdersService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('/create')
  @ApiOperation({ summary: 'Create a new sales order' })
  @ApiResponse({ status: 201, description: 'Sales order created successfully' })
  async create(@Body() dto: CreateSalesOrderDto) {
    const result = await this.salesOrdersService.createSalesOrder(dto);
    return result;
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Put('/:id')
  @ApiOperation({ summary: 'Update an existing sales order' })
  @ApiResponse({ status: 200, description: 'Sales order updated successfully' })
  async update(
    @UseGuards(PermissionsGuard) userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateSalesOrderDto,
  ) {
    const result = await this.salesOrdersService.updateSalesOrder(id, dto, userId);
    return result;
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Delete('/:id')
  @ApiOperation({ summary: 'Delete a sales order' })
  @ApiResponse({ status: 204, description: 'Sales order deleted successfully' })
  async delete(
    @UseGuards(PermissionsGuard) userId: string,
    @Param('id') id: string,
  ) {
    await this.salesOrdersService.deleteSalesOrder(id, userId);
    return { success: true };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get('/:id')
  @ApiOperation({ summary: 'Get a single sales order with related data' })
  @ApiResponse({ status: 200, description: 'Sales order details retrieved successfully' })
  async get(@Param('id') id: string) {
    const result = await this.salesOrdersService.getSalesOrder(id);
    return result;
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get()
  @ApiOperation({ summary: 'Get sales orders with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of sales orders returned successfully' })
  async getAll(@Query() filter: SalesOrderFilterDto) {
    const result = await this.salesOrdersService.getSalesOrders(filter);
    return result;
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('/issue-stock/:orderId')
  @ApiOperation({ summary: 'Issue stock for a sales order (manual inventory update)' })
  @ApiResponse({ status: 200, description: 'Stock issued and order filled successfully' })
  async issueStock(
    @UseGuards(PermissionsGuard) userId: string,
    @Param('orderId') orderId: string,
    @Body() dto: IssueStockForOrderDto,
  ) {
    const result = await this.salesOrdersService.issueStockForOrder(orderId, dto, userId);
    return result;
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get('/inventory/:productId')
  @ApiOperation({ summary: 'Get inventory status by product variant' })
  @ApiResponse({ status: 200, description: 'Inventory details retrieved successfully' })
  async getInventory(
    @UseGuards(PermissionsGuard) userId: string,
    @Param('productId') productId: string,
  ) {
    const result = await this.salesOrdersService.getInventoryByProductVariant(productId);
    return result;
  }
}

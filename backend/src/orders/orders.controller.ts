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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  AddOrderYarnRequirementsDto,
  CancelOrderDto,
  UpdateOrderDto,
} from './dto/update-order.dto';
import { OrderFilterDto } from './dto/order-filter.dto';

@ApiTags('Commercial — Order Master')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('routing-presets')
  @RequirePermission('orders.view', 'manage_purchase_orders', 'view_inventory')
  @ApiOperation({ summary: 'Get order-type routing presets (Weave / Dyeing / Finish / Job-Work)' })
  getRoutingPresets() {
    return {
      success: true,
      message: 'Routing presets retrieved successfully',
      data: this.ordersService.getRoutingPresets(),
    };
  }

  @Get()
  @RequirePermission('orders.view', 'manage_purchase_orders', 'view_inventory')
  @ApiOperation({ summary: 'List all Sales Orders with routing chips and rolled-up stage status' })
  async findAll(@Query() filter: OrderFilterDto) {
    const data = await this.ordersService.findAll(filter);
    return {
      success: true,
      message: 'Sales orders retrieved successfully',
      data: data.orders,
      summary: data.summary,
    };
  }

  @Get(':id')
  @RequirePermission('orders.view', 'manage_purchase_orders', 'view_inventory')
  @ApiOperation({ summary: 'Get single Order Master details, yarn requirements, spine & audit history' })
  async findOne(@Param('id') id: string) {
    const data = await this.ordersService.findOne(id);
    return {
      success: true,
      message: 'Sales order retrieved successfully',
      data,
    };
  }

  @Post()
  @RequirePermission('orders.create', 'manage_purchase_orders')
  @ApiOperation({ summary: 'Create a new Sales Order (Order Master) with routing & yarn lines' })
  async create(
    @Body() dto: CreateOrderDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.ordersService.create(dto, req.user?.id);
    return {
      success: true,
      message: `Sales Order "${data.soNumber}" created successfully`,
      data,
    };
  }

  @Patch(':id')
  @RequirePermission('orders.edit', 'manage_purchase_orders')
  @ApiOperation({ summary: 'Update Order Master details, routing, clarity, or size lines' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateOrderDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.ordersService.update(id, dto, req.user?.id);
    return {
      success: true,
      message: `Sales Order "${data.soNumber}" updated successfully`,
      data,
    };
  }

  @Post(':id/yarn-requirements')
  @RequirePermission('orders.edit', 'manage_purchase_orders', 'purchase_orders.manage_requirements')
  @ApiOperation({ summary: 'Link or add Yarn Requirement lines (Count + Purpose + KG) to a Sales Order' })
  async addYarnRequirements(
    @Param('id') id: string,
    @Body() dto: AddOrderYarnRequirementsDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.ordersService.addYarnRequirements(
      id,
      dto.requirements,
      req.user?.id,
    );
    return {
      success: true,
      message: 'Yarn requirements linked to Sales Order successfully',
      data,
    };
  }

  @Post(':id/cancel')
  @RequirePermission('orders.cancel', 'manage_purchase_orders')
  @ApiOperation({ summary: 'Cancel a Sales Order' })
  async cancel(
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
    @Req() req: { user?: { id?: string } },
  ) {
    const data = await this.ordersService.cancel(id, dto.reason, req.user?.id);
    return {
      success: true,
      message: `Sales Order "${data.soNumber}" cancelled`,
      data,
    };
  }
}

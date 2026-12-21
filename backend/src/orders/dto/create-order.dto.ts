import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  OrderDyeingType,
  OrderFinishType,
  OrderWeaveType,
} from '@prisma/client';
import { ALLOWED_PURPOSES } from '../../purchase-orders/dto/create-purchase-order.dto';

export interface OrderTypePreset {
  code: string;
  label: string;
  weave: OrderWeaveType;
  dyeing: OrderDyeingType;
  finish: OrderFinishType;
  jobWork: boolean;
}

export const ORDER_TYPE_PRESETS: OrderTypePreset[] = [
  {
    code: 'DOBBY_FABRIC_PLAIN',
    label: 'Dobby · Fabric Dyed · Non-Velour',
    weave: OrderWeaveType.DOBBY,
    dyeing: OrderDyeingType.FABRIC,
    finish: OrderFinishType.NON_VELOUR,
    jobWork: false,
  },
  {
    code: 'DOBBY_FABRIC_VELOUR',
    label: 'Dobby · Fabric Dyed · Velour (+Shear)',
    weave: OrderWeaveType.DOBBY,
    dyeing: OrderDyeingType.FABRIC,
    finish: OrderFinishType.VELOUR,
    jobWork: false,
  },
  {
    code: 'JACQ_YARN_PLAIN',
    label: 'Jacquard · Yarn Dyed · Non-Velour',
    weave: OrderWeaveType.JACQUARD,
    dyeing: OrderDyeingType.YARN,
    finish: OrderFinishType.NON_VELOUR,
    jobWork: false,
  },
  {
    code: 'JACQ_YARN_VELOUR',
    label: 'Jacquard · Yarn Dyed · Velour (+Shear)',
    weave: OrderWeaveType.JACQUARD,
    dyeing: OrderDyeingType.YARN,
    finish: OrderFinishType.VELOUR,
    jobWork: false,
  },
  {
    code: 'JOB_WORK_DOBBY',
    label: 'Job Work · Dobby · Fabric Dyed',
    weave: OrderWeaveType.DOBBY,
    dyeing: OrderDyeingType.FABRIC,
    finish: OrderFinishType.NON_VELOUR,
    jobWork: true,
  },
];

export class OrderSizeLineDto {
  @ApiProperty({ example: '30x60' })
  @IsNotEmpty()
  @IsString()
  size: string;

  @ApiPropertyOptional({ example: 550 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  gsm?: number;

  @ApiPropertyOptional({ example: 450 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  weightPerPcG?: number;

  @ApiProperty({ example: 1000 })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pcs: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class OrderYarnRequirementDto {
  @ApiPropertyOptional({ description: 'Existing PORequirement ID if linking an existing PO line' })
  @IsOptional()
  @IsUUID('4')
  id?: string;

  @ApiPropertyOptional({ description: 'Optional PurchaseOrder UUID to attach line to' })
  @IsOptional()
  @IsUUID('4')
  purchaseOrderId?: string;

  @ApiPropertyOptional({ description: 'Optional Purchase Order Number reference' })
  @IsOptional()
  @IsString()
  poNumber?: string;

  @ApiProperty({ example: '1/10 KW' })
  @IsNotEmpty()
  @IsString()
  yarnCount: string;

  @ApiProperty({ enum: ALLOWED_PURPOSES, example: 'PILE' })
  @IsNotEmpty()
  @IsString()
  @IsIn(ALLOWED_PURPOSES)
  purpose: string;

  @ApiPropertyOptional({ example: 'Cotton' })
  @IsOptional()
  @IsString()
  quality?: string;

  @ApiPropertyOptional({ example: '30x60' })
  @IsOptional()
  @IsString()
  size?: string;

  @ApiPropertyOptional({ example: 'Bath Towel' })
  @IsOptional()
  @IsString()
  useFor?: string;

  @ApiPropertyOptional({ example: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  pcs?: number;

  @ApiProperty({ example: 450 })
  @IsNotEmpty()
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  requiredKg: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateOrderDto {
  @ApiProperty({ example: '5992' })
  @IsNotEmpty({ message: 'SO Number is required' })
  @IsString()
  soNumber: string;

  @ApiPropertyOptional({ example: 'PO-MAF-5992' })
  @IsOptional()
  @IsString()
  buyerPo?: string;

  @ApiProperty({ description: 'Customer Party Master UUID' })
  @IsNotEmpty({ message: 'Customer is required' })
  @IsUUID('4', { message: 'Invalid Customer ID format' })
  customerId: string;

  @ApiPropertyOptional({ description: 'Optional Product Master UUID' })
  @IsOptional()
  @IsUUID('4')
  productId?: string;

  @ApiProperty({ example: 'Royal Border Bath Towel 550 GSM' })
  @IsNotEmpty({ message: 'Design description is required' })
  @IsString()
  design: string;

  @ApiPropertyOptional({ example: 'DOBBY_FABRIC_VELOUR' })
  @IsOptional()
  @IsString()
  orderType?: string;

  @ApiPropertyOptional({ enum: OrderWeaveType, default: OrderWeaveType.DOBBY })
  @IsOptional()
  @IsEnum(OrderWeaveType)
  weave?: OrderWeaveType;

  @ApiPropertyOptional({ enum: OrderDyeingType, default: OrderDyeingType.FABRIC })
  @IsOptional()
  @IsEnum(OrderDyeingType)
  dyeing?: OrderDyeingType;

  @ApiPropertyOptional({ enum: OrderFinishType, default: OrderFinishType.NON_VELOUR })
  @IsOptional()
  @IsEnum(OrderFinishType)
  finish?: OrderFinishType;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  jobWork?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  jobWorkNotes?: string;

  @ApiProperty({ example: 5000 })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Order Pcs must be at least 1' })
  orderPcs: number;

  @ApiProperty({ example: '2026-12-31' })
  @IsNotEmpty()
  @IsDateString()
  dispatchDate: string;

  @ApiPropertyOptional({ example: 850000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  orderValue?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  buyerClarityOk?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clarityNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  delayCause?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional({ type: [OrderSizeLineDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderSizeLineDto)
  sizeLines?: OrderSizeLineDto[];

  @ApiPropertyOptional({ type: [OrderYarnRequirementDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderYarnRequirementDto)
  yarnRequirements?: OrderYarnRequirementDto[];
}

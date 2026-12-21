import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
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
import {
  OrderSizeLineDto,
  OrderYarnRequirementDto,
} from './create-order.dto';

export class UpdateOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  buyerPo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  customerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  design?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  orderType?: string;

  @ApiPropertyOptional({ enum: OrderWeaveType })
  @IsOptional()
  @IsEnum(OrderWeaveType)
  weave?: OrderWeaveType;

  @ApiPropertyOptional({ enum: OrderDyeingType })
  @IsOptional()
  @IsEnum(OrderDyeingType)
  dyeing?: OrderDyeingType;

  @ApiPropertyOptional({ enum: OrderFinishType })
  @IsOptional()
  @IsEnum(OrderFinishType)
  finish?: OrderFinishType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  jobWork?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  jobWorkNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  orderPcs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dispatchDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  orderValue?: number;

  @ApiPropertyOptional()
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
}

export class AddOrderYarnRequirementsDto {
  @ApiProperty({ type: [OrderYarnRequirementDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderYarnRequirementDto)
  requirements: OrderYarnRequirementDto[];
}

export class CancelOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

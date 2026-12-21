import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { TrimStatus } from '@prisma/client';

export class CreateDispatchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ example: '5985' })
  @IsOptional()
  @IsString()
  soNumber?: string;

  @ApiProperty({ example: 300 })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  dispatchedPcs: number;

  @ApiPropertyOptional({ example: '2026-12-24' })
  @IsOptional()
  @IsDateString()
  dispatchDate?: string;

  @ApiPropertyOptional({ example: 'MH-12-TR-4401' })
  @IsOptional()
  @IsString()
  vehicleNumber?: string;

  @ApiPropertyOptional({ example: 'MAN-5985-01' })
  @IsOptional()
  @IsString()
  manifestNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class CreateTrimItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ example: '6002' })
  @IsOptional()
  @IsString()
  soNumber?: string;

  @ApiProperty({ example: 'Woven Brand Label & Care Tag' })
  @IsNotEmpty()
  @IsString()
  trimItem: string;

  @ApiPropertyOptional({ enum: TrimStatus, default: TrimStatus.PENDING })
  @IsOptional()
  @IsEnum(TrimStatus)
  status?: TrimStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  orderedDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  inHouseDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class UpdateTrimItemDto {
  @ApiProperty({ enum: TrimStatus })
  @IsNotEmpty()
  @IsEnum(TrimStatus)
  status: TrimStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  inHouseDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  orderedDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

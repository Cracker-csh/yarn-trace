import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateLoomAllocationDto {
  @ApiProperty({ example: 'L-7' })
  @IsNotEmpty()
  @IsString()
  loomNumber: string;

  @ApiProperty({ example: '2026-12-21', description: 'Monday / week start ISO date' })
  @IsNotEmpty()
  @IsDateString()
  weekStart: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ example: '5992' })
  @IsOptional()
  @IsString()
  soNumber?: string;

  @ApiPropertyOptional({ description: 'Optional specific READY beam UUID' })
  @IsOptional()
  @IsUUID('4')
  beamId?: string;

  @ApiPropertyOptional({ description: 'Optional override; defaults to Order Master design' })
  @IsOptional()
  @IsString()
  designGsm?: string;

  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) monPlanPcs?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) tuePlanPcs?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) wedPlanPcs?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) thuPlanPcs?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) friPlanPcs?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) satPlanPcs?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) sunPlanPcs?: number;

  @ApiPropertyOptional({ description: 'Weekly plan basis at 60% efficiency; auto-computed if omitted' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  planAt60Pct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class UpdateWeavingActualsDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) monActualPcs?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) tueActualPcs?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) wedActualPcs?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) thuActualPcs?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) friActualPcs?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) satActualPcs?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sunActualPcs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  planAt60Pct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

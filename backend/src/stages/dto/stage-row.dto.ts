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
import { CspSubStep, DyeingRouteType, PlantStageType } from '@prisma/client';

export class CreateStageRowDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ example: '5992' })
  @IsOptional()
  @IsString()
  soNumber?: string;

  @ApiProperty({ enum: PlantStageType })
  @IsNotEmpty()
  @IsEnum(PlantStageType)
  stage: PlantStageType;

  @ApiPropertyOptional({ example: '2026-12-22' })
  @IsOptional()
  @IsDateString()
  date?: string;

  @ApiPropertyOptional({ enum: DyeingRouteType, description: 'Required for DYEING stage (FABRIC or YARN)' })
  @IsOptional()
  @IsEnum(DyeingRouteType)
  route?: DyeingRouteType;

  @ApiPropertyOptional({ enum: CspSubStep, description: 'Sub-step for CSP stage (CUT, STITCH, PACK)' })
  @IsOptional()
  @IsEnum(CspSubStep)
  subStep?: CspSubStep;

  @ApiPropertyOptional({ example: 'D-221 / Navy Blue' })
  @IsOptional()
  @IsString()
  lotShade?: string;

  @ApiProperty({ example: 500 })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  inPcs: number;

  @ApiProperty({ example: 450 })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  outPcs: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  rejectsPcs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

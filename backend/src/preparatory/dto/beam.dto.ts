import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BeamStatus, BeamType } from '@prisma/client';

export class CreateBeamDto {
  @ApiPropertyOptional({ description: 'Sales Order UUID' })
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ description: 'Sales Order Number', example: '5992' })
  @IsOptional()
  @IsString()
  soNumber?: string;

  @ApiProperty({ example: 'B-14' })
  @IsNotEmpty()
  @IsString()
  beamNumber: string;

  @ApiProperty({ enum: BeamType, example: BeamType.PILE })
  @IsNotEmpty()
  @IsEnum(BeamType)
  beamType: BeamType;

  @ApiPropertyOptional({ example: '1/2' })
  @IsOptional()
  @IsString()
  split?: string;

  @ApiProperty({ example: 4200 })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  totalEnds: number;

  @ApiPropertyOptional({ example: 1.6, description: 'Meters/tape per piece for piece equivalent' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  tapePerPc?: number;

  @ApiProperty({ example: '1/10 KW' })
  @IsNotEmpty()
  @IsString()
  yarnCount: string;

  @ApiPropertyOptional({ example: 10, description: 'Numeric yarn count (Ne); auto-converted from folded counts like 2/20 -> 10 if omitted' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  yarnCountNum?: number;

  @ApiProperty({ example: 320, description: 'Length made in meters' })
  @IsNotEmpty()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  lengthMade: number;

  @ApiPropertyOptional({ description: 'Optional piece equivalent override if tape/pc not set' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  piecesEquivalent?: number;

  @ApiPropertyOptional({ default: false, description: 'If true, beam feeds Sizing Queue before Ready' })
  @IsOptional()
  @IsBoolean()
  isDirectWarp?: boolean;

  @ApiPropertyOptional({ enum: BeamStatus })
  @IsOptional()
  @IsEnum(BeamStatus)
  status?: BeamStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class UpdateBeamStatusDto {
  @ApiProperty({ enum: BeamStatus })
  @IsNotEmpty()
  @IsEnum(BeamStatus)
  status: BeamStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  loomNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class AllocateBeamToLoomDto {
  @ApiProperty({ example: 'L-7' })
  @IsNotEmpty()
  @IsString()
  loomNumber: string;
}

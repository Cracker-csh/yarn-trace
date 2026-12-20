import { Type } from 'class-validator';
import { IsString, IsNotEmpty, IsNumber, IsOptional, Min, MaxLength } from 'class-validator';

export class CreateSalesOrderDto {
  @IsString()
  @Min(1)
  @MaxLength(99999)
  orderNumber?: string;

  @IsNotEmpty()
  partyId: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @Type(() => Number)
  totalAmount?: number;

  @IsOptional()
  userId: string;

  @IsOptional()
  @Type(() => Array)
  products?: Array<{ productId: string; lotNumber?: string }> | Array<{ productId: string; price: number }>;
}

import { IsString, IsNotEmpty, IsOptional, Min, IsObject } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateSalesOrderDto {
  @IsOptional()
  @IsString()
  orderNumber?: string;

  @IsOptional()
  @IsString()
  partyId?: string;

  @IsOptional()
  @Type(() => Number)
  totalAmount?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  status?: string;

  @IsOptional()
  @IsObject()
  products?: Array<{
    productId: string;
    lotNumber?: string;
    quantity: number;
    unit_price?: number;
    total_amount?: number;
  }>
}

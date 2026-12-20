import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsNumber, Min, IsUUID, Type } from 'class-validator';

export class IssueStockForOrderDto {
  @ApiPropertyOptional({ description: 'Transaction effective date (ISO)', example: '2026-12-18' })
  @IsOptional()
  @IsString()
  transactionDate?: string;

  @ApiProperty({ description: 'Product variant UUID to issue stock for', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsNotEmpty({ message: 'Product variant is required' })
  @IsUUID('4', { message: 'Invalid product variant ID format' })
  productId: string;

  @ApiProperty({ description: 'Quantity to issue for this product variant', example: 10, minimum: 0 })
  @IsNotEmpty({ message: 'Quantity is required' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Quantity must be a number' })
  @Min(0, { message: 'Quantity cannot be negative' })
  quantity: number;

  @ApiPropertyOptional({ description: 'Notes for stock issue', example: 'Customer request - Urgent shipment' })
  @IsOptional()
  @IsString()
  notes?: string;
}


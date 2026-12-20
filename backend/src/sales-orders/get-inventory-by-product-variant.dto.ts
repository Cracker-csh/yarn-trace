import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsUUID } from 'class-validator';

export class GetInventoryByProductVariantDto {
  @ApiProperty({ description: 'Product variant UUID', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsNotEmpty({ message: 'Product variant UUID is required' })
  @IsUUID('4', { message: 'Invalid product variant UUID format' })
  productId: string;
}


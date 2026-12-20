import { IsString, IsNotEmpty, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class DeleteSalesOrderDto {
  @IsString()
  @Min(1)
  orderId: string;

  @IsString()
  userId: string;
}


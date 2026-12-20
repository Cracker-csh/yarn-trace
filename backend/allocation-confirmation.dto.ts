import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { 
  IsNotEmpty, 
  IsString, 
  IsNumber, 
  Min, 
  IsOptional, 
  IsDateString, 
  IsUUID 
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * DTO for allocation confirmation record
 */
export class AllocationConfirmationDto {
  @ApiProperty({ 
    description: 'Allocation transaction UUID (generated on confirmation)', 
    example: 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d' 
  })
  @IsNotEmpty({ message: 'Confirmation ID is required' })
  @IsUUID('4', { message: 'Invalid confirmation ID format' })
  id: string;

  @ApiProperty({ 
    description: 'Parent transaction UUID (yarn requirement)', 
    example: 'b2c3d4e5-f6a7-4b5c-9d0e-1f2a3b4c5d6e' 
  })
  @IsNotEmpty({ message: 'Parent transaction ID is required' })
  @IsUUID('4', { message: 'Invalid transaction ID format' })
  parentTransactionId: string;

  @ApiProperty({ 
    description: 'Yarn type (e.g., PUN1, PUN2, DUN1)', 
    example: 'PUN1' 
  })
  @IsNotEmpty({ message: 'Yarn type is required' })
  @IsString({ message: 'Yarn type must be a string' })
  yarnType: string;

  @ApiProperty({ 
    description: 'Quantity allocated (KG)', 
    example: 250.0, 
    minimum: 0.0001 
  })
  @Type(() => Number)
  @IsNotEmpty({ message: 'Allocated quantity is required' })
  @IsNumber({}, { message: 'Allocated quantity must be a valid number' })
  quantityKg: number;

  @ApiProperty({ 
    description: 'Production team UUID', 
    example: 'd3b07384-d113-467a-9a99-97bc618e7e11' 
  })
  @IsNotEmpty({ message: 'Production team is required' })
  @IsUUID('4', { message: 'Invalid production team ID format' })
  productionTeamId: string;

  @ApiProperty({ 
    description: 'Issued lot UUID (source inventory)', 
    example: 'c3d4e5f6-a7b8-4c5d-9e0f-1a2b3c4d5e6f' 
  })
  @IsNotEmpty({ message: 'Issued lot ID is required' })
  @IsUUID('4', { message: 'Invalid lot ID format' })
  issuedLotId: string;

  @ApiProperty({ 
    description: 'Confirmation timestamp (ISO 8601)', 
    example: '2026-12-19T10:30:00.000Z' 
  })
  @IsOptional()
  @IsDateString({ message: 'Timestamp must be a valid date string' })
  confirmationDateTime?: string;

  @ApiProperty({ 
    description: 'Confirmation reason (e.g., 'PRODUCED', 'RETURNED')', 
    example: 'PRODUCED' 
  })
  @IsNotEmpty({ message: 'Confirmation reason is required' })
  @IsString({ message: 'Reason must be a string' })
  confirmationReason: string;

  @ApiPropertyOptional({ 
    description: 'Additional remarks or notes', 
    example: 'Bulk allocation for Batch A' 
  })
  notes?: string;

  @ApiPropertyOptional({ 
    description: 'Confirmation created by user ID', 
    example: '123e4567-e89b-12d3-a456-426614174000' 
  })
  createdById?: string;

  @ApiPropertyOptional({ 
    description: 'Created at timestamp (auto-generated)', 
    example: '2026-12-19T10:30:00.000Z' 
  })
  createdAt?: string;

  @ApiPropertyOptional({ 
    description: 'Updated at timestamp (auto-generated)', 
    example: '2026-12-19T10:30:00.000Z' 
  })
  updatedAt?: string;
}

/**
 * DTO for allocation confirmation response
 */
export class AllocationConfirmationResponseDto {
  @ApiProperty({ description: 'Success status' })
  success: boolean;

  @ApiProperty({ description: 'Allocation confirmation ID' })
  id: string;

  @ApiProperty({ 
    description: 'Quantity allocated (KG)', 
    example: 250.0 
  })
  quantityKg: number;

  @ApiProperty({ description: 'Issued lot code/ID' })
  issuedLotId: string;

  @ApiProperty({ description: 'Production team ID' })
  productionTeamId: string;

  @ApiProperty({ description: 'Parent transaction ID (yarn requirement)' })
  parentTransactionId: string;

  @ApiProperty({ description: 'Confirmation reason' })
  confirmationReason: string;

  @ApiPropertyOptional({ 
    description: 'Remaining inventory status or messages', 
    example: { 
      remainingInventory: '125.0 KG available',
      transactionRecordId: 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d'
    } 
  })
  status?: {
    remainingInventory?: string;
    transactionRecordId?: string;
    stockBalanceUpdated?: boolean;
  };

  @ApiPropertyOptional({ description: 'Error details if unsuccessful' })
  errorMessage?: string;
}

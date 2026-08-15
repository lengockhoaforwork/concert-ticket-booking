import {
  IsString, IsNotEmpty, IsInt, Min, Max, IsOptional, IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateBookingDto {
  @ApiProperty({ example: 'uuid-ticket-category-id' })
  @IsUUID()
  ticketCategoryId: string;

  @ApiProperty({ example: 2, description: 'Number of tickets (max 10)' })
  @IsInt()
  @Min(1)
  @Max(10)
  @Type(() => Number)
  quantity: number;

  @ApiPropertyOptional({ example: 'LAUNCH20', description: 'Optional voucher code' })
  @IsOptional()
  @IsString()
  voucherCode?: string;
}

export class UpdateBookingStatusDto {
  @ApiProperty({
    enum: ['PENDING_PAYMENT', 'PAID', 'CANCELLED', 'EXPIRED'],
    example: 'CANCELLED',
  })
  @IsString()
  @IsNotEmpty()
  status: string;

  @ApiPropertyOptional({ example: 'Suspicious activity detected' })
  @IsOptional()
  @IsString()
  cancelledReason?: string;

  @ApiPropertyOptional({ example: true, description: 'Flag as suspicious booking' })
  @IsOptional()
  isSuspicious?: boolean;
}

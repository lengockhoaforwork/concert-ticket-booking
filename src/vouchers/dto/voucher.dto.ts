import {
  IsString, IsNotEmpty, IsEnum, IsNumber, IsPositive, IsInt, Min,
  IsOptional, IsDateString, IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateVoucherDto {
  @ApiProperty({ example: 'LAUNCH20' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED'], example: 'PERCENTAGE' })
  @IsEnum(['PERCENTAGE', 'FIXED'])
  discountType: 'PERCENTAGE' | 'FIXED';

  @ApiProperty({ example: 20, description: 'Percentage value (0-100) or fixed amount in VND' })
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  discountValue: number;

  @ApiProperty({ example: 1000, description: 'Maximum total uses' })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  maxUses: number;

  @ApiPropertyOptional({ example: 1000000, description: 'Minimum order amount in VND' })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  minOrderAmount?: number;

  @ApiProperty({ example: '2026-08-01T00:00:00Z' })
  @IsDateString()
  validFrom: string;

  @ApiProperty({ example: '2026-12-31T23:59:59Z' })
  @IsDateString()
  validUntil: string;
}

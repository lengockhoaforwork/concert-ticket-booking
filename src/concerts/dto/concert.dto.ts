import {
  IsString, IsNotEmpty, IsOptional, IsDateString, IsNumber, IsPositive, Min, IsUrl,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateConcertDto {
  @ApiProperty({ example: 'BTS World Tour 2026' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({ example: 'The biggest concert event of the year' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'Mỹ Đình National Stadium, Hanoi' })
  @IsString()
  @IsNotEmpty()
  venue: string;

  @ApiProperty({ example: 'BTS' })
  @IsString()
  @IsNotEmpty()
  artist: string;

  @ApiProperty({ example: '2026-10-15T19:00:00Z' })
  @IsDateString()
  eventDate: string;

  @ApiPropertyOptional({ example: 'https://example.com/bts.jpg' })
  @IsOptional()
  @IsString()
  imageUrl?: string;
}

export class UpdateConcertDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  venue?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  artist?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  eventDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;
}

export class CreateTicketCategoryDto {
  @ApiProperty({ example: 'VIP' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'Premium seated area' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 5000000, description: 'Price in VND' })
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  price: number;

  @ApiProperty({ example: 1000 })
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  totalQuantity: number;
}

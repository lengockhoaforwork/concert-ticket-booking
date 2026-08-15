import {
  Body, Controller, DefaultValuePipe, Get, Headers, HttpCode, HttpStatus,
  Param, ParseIntPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth, ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags,
} from '@nestjs/swagger';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/booking.dto';
import { JwtAuthGuard } from '../auth/guards/auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('bookings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  @ApiOperation({
    summary: 'Reserve tickets',
    description: `Creates a new booking. Requires an **Idempotency-Key** header to prevent duplicate bookings on retries.
    
The booking will be in **PENDING_PAYMENT** status and expires in 15 minutes.`,
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    description: 'Unique key to prevent duplicate bookings (e.g., UUID)',
    required: false,
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  @ApiResponse({ status: 201, description: 'Booking created successfully' })
  @ApiResponse({ status: 409, description: 'Tickets sold out or duplicate booking' })
  @ApiResponse({ status: 400, description: 'Validation error or invalid voucher' })
  create(
    @CurrentUser() user: any,
    @Body() dto: CreateBookingDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.bookingsService.create(user.id, dto, idempotencyKey);
  }

  @Get()
  @ApiOperation({ summary: 'Get my bookings' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of my bookings' })
  findMyBookings(
    @CurrentUser() user: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.bookingsService.findMyBookings(user.id, page, limit);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get booking details' })
  @ApiResponse({ status: 200, description: 'Booking details' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.bookingsService.findMyBookingById(id, user.id);
  }

  @Post(':id/pay')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Simulate payment for a booking',
    description: 'Marks the booking as **PAID**. Simulates payment confirmation.',
  })
  @ApiResponse({ status: 200, description: 'Payment successful, booking confirmed' })
  @ApiResponse({ status: 400, description: 'Booking already paid or expired' })
  pay(@Param('id') id: string, @CurrentUser() user: any) {
    return this.bookingsService.pay(id, user.id);
  }

  @Patch(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a pending booking' })
  @ApiResponse({ status: 200, description: 'Booking cancelled and inventory restored' })
  @ApiResponse({ status: 400, description: 'Cannot cancel booking in current status' })
  cancel(@Param('id') id: string, @CurrentUser() user: any) {
    return this.bookingsService.cancel(id, user.id);
  }
}

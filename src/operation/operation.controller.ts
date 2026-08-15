import {
  Body, Controller, DefaultValuePipe, Get, Param, ParseBoolPipe,
  ParseIntPipe, Patch, Post, Put, Query, UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags,
} from '@nestjs/swagger';
import { ConcertsService } from '../concerts/concerts.service';
import { BookingsService } from '../bookings/bookings.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CreateConcertDto, UpdateConcertDto, CreateTicketCategoryDto } from '../concerts/dto/concert.dto';
import { UpdateBookingStatusDto } from '../bookings/dto/booking.dto';
import { CreateVoucherDto } from '../vouchers/dto/voucher.dto';

// ── Operation: Concerts ──────────────────────────────────────────────────────

@ApiTags('operation-concerts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OPERATOR', 'ADMIN')
@Controller('operation/concerts')
export class OperationConcertsController {
  constructor(private readonly concertsService: ConcertsService) {}

  @Get()
  @ApiOperation({ summary: '[Operator] List all concerts (all statuses)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: ['DRAFT', 'PUBLISHED', 'CANCELLED'] })
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('status') status?: string,
  ) {
    return this.concertsService.findAll(page, limit, status);
  }

  @Get(':id')
  @ApiOperation({ summary: '[Operator] Get concert details' })
  findOne(@Param('id') id: string) {
    return this.concertsService.findOneOperator(id);
  }

  @Post()
  @ApiOperation({ summary: '[Operator] Create a new concert (DRAFT)' })
  @ApiResponse({ status: 201, description: 'Concert created in DRAFT status' })
  create(@Body() dto: CreateConcertDto, @CurrentUser() user: any) {
    return this.concertsService.create({
      ...dto,
      eventDate: new Date(dto.eventDate),
      createdById: user.id,
    });
  }

  @Put(':id')
  @ApiOperation({ summary: '[Operator] Update concert info' })
  update(@Param('id') id: string, @Body() dto: UpdateConcertDto) {
    return this.concertsService.update(id, {
      ...dto,
      eventDate: dto.eventDate ? new Date(dto.eventDate) : undefined,
    });
  }

  @Patch(':id/publish')
  @ApiOperation({
    summary: '[Operator] Publish a concert',
    description: 'Publishes the concert, making it visible to customers. Seeds Redis inventory.',
  })
  publish(@Param('id') id: string) {
    return this.concertsService.publish(id);
  }

  @Post(':id/ticket-categories')
  @ApiOperation({ summary: '[Operator] Add a ticket category to a concert' })
  addTicketCategory(@Param('id') id: string, @Body() dto: CreateTicketCategoryDto) {
    return this.concertsService.addTicketCategory(id, dto);
  }
}

// ── Operation: Bookings ──────────────────────────────────────────────────────

@ApiTags('operation-bookings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OPERATOR', 'ADMIN')
@Controller('operation/bookings')
export class OperationBookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  @ApiOperation({ summary: '[Operator] List all bookings with filters' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['PENDING_PAYMENT', 'PAID', 'CANCELLED', 'EXPIRED'],
  })
  @ApiQuery({ name: 'concertId', required: false, type: String })
  @ApiQuery({ name: 'isSuspicious', required: false, type: Boolean })
  @ApiQuery({ name: 'userId', required: false, type: String })
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('status') status?: string,
    @Query('concertId') concertId?: string,
    @Query('isSuspicious') isSuspicious?: string,
    @Query('userId') userId?: string,
  ) {
    return this.bookingsService.findAll(page, limit, {
      status,
      concertId,
      isSuspicious: isSuspicious === 'true' ? true : isSuspicious === 'false' ? false : undefined,
      userId,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: '[Operator] Get booking details' })
  findOne(@Param('id') id: string) {
    return this.bookingsService.findById(id);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: '[Operator] Update booking status manually',
    description: 'Allowed transitions:\n- PENDING_PAYMENT → PAID, CANCELLED, EXPIRED\n- PAID → CANCELLED',
  })
  updateStatus(@Param('id') id: string, @Body() dto: UpdateBookingStatusDto) {
    return this.bookingsService.updateStatus(id, dto.status, dto.cancelledReason, dto.isSuspicious);
  }
}

// ── Operation: Vouchers ──────────────────────────────────────────────────────

@ApiTags('operation-vouchers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OPERATOR', 'ADMIN')
@Controller('operation/vouchers')
export class OperationVouchersController {
  constructor(private readonly vouchersService: VouchersService) {}

  @Get()
  @ApiOperation({ summary: '[Operator] List all vouchers' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.vouchersService.findAll(page, limit);
  }

  @Post()
  @ApiOperation({ summary: '[Operator] Create a new voucher' })
  @ApiResponse({ status: 201, description: 'Voucher created' })
  @ApiResponse({ status: 409, description: 'Voucher code already exists' })
  create(@Body() dto: CreateVoucherDto, @CurrentUser() user: any) {
    return this.vouchersService.create(dto, user.id);
  }
}

// ── Operation: Dashboard ─────────────────────────────────────────────────────

@ApiTags('operation-dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OPERATOR', 'ADMIN')
@Controller('operation/dashboard')
export class OperationDashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('stats')
  @ApiOperation({
    summary: '[Operator] Dashboard overview statistics',
    description: 'Returns aggregated stats: total bookings, revenue, sold tickets, per-concert breakdown.',
  })
  async getStats() {
    const [
      totalBookings,
      paidBookings,
      cancelledBookings,
      expiredBookings,
      pendingBookings,
      revenueResult,
      totalTicketsSold,
      suspiciousCount,
      recentBookings,
      concertStats,
    ] = await Promise.all([
      this.prisma.booking.count(),
      this.prisma.booking.count({ where: { status: 'PAID' } }),
      this.prisma.booking.count({ where: { status: 'CANCELLED' } }),
      this.prisma.booking.count({ where: { status: 'EXPIRED' } }),
      this.prisma.booking.count({ where: { status: 'PENDING_PAYMENT' } }),
      this.prisma.booking.aggregate({
        where: { status: 'PAID' },
        _sum: { totalAmount: true },
      }),
      this.prisma.booking.aggregate({
        where: { status: 'PAID' },
        _sum: { quantity: true },
      }),
      this.prisma.booking.count({ where: { isSuspicious: true } }),
      this.prisma.booking.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, email: true } },
          concert: { select: { id: true, title: true } },
          ticketCategory: { select: { name: true } },
        },
      }),
      this.prisma.concert.findMany({
        where: { status: 'PUBLISHED' },
        include: {
          _count: { select: { bookings: true } },
          ticketCategories: {
            select: {
              name: true,
              totalQuantity: true,
              availableQuantity: true,
            },
          },
        },
      }),
    ]);

    return {
      bookings: {
        total: totalBookings,
        paid: paidBookings,
        pending: pendingBookings,
        cancelled: cancelledBookings,
        expired: expiredBookings,
        suspicious: suspiciousCount,
      },
      revenue: {
        total: revenueResult._sum.totalAmount ?? 0,
        currency: 'VND',
      },
      ticketsSold: totalTicketsSold._sum.quantity ?? 0,
      recentBookings,
      concerts: concertStats.map((c) => ({
        id: c.id,
        title: c.title,
        totalBookings: c._count.bookings,
        ticketInventory: c.ticketCategories.map((tc) => ({
          category: tc.name,
          total: tc.totalQuantity,
          available: tc.availableQuantity,
          sold: tc.totalQuantity - tc.availableQuantity,
        })),
      })),
    };
  }
}

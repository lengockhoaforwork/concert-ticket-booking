import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { CreateBookingDto } from './dto/booking.dto';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vouchersService: VouchersService,
    private readonly config: ConfigService,
  ) {}

  // ── Customer: Create Booking ───────────────────────────────────────────────

  async create(
    userId: string,
    dto: CreateBookingDto,
    idempotencyKey?: string,
  ) {
    // Idempotency: return existing booking if key already used
    if (idempotencyKey) {
      const existing = await this.prisma.booking.findUnique({
        where: { idempotencyKey },
        include: this.includeAll(),
      });
      if (existing) return existing;
    }

    // 1. Validate ticket category and concert
    const ticketCategory = await this.prisma.ticketCategory.findUnique({
      where: { id: dto.ticketCategoryId },
      include: { concert: true },
    });
    if (!ticketCategory) throw new NotFoundException('Ticket category not found');
    if (ticketCategory.concert.status !== 'PUBLISHED') {
      throw new BadRequestException('Concert is not available for booking');
    }

    const subtotal = Number(ticketCategory.price) * dto.quantity;

    // 2. Validate voucher (if provided)
    let voucherId: string | undefined;
    let discountAmount = 0;
    if (dto.voucherCode) {
      const result = await this.vouchersService.validate(dto.voucherCode, userId, subtotal);
      voucherId = result.voucher.id;
      discountAmount = result.discountAmount;
    }

    const totalAmount = subtotal - discountAmount;

    // 3. Create booking + deduct inventory inside a DB transaction (Atomic Update)
    const expiryMinutes = this.config.get<number>('BOOKING_EXPIRY_MINUTES', 15);
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

    const booking = await this.prisma.$transaction(async (tx) => {
      // Atomic DB inventory decrement with condition check: availableQuantity >= quantity
      const updated = await tx.ticketCategory.updateMany({
        where: {
          id: dto.ticketCategoryId,
          availableQuantity: { gte: dto.quantity },
        },
        data: { availableQuantity: { decrement: dto.quantity } },
      });

      if (updated.count === 0) {
        throw new ConflictException('Sorry, not enough tickets available for this category.');
      }

      // Create booking record
      const newBooking = await tx.booking.create({
        data: {
          userId,
          concertId: ticketCategory.concertId,
          ticketCategoryId: dto.ticketCategoryId,
          quantity: dto.quantity,
          unitPrice: ticketCategory.price,
          subtotal,
          discountAmount,
          totalAmount,
          status: 'PENDING_PAYMENT',
          idempotencyKey: idempotencyKey ?? null,
          voucherId: voucherId ?? null,
          expiresAt,
        },
      });

      // Record voucher usage
      if (voucherId) {
        await this.vouchersService.recordUsage(tx, voucherId, userId, newBooking.id);
      }

      return newBooking;
    });

    return this.prisma.booking.findUnique({
      where: { id: booking.id },
      include: this.includeAll(),
    });
  }

  // ── Customer: Simulate Payment ─────────────────────────────────────────────

  async pay(bookingId: string, userId: string) {
    const booking = await this.findCustomerBooking(bookingId, userId);

    if (booking.status !== 'PENDING_PAYMENT') {
      throw new BadRequestException(`Cannot pay for a booking in '${booking.status}' status`);
    }
    if (new Date() > booking.expiresAt) {
      throw new BadRequestException('Booking has expired. Please create a new booking.');
    }

    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'PAID', paidAt: new Date() },
      include: this.includeAll(),
    });

    return updated;
  }

  // ── Customer: Cancel Booking ───────────────────────────────────────────────

  async cancel(bookingId: string, userId: string) {
    const booking = await this.findCustomerBooking(bookingId, userId);

    if (!['PENDING_PAYMENT'].includes(booking.status)) {
      throw new BadRequestException(`Cannot cancel a booking in '${booking.status}' status`);
    }

    return this.cancelBookingAndRestoreInventory(bookingId, 'Cancelled by customer');
  }

  // ── Customer: List My Bookings ─────────────────────────────────────────────

  async findMyBookings(userId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [bookings, total] = await Promise.all([
      this.prisma.booking.findMany({
        where: { userId },
        include: this.includeAll(),
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.booking.count({ where: { userId } }),
    ]);
    return { data: bookings, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findMyBookingById(bookingId: string, userId: string) {
    return this.findCustomerBooking(bookingId, userId);
  }

  // ── Operator: List All Bookings ────────────────────────────────────────────

  async findAll(page = 1, limit = 20, filters: {
    status?: string;
    concertId?: string;
    isSuspicious?: boolean;
    userId?: string;
  } = {}) {
    const skip = (page - 1) * limit;
    const where: any = {};
    if (filters.status) where.status = filters.status;
    if (filters.concertId) where.concertId = filters.concertId;
    if (filters.isSuspicious !== undefined) where.isSuspicious = filters.isSuspicious;
    if (filters.userId) where.userId = filters.userId;

    const [bookings, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        include: this.includeAll(),
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.booking.count({ where }),
    ]);
    return { data: bookings, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findById(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: this.includeAll(),
    });
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  // ── Operator: Update Booking Status ───────────────────────────────────────

  async updateStatus(
    bookingId: string,
    status: string,
    cancelledReason?: string,
    isSuspicious?: boolean,
  ) {
    const booking = await this.findById(bookingId);

    const validTransitions: Record<string, string[]> = {
      PENDING_PAYMENT: ['PAID', 'CANCELLED', 'EXPIRED'],
      PAID: ['CANCELLED'],
      CANCELLED: [],
      EXPIRED: [],
    };

    if (!validTransitions[booking.status]?.includes(status)) {
      throw new BadRequestException(
        `Cannot transition booking from '${booking.status}' to '${status}'`,
      );
    }

    if (status === 'CANCELLED') {
      return this.cancelBookingAndRestoreInventory(bookingId, cancelledReason ?? 'Cancelled by operator');
    }

    const data: any = { status };
    if (isSuspicious !== undefined) data.isSuspicious = isSuspicious;
    if (status === 'PAID') data.paidAt = new Date();

    return this.prisma.booking.update({
      where: { id: bookingId },
      data,
      include: this.includeAll(),
    });
  }

  // ── Scheduled: Expire Pending Bookings ────────────────────────────────────

  @Cron(CronExpression.EVERY_MINUTE)
  async expireBookings() {
    const expiredBookings = await this.prisma.booking.findMany({
      where: {
        status: 'PENDING_PAYMENT',
        expiresAt: { lte: new Date() },
      },
    });

    for (const booking of expiredBookings) {
      await this.cancelBookingAndRestoreInventory(booking.id, 'Booking expired automatically');
      await this.prisma.booking.update({
        where: { id: booking.id },
        data: { status: 'EXPIRED' },
      });
    }

    if (expiredBookings.length > 0) {
      console.log(`⏰ Expired ${expiredBookings.length} pending booking(s)`);
    }
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private async findCustomerBooking(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId },
      include: this.includeAll(),
    });
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  private async cancelBookingAndRestoreInventory(bookingId: string, reason: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    return this.prisma.$transaction(async (tx) => {
      // 1. Restore ticket inventory in PostgreSQL
      await tx.ticketCategory.update({
        where: { id: booking.ticketCategoryId },
        data: { availableQuantity: { increment: booking.quantity } },
      });

      // 2. Mark booking as CANCELLED
      return tx.booking.update({
        where: { id: bookingId },
        data: { status: 'CANCELLED', cancelledReason: reason },
        include: this.includeAll(),
      });
    });
  }

  private includeAll() {
    return {
      concert: { select: { id: true, title: true, venue: true, eventDate: true, artist: true } },
      ticketCategory: { select: { id: true, name: true, price: true } },
      user: { select: { id: true, name: true, email: true } },
      voucher: { select: { id: true, code: true, discountType: true, discountValue: true } },
    };
  }
}

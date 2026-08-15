import { Test, TestingModule } from '@nestjs/testing';
import { BookingsService } from './bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { ConfigService } from '@nestjs/config';
import { ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';

// ── Mock helpers ──────────────────────────────────────────────────────────────

const mockTicketCategory = {
  id: 'cat-1',
  concertId: 'concert-1',
  name: 'VIP',
  price: 5000000,
  totalQuantity: 100,
  availableQuantity: 50,
  concert: { id: 'concert-1', status: 'PUBLISHED', title: 'Test Concert' },
};

const mockBooking = {
  id: 'booking-1',
  userId: 'user-1',
  ticketCategoryId: 'cat-1',
  concertId: 'concert-1',
  quantity: 2,
  unitPrice: 5000000,
  subtotal: 10000000,
  discountAmount: 0,
  totalAmount: 10000000,
  status: 'PENDING_PAYMENT',
  idempotencyKey: 'idem-key-1',
  expiresAt: new Date(Date.now() + 15 * 60 * 1000),
  concert: { id: 'concert-1', title: 'Test Concert', venue: 'Test Venue', eventDate: new Date(), artist: 'Test' },
  ticketCategory: { id: 'cat-1', name: 'VIP', price: 5000000 },
  user: { id: 'user-1', name: 'Test User', email: 'test@example.com' },
  voucher: null,
};

const mockPrisma = {
  booking: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  ticketCategory: {
    findUnique: jest.fn(),
    updateMany: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockVouchersService = {
  validate: jest.fn(),
  recordUsage: jest.fn(),
};

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('BookingsService (Pure PostgreSQL)', () => {
  let service: BookingsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: VouchersService, useValue: mockVouchersService },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue(15) },
        },
      ],
    }).compile();

    service = module.get<BookingsService>(BookingsService);
    jest.clearAllMocks();
  });

  // ── Create booking ──────────────────────────────────────────────────────────

  describe('create()', () => {
    it('should return existing booking on idempotency key match', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);

      const result = await service.create('user-1', {
        ticketCategoryId: 'cat-1',
        quantity: 2,
      }, 'idem-key-1');

      expect(result).toEqual(mockBooking);
      expect(mockPrisma.booking.findUnique).toHaveBeenCalledWith({
        where: { idempotencyKey: 'idem-key-1' },
        include: expect.any(Object),
      });
    });

    it('should create a booking successfully when tickets are available', async () => {
      mockPrisma.booking.findUnique
        .mockResolvedValueOnce(null)   // idempotency check
        .mockResolvedValueOnce(mockBooking); // final fetch

      mockPrisma.ticketCategory.findUnique.mockResolvedValue(mockTicketCategory);
      mockPrisma.$transaction.mockImplementation(async (fn) =>
        fn({
          ticketCategory: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
          booking: { create: jest.fn().mockResolvedValue(mockBooking) },
        }),
      );

      const result = await service.create(
        'user-1',
        { ticketCategoryId: 'cat-1', quantity: 2 },
        'new-key',
      );

      expect(result).toEqual(mockBooking);
    });

    it('should throw ConflictException when ticket category is sold out (updateMany count === 0)', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(null);
      mockPrisma.ticketCategory.findUnique.mockResolvedValue(mockTicketCategory);
      mockPrisma.$transaction.mockImplementation(async (fn) =>
        fn({
          ticketCategory: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) }, // sold out!
        }),
      );

      await expect(
        service.create('user-1', { ticketCategoryId: 'cat-1', quantity: 2 }),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw NotFoundException when ticket category does not exist', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(null);
      mockPrisma.ticketCategory.findUnique.mockResolvedValue(null);

      await expect(
        service.create('user-1', { ticketCategoryId: 'nonexistent', quantity: 1 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException for non-published concert', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(null);
      mockPrisma.ticketCategory.findUnique.mockResolvedValue({
        ...mockTicketCategory,
        concert: { ...mockTicketCategory.concert, status: 'DRAFT' },
      });

      await expect(
        service.create('user-1', { ticketCategoryId: 'cat-1', quantity: 1 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ── Pay ─────────────────────────────────────────────────────────────────────

  describe('pay()', () => {
    it('should update booking status to PAID', async () => {
      mockPrisma.booking.findFirst.mockResolvedValue({
        ...mockBooking,
        status: 'PENDING_PAYMENT',
      });
      mockPrisma.booking.update.mockResolvedValue({
        ...mockBooking,
        status: 'PAID',
        paidAt: new Date(),
      });

      const result = await service.pay('booking-1', 'user-1');
      expect(result.status).toBe('PAID');
    });

    it('should throw BadRequestException if booking is already paid', async () => {
      mockPrisma.booking.findFirst.mockResolvedValue({
        ...mockBooking,
        status: 'PAID',
      });

      await expect(service.pay('booking-1', 'user-1')).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if booking is expired', async () => {
      mockPrisma.booking.findFirst.mockResolvedValue({
        ...mockBooking,
        status: 'PENDING_PAYMENT',
        expiresAt: new Date(Date.now() - 1000), // already expired
      });

      await expect(service.pay('booking-1', 'user-1')).rejects.toThrow(BadRequestException);
    });
  });

  // ── Cancel ──────────────────────────────────────────────────────────────────

  describe('cancel()', () => {
    it('should cancel a PENDING_PAYMENT booking and restore DB inventory', async () => {
      mockPrisma.booking.findFirst.mockResolvedValue({
        ...mockBooking,
        status: 'PENDING_PAYMENT',
      });
      mockPrisma.booking.findUnique.mockResolvedValue({ ...mockBooking, status: 'PENDING_PAYMENT' });
      mockPrisma.$transaction.mockImplementation(async (fn) =>
        fn({
          ticketCategory: { update: jest.fn().mockResolvedValue({}) },
          booking: { update: jest.fn().mockResolvedValue({ ...mockBooking, status: 'CANCELLED' }) },
        }),
      );

      const result = await service.cancel('booking-1', 'user-1');
      expect(result.status).toBe('CANCELLED');
    });

    it('should throw BadRequestException if trying to cancel a PAID booking', async () => {
      mockPrisma.booking.findFirst.mockResolvedValue({
        ...mockBooking,
        status: 'PAID',
      });

      await expect(service.cancel('booking-1', 'user-1')).rejects.toThrow(BadRequestException);
    });
  });

  // ── updateStatus (Operator) ─────────────────────────────────────────────────

  describe('updateStatus()', () => {
    it('should allow operator to cancel a PAID booking and restore inventory', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue({ ...mockBooking, status: 'PAID' });
      mockPrisma.$transaction.mockImplementation(async (fn) =>
        fn({
          ticketCategory: { update: jest.fn().mockResolvedValue({}) },
          booking: { update: jest.fn().mockResolvedValue({ ...mockBooking, status: 'CANCELLED' }) },
        }),
      );

      const result = await service.updateStatus('booking-1', 'CANCELLED', 'Refund requested');
      expect(result.status).toBe('CANCELLED');
    });

    it('should throw BadRequestException for invalid state transition', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue({
        ...mockBooking,
        status: 'CANCELLED',
      });

      await expect(
        service.updateStatus('booking-1', 'PAID'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});

import { Test, TestingModule } from '@nestjs/testing';
import { VouchersService } from './vouchers.service';
import { PrismaService } from '../prisma/prisma.service';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

const mockVoucher = {
  id: 'voucher-1',
  code: 'LAUNCH20',
  discountType: 'PERCENTAGE',
  discountValue: 20,
  maxUses: 100,
  usedCount: 5,
  minOrderAmount: 1000000,
  validFrom: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000), // 10 days ago
  validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days future
  isActive: true,
  createdById: 'admin-id',
};

const mockPrisma = {
  voucher: {
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
  voucherUsage: {
    findUnique: jest.fn(),
    create: jest.fn(),
  },
};

describe('VouchersService', () => {
  let service: VouchersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VouchersService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<VouchersService>(VouchersService);
    jest.clearAllMocks();
  });

  describe('validate()', () => {
    it('should return discount for a valid PERCENTAGE voucher', async () => {
      mockPrisma.voucher.findUnique.mockResolvedValue(mockVoucher);
      mockPrisma.voucherUsage.findUnique.mockResolvedValue(null);

      const result = await service.validate('LAUNCH20', 'user-1', 5000000);

      expect(result.discountAmount).toBe(1000000); // 20% of 5,000,000
      expect(result.voucher.code).toBe('LAUNCH20');
    });

    it('should return discount for a FIXED voucher', async () => {
      const fixedVoucher = { ...mockVoucher, discountType: 'FIXED', discountValue: 500000 };
      mockPrisma.voucher.findUnique.mockResolvedValue(fixedVoucher);
      mockPrisma.voucherUsage.findUnique.mockResolvedValue(null);

      const result = await service.validate('FIXED500', 'user-1', 2000000);

      expect(result.discountAmount).toBe(500000);
    });

    it('should cap FIXED discount at order subtotal', async () => {
      const fixedVoucher = { ...mockVoucher, discountType: 'FIXED', discountValue: 2000000, minOrderAmount: null };
      mockPrisma.voucher.findUnique.mockResolvedValue(fixedVoucher);
      mockPrisma.voucherUsage.findUnique.mockResolvedValue(null);

      const result = await service.validate('FIXED2M', 'user-1', 500000); // subtotal < discount

      expect(result.discountAmount).toBe(500000); // capped at subtotal
    });

    it('should throw NotFoundException for nonexistent voucher', async () => {
      mockPrisma.voucher.findUnique.mockResolvedValue(null);

      await expect(service.validate('NONEXISTENT', 'user-1', 1000000)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException for inactive voucher', async () => {
      mockPrisma.voucher.findUnique.mockResolvedValue({ ...mockVoucher, isActive: false });

      await expect(service.validate('LAUNCH20', 'user-1', 1000000)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException for expired voucher', async () => {
      mockPrisma.voucher.findUnique.mockResolvedValue({
        ...mockVoucher,
        validUntil: new Date(Date.now() - 1000), // expired
      });

      await expect(service.validate('LAUNCH20', 'user-1', 1000000)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when max uses reached', async () => {
      mockPrisma.voucher.findUnique.mockResolvedValue({
        ...mockVoucher,
        usedCount: 100,
        maxUses: 100,
      });

      await expect(service.validate('LAUNCH20', 'user-1', 1000000)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when order amount is below minimum', async () => {
      mockPrisma.voucher.findUnique.mockResolvedValue(mockVoucher);

      await expect(service.validate('LAUNCH20', 'user-1', 500000)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when user has already used the voucher', async () => {
      mockPrisma.voucher.findUnique.mockResolvedValue(mockVoucher);
      mockPrisma.voucherUsage.findUnique.mockResolvedValue({
        id: 'usage-1',
        voucherId: 'voucher-1',
        userId: 'user-1',
      });

      await expect(service.validate('LAUNCH20', 'user-1', 2000000)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('create()', () => {
    it('should create a voucher successfully', async () => {
      mockPrisma.voucher.findUnique.mockResolvedValue(null);
      mockPrisma.voucher.create.mockResolvedValue({ ...mockVoucher, id: 'new-voucher' });

      const result = await service.create(
        {
          code: 'NEW20',
          discountType: 'PERCENTAGE',
          discountValue: 20,
          maxUses: 100,
          validFrom: new Date().toISOString(),
          validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        },
        'admin-id',
      );

      expect(result.id).toBe('new-voucher');
    });

    it('should throw ConflictException if voucher code already exists', async () => {
      mockPrisma.voucher.findUnique.mockResolvedValue(mockVoucher);

      await expect(
        service.create(
          {
            code: 'LAUNCH20',
            discountType: 'PERCENTAGE',
            discountValue: 10,
            maxUses: 50,
            validFrom: new Date().toISOString(),
            validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          },
          'admin-id',
        ),
      ).rejects.toThrow(ConflictException);
    });
  });
});

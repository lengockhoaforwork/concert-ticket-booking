import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVoucherDto } from './dto/voucher.dto';

export interface VoucherValidationResult {
  voucher: any;
  discountAmount: number;
}

@Injectable()
export class VouchersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [vouchers, total] = await Promise.all([
      this.prisma.voucher.findMany({
        include: {
          createdBy: { select: { id: true, name: true } },
          _count: { select: { voucherUsages: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.voucher.count(),
    ]);
    return { data: vouchers, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async create(dto: CreateVoucherDto, createdById: string) {
    const existing = await this.prisma.voucher.findUnique({ where: { code: dto.code } });
    if (existing) throw new ConflictException('Voucher code already exists');

    return this.prisma.voucher.create({
      data: {
        code: dto.code,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        maxUses: dto.maxUses,
        minOrderAmount: dto.minOrderAmount,
        validFrom: new Date(dto.validFrom),
        validUntil: new Date(dto.validUntil),
        createdById,
      },
    });
  }

  /**
   * Validates a voucher code and calculates the discount amount.
   * Throws specific errors for invalid states.
   */
  async validate(
    code: string,
    userId: string,
    orderSubtotal: number,
  ): Promise<VoucherValidationResult> {
    const voucher = await this.prisma.voucher.findUnique({ where: { code } });

    if (!voucher) throw new NotFoundException('Voucher not found');
    if (!voucher.isActive) throw new BadRequestException('Voucher is inactive');

    const now = new Date();
    if (now < voucher.validFrom) throw new BadRequestException('Voucher is not yet valid');
    if (now > voucher.validUntil) throw new BadRequestException('Voucher has expired');
    if (voucher.usedCount >= voucher.maxUses)
      throw new BadRequestException('Voucher has reached its usage limit');

    if (voucher.minOrderAmount && orderSubtotal < Number(voucher.minOrderAmount)) {
      throw new BadRequestException(
        `Minimum order amount is ${voucher.minOrderAmount} VND to use this voucher`,
      );
    }

    // Check if user has already used this voucher
    const alreadyUsed = await this.prisma.voucherUsage.findUnique({
      where: { voucherId_userId: { voucherId: voucher.id, userId } },
    });
    if (alreadyUsed) throw new BadRequestException('You have already used this voucher');

    // Calculate discount
    let discountAmount: number;
    if (voucher.discountType === 'PERCENTAGE') {
      discountAmount = Math.round((orderSubtotal * Number(voucher.discountValue)) / 100);
    } else {
      discountAmount = Math.min(Number(voucher.discountValue), orderSubtotal);
    }

    return { voucher, discountAmount };
  }

  /**
   * Atomically records voucher usage inside a transaction.
   * Must be called within a Prisma transaction.
   */
  async recordUsage(
    tx: any,
    voucherId: string,
    userId: string,
    bookingId: string,
  ) {
    await tx.voucher.update({
      where: { id: voucherId },
      data: { usedCount: { increment: 1 } },
    });

    await tx.voucherUsage.create({
      data: { voucherId, userId, bookingId },
    });
  }
}

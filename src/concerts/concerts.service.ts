import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ConcertsService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Customer APIs ──────────────────────────────────────────────────────────

  async findPublished(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [concerts, total] = await Promise.all([
      this.prisma.concert.findMany({
        where: { status: 'PUBLISHED' },
        include: {
          ticketCategories: {
            select: {
              id: true,
              name: true,
              price: true,
              availableQuantity: true,
            },
          },
        },
        orderBy: { eventDate: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.concert.count({ where: { status: 'PUBLISHED' } }),
    ]);

    return {
      data: concerts,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const concert = await this.prisma.concert.findFirst({
      where: { id, status: 'PUBLISHED' },
      include: {
        ticketCategories: {
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            totalQuantity: true,
            availableQuantity: true,
          },
        },
      },
    });

    if (!concert) throw new NotFoundException('Concert not found or not published');
    return concert;
  }

  // ── Operator APIs ──────────────────────────────────────────────────────────

  async findAll(page = 1, limit = 20, status?: string) {
    const skip = (page - 1) * limit;
    const where = status ? { status: status as any } : {};
    const [concerts, total] = await Promise.all([
      this.prisma.concert.findMany({
        where,
        include: {
          createdBy: { select: { id: true, name: true, email: true } },
          ticketCategories: {
            select: { id: true, name: true, price: true, totalQuantity: true, availableQuantity: true },
          },
          _count: { select: { bookings: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.concert.count({ where }),
    ]);
    return { data: concerts, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOneOperator(id: string) {
    const concert = await this.prisma.concert.findUnique({
      where: { id },
      include: {
        ticketCategories: true,
        createdBy: { select: { id: true, name: true, email: true } },
        _count: { select: { bookings: true } },
      },
    });
    if (!concert) throw new NotFoundException('Concert not found');
    return concert;
  }

  async create(data: {
    title: string;
    description?: string;
    venue: string;
    artist: string;
    eventDate: Date;
    imageUrl?: string;
    createdById: string;
  }) {
    return this.prisma.concert.create({ data });
  }

  async update(id: string, data: Partial<{
    title: string;
    description: string;
    venue: string;
    artist: string;
    eventDate: Date;
    imageUrl: string;
  }>) {
    await this.findOneOperator(id);
    return this.prisma.concert.update({ where: { id }, data });
  }

  async publish(id: string) {
    const concert = await this.findOneOperator(id);
    if (concert.ticketCategories.length === 0) {
      throw new Error('Cannot publish a concert without ticket categories');
    }

    return this.prisma.concert.update({
      where: { id },
      data: { status: 'PUBLISHED' },
    });
  }

  async addTicketCategory(concertId: string, data: {
    name: string;
    description?: string;
    price: number;
    totalQuantity: number;
  }) {
    await this.findOneOperator(concertId);
    return this.prisma.ticketCategory.create({
      data: {
        concertId,
        name: data.name,
        description: data.description,
        price: data.price,
        totalQuantity: data.totalQuantity,
        availableQuantity: data.totalQuantity,
      },
    });
  }
}

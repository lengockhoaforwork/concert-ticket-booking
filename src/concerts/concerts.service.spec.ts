import { Test, TestingModule } from '@nestjs/testing';
import { ConcertsService } from './concerts.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotFoundException } from '@nestjs/common';

const mockConcert = {
  id: 'concert-1',
  title: 'BTS World Tour',
  description: 'The biggest concert',
  venue: 'Mỹ Đình Stadium',
  artist: 'BTS',
  eventDate: new Date('2026-10-15T19:00:00Z'),
  status: 'PUBLISHED',
  createdById: 'admin-id',
  ticketCategories: [
    { id: 'cat-1', name: 'VIP', price: 5000000, availableQuantity: 100 },
    { id: 'cat-2', name: 'Standard', price: 2000000, availableQuantity: 500 },
  ],
};

const mockPrisma = {
  concert: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  ticketCategory: {
    create: jest.fn(),
    createMany: jest.fn(),
  },
};

describe('ConcertsService', () => {
  let service: ConcertsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConcertsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<ConcertsService>(ConcertsService);
    jest.clearAllMocks();
  });

  describe('findPublished()', () => {
    it('should return paginated published concerts', async () => {
      mockPrisma.concert.findMany.mockResolvedValue([mockConcert]);
      mockPrisma.concert.count.mockResolvedValue(1);

      const result = await service.findPublished(1, 20);

      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(mockPrisma.concert.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'PUBLISHED' } }),
      );
    });
  });

  describe('findOne()', () => {
    it('should return published concert with ticket categories', async () => {
      mockPrisma.concert.findFirst.mockResolvedValue(mockConcert);

      const result = await service.findOne('concert-1');

      expect(result.id).toBe('concert-1');
      expect(result.ticketCategories).toHaveLength(2);
    });

    it('should throw NotFoundException for unpublished or missing concert', async () => {
      mockPrisma.concert.findFirst.mockResolvedValue(null);

      await expect(service.findOne('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('publish()', () => {
    it('should publish concert', async () => {
      const draftConcert = { ...mockConcert, status: 'DRAFT' };
      mockPrisma.concert.findUnique.mockResolvedValue(draftConcert);
      mockPrisma.concert.update.mockResolvedValue({ ...draftConcert, status: 'PUBLISHED' });

      const result = await service.publish('concert-1');

      expect(result.status).toBe('PUBLISHED');
    });

    it('should throw error when publishing concert without ticket categories', async () => {
      mockPrisma.concert.findUnique.mockResolvedValue({
        ...mockConcert,
        ticketCategories: [],
      });

      await expect(service.publish('concert-1')).rejects.toThrow(
        'Cannot publish a concert without ticket categories',
      );
    });
  });
});

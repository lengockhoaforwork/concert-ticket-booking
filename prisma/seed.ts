import * as dotenv from 'dotenv';
dotenv.config();

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as bcrypt from 'bcrypt';

const connectionString = process.env.DATABASE_URL ?? 'postgresql://postgres:123456@localhost:5432/concert_booking?schema=public';
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter } as any);

async function main() {
  console.log('🌱 Starting database seed...');

  // ── Clean up ──────────────────────────────────────────────
  await prisma.voucherUsage.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.voucher.deleteMany();
  await prisma.ticketCategory.deleteMany();
  await prisma.concert.deleteMany();
  await prisma.user.deleteMany();

  // ── Users ─────────────────────────────────────────────────
  const adminPassword = await bcrypt.hash('Admin@123', 10);
  const operatorPassword = await bcrypt.hash('Operator@123', 10);
  const customerPassword = await bcrypt.hash('Customer@123', 10);

  const admin = await prisma.user.create({
    data: {
      email: 'admin@concert.io',
      passwordHash: adminPassword,
      name: 'System Admin',
      role: 'ADMIN',
    },
  });

  const operator = await prisma.user.create({
    data: {
      email: 'operator@concert.io',
      passwordHash: operatorPassword,
      name: 'Ticket Operator',
      role: 'OPERATOR',
    },
  });

  await prisma.user.create({
    data: {
      email: 'customer@example.com',
      passwordHash: customerPassword,
      name: 'John Doe',
      role: 'CUSTOMER',
    },
  });

  console.log('✅ Users created');

  // ── Concerts ──────────────────────────────────────────────
  const concert1 = await prisma.concert.create({
    data: {
      title: 'BTS World Tour 2026',
      description: 'The most epic BTS concert experience, live in Vietnam!',
      venue: 'Mỹ Đình National Stadium, Hanoi',
      artist: 'BTS',
      eventDate: new Date('2026-10-15T19:00:00Z'),
      status: 'PUBLISHED',
      createdById: admin.id,
    },
  });

  const concert2 = await prisma.concert.create({
    data: {
      title: 'Blackpink Pink Venom Tour',
      description: "BLACKPINK is back with their explosive Pink Venom World Tour!",
      venue: 'Hoa Lu Stadium, Ho Chi Minh City',
      artist: 'BLACKPINK',
      eventDate: new Date('2026-11-20T18:30:00Z'),
      status: 'PUBLISHED',
      createdById: admin.id,
    },
  });

  const concert3 = await prisma.concert.create({
    data: {
      title: 'Ed Sheeran Mathematics Tour',
      description: 'Ed Sheeran performs his Mathematics Tour in Vietnam for the first time.',
      venue: 'Friendship Cultural Palace, Hanoi',
      artist: 'Ed Sheeran',
      eventDate: new Date('2026-12-05T20:00:00Z'),
      status: 'DRAFT',
      createdById: operator.id,
    },
  });

  console.log('✅ Concerts created');

  // ── Ticket Categories ─────────────────────────────────────
  await prisma.ticketCategory.createMany({
    data: [
      {
        concertId: concert1.id,
        name: 'SVIP',
        description: 'Front row standing, meet & greet pass',
        price: 8500000,
        totalQuantity: 200,
        availableQuantity: 200,
      },
      {
        concertId: concert1.id,
        name: 'VIP',
        description: 'Premium seated area with exclusive package',
        price: 5000000,
        totalQuantity: 1000,
        availableQuantity: 1000,
      },
      {
        concertId: concert1.id,
        name: 'Standard',
        description: 'General admission standing floor',
        price: 2500000,
        totalQuantity: 5000,
        availableQuantity: 5000,
      },
      {
        concertId: concert1.id,
        name: 'Economy',
        description: 'Upper tier seating',
        price: 1200000,
        totalQuantity: 10000,
        availableQuantity: 10000,
      },
      {
        concertId: concert2.id,
        name: 'VIP Diamond',
        description: 'Pit access with photo opportunity',
        price: 7000000,
        totalQuantity: 300,
        availableQuantity: 300,
      },
      {
        concertId: concert2.id,
        name: 'VIP Gold',
        description: 'Priority seating, front sections',
        price: 4000000,
        totalQuantity: 2000,
        availableQuantity: 2000,
      },
      {
        concertId: concert2.id,
        name: 'Standard',
        description: 'General admission',
        price: 1800000,
        totalQuantity: 8000,
        availableQuantity: 8000,
      },
      {
        concertId: concert3.id,
        name: 'VIP',
        description: 'Premium front seated',
        price: 3500000,
        totalQuantity: 500,
        availableQuantity: 500,
      },
      {
        concertId: concert3.id,
        name: 'Standard',
        description: 'General admission',
        price: 1500000,
        totalQuantity: 3000,
        availableQuantity: 3000,
      },
    ],
  });

  console.log('✅ Ticket categories created');

  // ── Vouchers ──────────────────────────────────────────────
  await prisma.voucher.createMany({
    data: [
      {
        code: 'LAUNCH20',
        discountType: 'PERCENTAGE',
        discountValue: 20,
        maxUses: 1000,
        usedCount: 0,
        minOrderAmount: 1000000,
        validFrom: new Date('2026-08-01T00:00:00Z'),
        validUntil: new Date('2026-12-31T23:59:59Z'),
        isActive: true,
        createdById: admin.id,
      },
      {
        code: 'FLASH500K',
        discountType: 'FIXED',
        discountValue: 500000,
        maxUses: 500,
        usedCount: 0,
        minOrderAmount: 2000000,
        validFrom: new Date('2026-10-01T00:00:00Z'),
        validUntil: new Date('2026-10-31T23:59:59Z'),
        isActive: true,
        createdById: admin.id,
      },
      {
        code: 'VIP30',
        discountType: 'PERCENTAGE',
        discountValue: 30,
        maxUses: 100,
        usedCount: 0,
        minOrderAmount: 5000000,
        validFrom: new Date('2026-09-01T00:00:00Z'),
        validUntil: new Date('2026-11-30T23:59:59Z'),
        isActive: true,
        createdById: operator.id,
      },
    ],
  });

  console.log('✅ Vouchers created');
  console.log('\n🎉 Seed completed successfully!\n');
  console.log('📋 Test Credentials:');
  console.log('  Admin:    admin@concert.io     / Admin@123');
  console.log('  Operator: operator@concert.io  / Operator@123');
  console.log('  Customer: customer@example.com / Customer@123');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

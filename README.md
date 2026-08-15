# Concert Ticket Booking Platform

A production-ready backend API for a Concert Ticket Booking Platform, built with **NestJS** and **PostgreSQL**.

📄 **Detailed Design Document**: [Scope, Assumptions & Design Decisions](./docs/scope-and-assumptions.md)

## 🏗️ Architecture

Modular Monolith using NestJS with **Pure PostgreSQL** for strict ACID consistency during flash sale traffic.

```
┌────────────────────────────────────────────────────┐
│              API Gateway (NestJS + Express)         │
│  /api/v1/concerts      /api/v1/bookings             │
│  /api/v1/auth          /api/v1/operation/*          │
└──────────────┬──────────────────┬──────────────────┘
               │                  │
    ┌──────────▼──────┐  ┌────────▼──────────┐
    │  Customer APIs  │  │  Operator APIs    │
    │  (JWT-protected)│  │  (OPERATOR/ADMIN) │
    └──────────┬──────┘  └────────┬──────────┘
               │                  │
    ┌──────────▼──────────────────▼──────────┐
    │           Service Layer                 │
    │  BookingsService  VouchersService       │
    │  ConcertsService                        │
    └──────────────────┬─────────────────────┘
                       │
             ┌─────────▼─────────┐
             │    PostgreSQL     │
             │ (Single Source of │
             │  Truth & Locking) │
             └───────────────────┘
```

## ⚡ Concurrency & Flash Sale Strategy

To support peak traffic (**300–500 requests/minute**) without overselling tickets:

1. **Atomic PostgreSQL Update**: Ticket inventory reservation uses conditional atomic update inside a DB transaction:
   ```sql
   UPDATE ticket_categories 
   SET available_quantity = available_quantity - :quantity 
   WHERE id = :ticketCategoryId AND available_quantity >= :quantity;
   ```
   If available quantity is insufficient, PostgreSQL returns `affected_rows = 0`, triggering an immediate `409 Conflict` (Sold Out).
2. **Idempotency Key**: Endpoints accept `Idempotency-Key` header to safely handle client retries without duplicate bookings.
3. **Auto-Expiry Cron**: Background job (`@Cron`) runs every minute to release expired bookings (15 min window).

---

## ⚡ Quick Start

### Prerequisites

- Node.js >= 18
- Docker & Docker Compose (for PostgreSQL)
- npm

### 1. Clone & Install

```bash
git clone <repo-url>
cd concert-ticket-booking
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

### 3. Start PostgreSQL Database

```bash
docker-compose up -d
```

### 4. Setup Database & Seed Data

```bash
# Run migrations
npx prisma migrate dev --name init

# Seed demo data
npm run db:seed
```

### 5. Start the Server

```bash
# Development (with hot reload)
npm run start:dev

# Production
npm run start:prod
```

Server runs on: `http://localhost:3000`

📚 **Swagger UI**: `http://localhost:3000/api/docs`

---

## 🧪 Running Tests

```bash
# Unit tests
npm run test

# Unit tests with coverage
npm run test:cov
```

---

## 📡 API Overview

### Customer APIs

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | `/api/v1/auth/register` | Register new customer | Public |
| POST | `/api/v1/auth/login` | Login, get JWT token | Public |
| GET | `/api/v1/concerts` | List published concerts | Public |
| GET | `/api/v1/concerts/:id` | Concert details & ticket categories | Public |
| POST | `/api/v1/bookings` | Reserve tickets (Idempotency supported) | JWT |
| GET | `/api/v1/bookings` | My bookings | JWT |
| GET | `/api/v1/bookings/:id` | Booking details | JWT |
| POST | `/api/v1/bookings/:id/pay` | Simulate payment | JWT |
| PATCH | `/api/v1/bookings/:id/cancel` | Cancel booking | JWT |

### Operator APIs (require OPERATOR or ADMIN role)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/operation/dashboard/stats` | Dashboard stats (revenue, bookings, inventory) |
| GET | `/api/v1/operation/concerts` | List all concerts |
| POST | `/api/v1/operation/concerts` | Create concert |
| PUT | `/api/v1/operation/concerts/:id` | Update concert |
| PATCH | `/api/v1/operation/concerts/:id/publish` | Publish concert |
| POST | `/api/v1/operation/concerts/:id/ticket-categories` | Add ticket category |
| GET | `/api/v1/operation/bookings` | List all bookings |
| GET | `/api/v1/operation/bookings/:id` | Booking details |
| PATCH | `/api/v1/operation/bookings/:id/status` | Update booking status |
| GET | `/api/v1/operation/vouchers` | List vouchers |
| POST | `/api/v1/operation/vouchers` | Create voucher |

---

## 🔑 Test Credentials (after seeding)

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@concert.io | Admin@123 |
| Operator | operator@concert.io | Operator@123 |
| Customer | customer@example.com | Customer@123 |

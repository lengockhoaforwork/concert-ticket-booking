# Scope, Assumptions & Engineering Decisions

> **Project**: Concert Ticket Booking Platform — Backend Core & Operation Dashboard  
> **Author**: Le Ngoc Khoa 

---

## 1. Executive Summary

This document details the **scope boundaries**, **business & technical assumptions**, **implemented features**, **deliberate limitations (what has NOT been done)**, and the **backend design reasoning** behind the Concert Ticket Booking Platform.

---

## 2. Business & System Assumptions (Giả định hệ thống)

### 2.1 Booking Lifecycle States (4 Trạng thái Đơn hàng)
We assume a 4-state lifecycle model for ticket bookings:
1. `PENDING_PAYMENT`: Ticket reservation created, inventory held temporarily (expires after 15 minutes).
2. `PAID`: Payment successfully processed/simulated, reservation permanently confirmed.
3. `CANCELLED`: Order cancelled by customer or operator; reserved inventory immediately restored.
4. `EXPIRED`: Order exceeded 15-minute payment window without payment; automatically released by background job.

### 2.2 Ticket Inventory Model (Mô hình Hạng vé)
* Tickets are sold by **Categories** (`SVIP`, `VIP`, `Standard`, `Economy`) rather than individual Seat Maps (Row/Column selection).
* Pricing and available quantities are bounded per Category per Concert.

### 2.3 Payment Handling (Giả lập Thanh toán)
* Payment gateway integrations (e.g. VNPay, MoMo, Stripe) are out of assignment scope.
* Payment is simulated via a dedicated API endpoint (`POST /api/v1/bookings/:id/pay`), updating state to `PAID` with transaction timestamping.

### 2.4 Promotion & Voucher Model
* Vouchers support **Percentage Discount** (e.g. 20% off) or **Fixed Amount Discount** (e.g. 500,000 VND off).
* Each voucher has constraints: `minOrderAmount`, `maxUses`, `validFrom`, `validUntil`, and active flag.
* Each customer (`userId`) can use a specific voucher code **at most once**.

---

## 3. What Has Been Done (Những gì ĐÃ HOÀN THÀNH)

### 3.1 Core Architecture & Infrastructure
 **Modular Monolith Architecture** using NestJS + TypeScript for clean separation of concerns without microservice overhead.
 **Database & ORM**: PostgreSQL 16 + Prisma ORM 7 (`@prisma/adapter-pg`) with schema migrations (`20260814195856_init`).
 **Database Seeding**: Automated script (`npm run db:seed`) creating demo Admin, Operator, Customer, Concerts, Categories, and Vouchers.
 **Docker Compose**: Containerized PostgreSQL setup (`docker-compose.yml`).

### 3.2 Customer-Facing APIs (`/api/v1/customer/*`)
 **Authentication**: Registration & Login returning signed JWT access tokens (`POST /auth/register`, `POST /auth/login`).
 **Concert Browsing**: List published concerts & view detail with real-time ticket availability (`GET /concerts`, `GET /concerts/:id`).
 **Ticket Reservation**: Reserve tickets with **Idempotency Key** protection & PostgreSQL atomic inventory deduction (`POST /bookings`).
 **Voucher Application**: Automatic discount calculation & double-use prevention during reservation (`voucherCode` option).
 **Booking Tracking**: View personal order history & detailed status (`GET /bookings`, `GET /bookings/:id`).
 **Payment Simulation**: Confirm reservation (`POST /bookings/:id/pay`).
 **Order Cancellation**: Self-service cancellation releasing ticket inventory (`PATCH /bookings/:id/cancel`).

### 3.3 Internal Operation Dashboard APIs (`/api/v1/operation/*`)
 **Role-Based Authorization**: RBAC Guards restricting access to `OPERATOR` and `ADMIN` roles.
 **Dashboard Analytics**: Real-time stats for total revenue, booking status distribution, ticket sales, and per-concert inventory (`GET /operation/dashboard/stats`).
 **Concert Lifecycle Management**: Create draft concerts, add ticket categories, and publish concerts (`POST /operation/concerts`, `POST /operation/concerts/:id/ticket-categories`, `PATCH /operation/concerts/:id/publish`).
 **Booking Monitoring & Overrides**: List/filter all bookings (status, concert, suspicious flag) & manual status overrides (`GET /operation/bookings`, `PATCH /operation/bookings/:id/status`).
 **Voucher Campaign Management**: List campaigns & create new promotional vouchers (`GET /operation/vouchers`, `POST /operation/vouchers`).

### 3.4 Concurrency & Reliability Mechanism (Flash Sale Protection)
 **Zero Overselling Guarantee**: PostgreSQL conditional atomic update:
  `UPDATE ticket_categories SET available_quantity = available_quantity - :qty WHERE id = :id AND available_quantity >= :qty`.
 **Retry Safety (Idempotency)**: `Idempotency-Key` header handling prevents duplicate orders upon network retries.
 **Automated Order Expiry**: `@Cron` background job running every minute to release unpaid reservations older than 15 minutes.

### 3.5 Quality Assurance & Testing
 **Unit Testing**: 29 automated tests across 4 test suites (`npm test`) covering edge cases, overselling, vouchers, and state transitions.
 **OpenAPI / Swagger UI**: Full interactive API documentation at `/api/docs`.
 **Postman Collection**: Pre-configured Postman collection with auto-token scripting (`postman/concert-booking.postman_collection.json`).

---

## 4. What Has NOT Been Done / Limitations (Những gì CHƯA LÀM & Hạn chế)

The following items were intentionally excluded to focus on core backend design, consistency, and high-value business requirements:

| Excluded Feature | Reason / Justification |
|---|---|
| **Real Payment Gateway Integration** | Outside scope. Simulated via `/bookings/:id/pay` endpoint to validate business state transitions. |
| **Seat Map / Seat Selection** | Simplified to category-based quantity booking (`VIP`, `Standard`) to reduce spatial complexity while focusing on concurrency. |
| **Voucher Update & Delete APIs** | Vouchers are append-only / create-only. Deleting active vouchers creates transactional inconsistencies with already issued bookings. |
| **Email & SMS Notifications** | Notification services (SendGrid/Twilio) add external dependency overhead without testing backend core logic. |
| **Frontend UI App** | Assignment focuses strictly on Backend Architecture & API engineering. API documentation (Swagger + Postman) provided instead. |
| **Distributed Cache (Redis)** | Evaluated and determined redundant for 300–500 req/min traffic scale. Pure PostgreSQL atomic locking achieves 100% ACID safety with lower operational risk. |
| **API Rate Limiting** | Noted as a production deployment concern (e.g. via NGINX or Cloudflare WAF); omitted from local application layer. |

---

## 5. Backend Reasoning & Architecture Decisions (Tư duy Thiết kế)

### 5.1 Why Modular Monolith Over Microservices?
For expected traffic of **300–500 booking requests/minute** (~5–8 req/second):
* **Microservices** add network latency, distributed transaction overhead (Saga pattern/2PC), and deployment complexity.
* **Modular Monolith** in NestJS provides clean module boundaries (`Auth`, `Concerts`, `Bookings`, `Vouchers`, `Operation`). Code is easily extractable into microservices in the future if traffic scales 100x.

### 5.2 Why Pure PostgreSQL Atomic Locking Over Redis?
* At 5–8 requests/second, PostgreSQL handles row-level locking in under **2-5ms** per transaction.
* Eliminates **dual-state synchronization risk** (where Redis cache and PostgreSQL DB get out of sync during failures).
* **Single Source of Truth**: Guaranteed ACID consistency for inventory, booking creation, and voucher recording in a single database transaction.

### 5.3 How Failure Scenarios Are Handled
1. **Network Retries**: Client sends same `Idempotency-Key` ➔ System returns existing booking response without re-deducting inventory.
2. **Unpaid Orders**: 15-minute expiration timer managed by periodic cron ➔ Inventory automatically returned to pool.
3. **Concurrent Flash Sale**: 500 requests hit same ticket category ➔ PostgreSQL serializes atomic updates; exact available quantity sold, remaining requests receive clean `409 Conflict` (Sold Out).
# System Architecture

## 1. Architecture Style

The system follows a modular monolith architecture using NestJS.

The application is divided into business-oriented modules while sharing a single PostgreSQL database.

This approach was chosen because the current scope does not justify the operational complexity of microservices.

## 2. Technology Stack

- NestJS
- TypeScript
- PostgreSQL (via Prisma ORM 7 + `@prisma/adapter-pg`)
- JWT
- Swagger
- Jest

## 3. Booking Consistency & Flash Sale Strategy

Booking creation is executed inside a PostgreSQL database transaction (`$transaction`).

Inventory reservation uses an **Atomic Conditional Update** in PostgreSQL:

```sql
UPDATE ticket_categories 
SET available_quantity = available_quantity - :quantity 
WHERE id = :ticketCategoryId AND available_quantity >= :quantity;
```

PostgreSQL is the single source of truth for ticket inventory.

The system guarantees that successful reservations cannot exceed available inventory, completely preventing overselling.

## 4. Booking Expiration

Pending bookings expire after 15 minutes.

A scheduled background job (`@Cron`) periodically finds expired bookings and releases their reserved inventory.
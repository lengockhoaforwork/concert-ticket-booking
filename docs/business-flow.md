# Business Flow

## 1. Customer Flow

### 1.1 Browse Concert
1. Customer requests published concerts.
2. System returns concerts with `PUBLISHED` status and available ticket quantities.

### 1.2 Create Booking
1. Customer selects a ticket category and quantity.
2. Customer optionally provides a voucher code and `Idempotency-Key` header.
3. System validates customer, concert, and ticket category.
4. System checks and deducts ticket availability atomically in PostgreSQL.
5. System validates voucher if provided.
6. System calculates total amount and creates a booking record in `PENDING_PAYMENT` status.
7. Booking receives a 15-minute expiration timestamp.

### 1.3 Payment
1. Customer submits payment for pending booking.
2. System validates booking status and expiration.
3. Booking status changes from `PENDING_PAYMENT` to `PAID`.

### 1.4 Cancellation & Expiration
1. On cancellation or automatic expiration, booking status changes to `CANCELLED` / `EXPIRED`.
2. Reserved inventory is incremented back in PostgreSQL atomically.
import { Module } from '@nestjs/common';
import {
  OperationConcertsController,
  OperationBookingsController,
  OperationVouchersController,
  OperationDashboardController,
} from './operation.controller';
import { ConcertsModule } from '../concerts/concerts.module';
import { BookingsModule } from '../bookings/bookings.module';
import { VouchersModule } from '../vouchers/vouchers.module';

@Module({
  imports: [ConcertsModule, BookingsModule, VouchersModule],
  controllers: [
    OperationConcertsController,
    OperationBookingsController,
    OperationVouchersController,
    OperationDashboardController,
  ],
})
export class OperationModule {}

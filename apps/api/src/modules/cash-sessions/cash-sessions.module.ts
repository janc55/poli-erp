import { Module } from '@nestjs/common';
import { CashSessionsController } from './cash-sessions.controller';
import { CashSessionsService } from './cash-sessions.service';
import { CashVouchersController } from './cash-vouchers.controller';
import { CashVouchersService } from './cash-vouchers.service';
import { AccountingModule } from '../accounting/accounting.module';

@Module({
  imports: [AccountingModule],
  controllers: [CashSessionsController, CashVouchersController],
  providers: [CashSessionsService, CashVouchersService],
  exports: [CashSessionsService, CashVouchersService],
})
export class CashSessionsModule {}

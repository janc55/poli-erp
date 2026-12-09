import { Module } from '@nestjs/common';
import { AccountingController } from './accounting.controller';
import { AccountingService } from './accounting.service';
import { JournalEntriesController } from './journal-entries.controller';
import { JournalEntriesService } from './journal-entries.service';
import { AccountingPostingService } from './posting.service';
import { ReceivablesController, PayablesController } from './receivables-payables.controller';
import {
  PayablesService,
  ReceivablesService,
} from './receivables-payables.service';
import { BankAccountsController } from './bank-accounts.controller';
import { BankAccountsService } from './bank-accounts.service';
import { AccountingReportsController } from './reports.controller';
import { AccountingReportsService } from './reports.service';
import { AccountingExportService } from './export.service';

@Module({
  controllers: [
    AccountingController,
    JournalEntriesController,
    ReceivablesController,
    PayablesController,
    BankAccountsController,
    AccountingReportsController,
  ],
  providers: [
    AccountingService,
    JournalEntriesService,
    AccountingPostingService,
    ReceivablesService,
    PayablesService,
    BankAccountsService,
    AccountingReportsService,
    AccountingExportService,
  ],
  exports: [
    AccountingService,
    JournalEntriesService,
    AccountingPostingService,
    ReceivablesService,
    PayablesService,
    BankAccountsService,
    AccountingReportsService,
    AccountingExportService,
  ],
})
export class AccountingModule {}

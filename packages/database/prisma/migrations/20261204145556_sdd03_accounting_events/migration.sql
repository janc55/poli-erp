-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccountingEventCode" ADD VALUE 'CASH_VOUCHER_REFUND';
ALTER TYPE "AccountingEventCode" ADD VALUE 'RECEIVABLE_PAYMENT_CASH';
ALTER TYPE "AccountingEventCode" ADD VALUE 'RECEIVABLE_PAYMENT_BANK';
ALTER TYPE "AccountingEventCode" ADD VALUE 'PAYABLE_PAYMENT_CASH';
ALTER TYPE "AccountingEventCode" ADD VALUE 'PAYABLE_PAYMENT_BANK';

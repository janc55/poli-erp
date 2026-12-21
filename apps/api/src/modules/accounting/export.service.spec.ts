import { AccountingExportService } from './export.service';
import { AccountingReportsService } from './reports.service';
import { PdfService } from '../../shared/pdf/pdf.service';

const trialBalanceData = {
  start: new Date('2026-01-01T00:00:00.000Z'),
  end: new Date('2026-12-31T00:00:00.000Z'),
  rows: [
    {
      accountId: 'account-1',
      code: '1.1.01.001',
      name: 'Caja',
      type: 'ASSET',
      debit: '100',
      credit: '0',
      balanceDebit: '100',
      balanceCredit: '0',
    },
  ],
  tree: [],
  totals: {
    debit: '100',
    credit: '100',
    balanceDebit: '100',
    balanceCredit: '100',
  },
  balanced: true,
};

const mockReports = {
  trialBalance: jest.fn().mockResolvedValue({ success: true, data: trialBalanceData }),
  generalLedger: jest.fn(),
  incomeStatement: jest.fn(),
  balanceSheet: jest.fn(),
};

const mockPdf = {
  accountingReportPdf: jest.fn().mockResolvedValue(Buffer.from('pdf')),
};

const mockPrisma = {};

describe('AccountingExportService', () => {
  let service: AccountingExportService;

  beforeEach(() => {
    service = new AccountingExportService(
      mockReports as unknown as AccountingReportsService,
      mockPdf as unknown as PdfService,
      mockPrisma as never,
    );
    jest.clearAllMocks();
  });

  it('exporta el balance de sumas y saldos a XLSX', async () => {
    const result = await service.export('clinic-1', {
      type: 'trial-balance',
      format: 'xlsx',
      start: '2026-01-01',
      end: '2026-12-31',
    });

    expect(result.filename).toMatch(/balance-de-sumas-y-saldos.*\.xlsx$/);
    expect(result.contentType).toContain('spreadsheetml');
    expect(result.buffer.subarray(0, 2).toString()).toBe('PK');
    expect(mockReports.trialBalance).toHaveBeenCalledWith('clinic-1', {
      start: '2026-01-01',
      end: '2026-12-31',
      costCenterId: undefined,
    });
  });

  it('exporta el balance de sumas y saldos a PDF', async () => {
    const result = await service.export('clinic-1', {
      type: 'trial-balance',
      format: 'pdf',
      start: '2026-01-01',
      end: '2026-12-31',
    });

    expect(result.filename).toMatch(/\.pdf$/);
    expect(result.contentType).toBe('application/pdf');
    expect(result.buffer.toString()).toBe('pdf');
    expect(mockPdf.accountingReportPdf).toHaveBeenCalled();
  });

  it('exige accountId para exportar el libro mayor', async () => {
    await expect(
      service.export('clinic-1', {
        type: 'general-ledger',
        format: 'xlsx',
      }),
    ).rejects.toThrow('accountId');
  });
});

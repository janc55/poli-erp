export type Amount = number | string;

export interface Account {
  id: string;
  code: string;
  name: string;
  level: number;
  type: string;
  normalBalance: string;
  allowMovements: boolean;
  isSystem: boolean;
  isActive: boolean;
  parentId: string | null;
  children?: Account[];
}

export interface CostCenter {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface FiscalPeriod {
  id: string;
  month: number;
  name: string;
  startDate: string;
  endDate: string;
  status: 'OPEN' | 'CLOSED' | 'LOCKED';
}

export interface FiscalYear {
  id: string;
  year: number;
  name: string;
  periods: FiscalPeriod[];
}

export interface Mapping {
  id: string;
  eventCode: string;
  description: string;
  isActive: boolean;
  debitAccountId: string;
  creditAccountId: string;
  debitAccount?: { id: string; code: string; name: string };
  creditAccount?: { id: string; code: string; name: string };
}

export interface JournalLine {
  id?: string;
  lineNumber?: number;
  accountId: string;
  costCenterId?: string | null;
  description?: string | null;
  debit: Amount;
  credit: Amount;
  account?: { id: string; code: string; name: string };
  costCenter?: { id: string; code: string; name: string } | null;
}

export interface JournalEntry {
  id: string;
  entryNumber: string;
  category: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  entryDate: string;
  description: string;
  reference?: string | null;
  status: 'DRAFT' | 'POSTED' | 'REVERSED';
  totalDebit: Amount;
  totalCredit: Amount;
  reversedEntryId?: string | null;
  reversedEntry?: { id: string; entryNumber: string } | null;
  fiscalPeriod?: { id: string; name: string; status: string };
  createdBy?: { firstName: string; lastName: string };
  lines: JournalLine[];
}

export interface JournalEntryMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface LedgerRow {
  id: string;
  lineNumber: number;
  date: string;
  entryId: string;
  entryNumber: string;
  category: string;
  description?: string | null;
  reference?: string | null;
  costCenter?: { id: string; code: string; name: string } | null;
  debit: Amount;
  credit: Amount;
  balance: Amount;
}

export interface GeneralLedger {
  account: Account;
  start: string;
  end: string;
  openingBalance: Amount;
  rows: LedgerRow[];
  totalDebit: Amount;
  totalCredit: Amount;
  closingBalance: Amount;
}

export interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  type: string;
  debit: Amount;
  credit: Amount;
  balanceDebit: Amount;
  balanceCredit: Amount;
}

export interface TrialBalanceNode {
  id: string;
  code: string;
  name: string;
  type: string;
  level: number;
  debit: Amount;
  credit: Amount;
  balanceDebit: Amount;
  balanceCredit: Amount;
  children: TrialBalanceNode[];
}

export interface TrialBalance {
  start: string;
  end: string;
  rows: TrialBalanceRow[];
  tree: TrialBalanceNode[];
  totals: {
    debit: Amount;
    credit: Amount;
    balanceDebit: Amount;
    balanceCredit: Amount;
  };
  balanced: boolean;
}

export interface StatementRow {
  accountId: string;
  code: string;
  name: string;
  type: string;
  amount: Amount;
}

export interface IncomeStatement {
  start: string;
  end: string;
  sections: Array<{
    key: string;
    label: string;
    rows: StatementRow[];
    total: Amount;
  }>;
  totals: {
    revenue: Amount;
    cost: Amount;
    expense: Amount;
    grossProfit: Amount;
    netIncome: Amount;
  };
}

export interface BalanceSheet {
  asOf: string;
  sections: Array<{
    key: string;
    label: string;
    rows: StatementRow[];
    total: Amount;
  }>;
  currentResult: Amount;
  totals: {
    assets: Amount;
    liabilities: Amount;
    equity: Amount;
    liabilitiesAndEquity: Amount;
  };
  balanced: boolean;
}

export interface AccountingSummary {
  start: string;
  end: string;
  revenue: Amount;
  cost: Amount;
  expense: Amount;
  netIncome: Amount;
  cash: Amount;
  bank: Amount;
  receivables: { count: number; balance: Amount; overdue: Amount };
  payables: { count: number; balance: Amount; overdue: Amount };
  fiscalYear:
    | (FiscalYear & { periods: FiscalPeriod[] })
    | null;
  balanceSheetBalanced: boolean;
}

export interface Receivable {
  id: string;
  documentNumber: string;
  issueDate: string;
  dueDate: string;
  originalAmount: Amount;
  paidAmount: Amount;
  balance: Amount;
  status: string;
  patient?: { id: string; firstName: string; lastName: string } | null;
  insuranceProvider?: { id: string; name: string } | null;
}

export interface Payable {
  id: string;
  documentNumber: string;
  issueDate: string;
  dueDate: string;
  originalAmount: Amount;
  paidAmount: Amount;
  balance: Amount;
  status: string;
  supplier?: { id: string; name: string } | null;
  doctor?: { id: string; firstName: string; lastName: string } | null;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  currency: string;
  currentBalance: Amount;
  isActive: boolean;
  account?: { id: string; code: string; name: string };
  reconciliations?: Array<{
    id: string;
    periodEnd: string;
    statementBalance: Amount;
    bookBalance: Amount;
    difference: Amount;
  }>;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  currency: string;
  currentBalance: Amount;
  isActive: boolean;
  account?: { id: string; code: string; name: string };
  reconciliations?: Array<{
    id: string;
    periodEnd: string;
    statementBalance: Amount;
    bookBalance: Amount;
    difference: Amount;
  }>;
}

export interface ClosingPreview {
  fiscalYear: {
    id: string;
    year: number;
    name: string;
    startDate: string;
    endDate: string;
    isClosed: boolean;
  };
  periods: { total: number; open: number; closed: number; locked: number };
  result: {
    revenue: Amount;
    cost: Amount;
    expense: Amount;
    netIncome: Amount;
  };
  accounts: Array<{
    id: string;
    code: string;
    name: string;
    type: string;
    balance: Amount;
  }>;
  draftEntries: number;
  closingEntry: {
    id: string;
    entryNumber: string;
    entryDate: string;
    description: string;
    status: string;
    totalDebit: Amount;
    totalCredit: Amount;
  } | null;
  canClose: boolean;
  blockers: string[];
}

'use client';

import { useState } from 'react';
import { Tabs } from '@/components/ui/tabs';
import { OverviewTab } from '@/components/accounting/overview-tab';
import { JournalTab } from '@/components/accounting/journal-tab';
import { LedgerTab } from '@/components/accounting/ledger-tab';
import { AccountsTab } from '@/components/accounting/accounts-tab';
import { StatementsTab } from '@/components/accounting/statements-tab';
import { FinanceTab } from '@/components/accounting/finance-tab';

const TABS = [
  { key: 'overview', label: 'Resumen y períodos' },
  { key: 'journal', label: 'Libro Diario' },
  { key: 'ledger', label: 'Libro Mayor' },
  { key: 'accounts', label: 'Plan y mapeo' },
  { key: 'statements', label: 'Estados financieros' },
  { key: 'finance', label: 'CxC / CxP / Bancos' },
];

export default function AccountingPage() {
  const [tab, setTab] = useState('overview');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Contabilidad</h1>
        <p className="mt-1 text-sm text-slate-500">
          Partida doble, libros, estados financieros y control de cobros/pagos.
        </p>
      </div>

      <Tabs items={TABS} value={tab} onChange={setTab} />

      {tab === 'overview' ? <OverviewTab /> : null}
      {tab === 'journal' ? <JournalTab /> : null}
      {tab === 'ledger' ? <LedgerTab /> : null}
      {tab === 'accounts' ? <AccountsTab /> : null}
      {tab === 'statements' ? <StatementsTab /> : null}
      {tab === 'finance' ? <FinanceTab /> : null}
    </div>
  );
}

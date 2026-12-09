'use client';

import { useEffect, useMemo, useState } from 'react';
import { Printer, ReceiptText } from 'lucide-react';
import { api, downloadFile } from '@/lib/api/client';
import { formatCurrency, PAYMENT_METHOD_LABELS } from '@/lib/format';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';

export interface ChargeableOrder {
  id: string;
  orderNumber: string;
  balance: number | string;
  patient?: { firstName: string; lastName: string } | null;
}

interface ReceiptResult {
  id: string;
  receiptNumber: string;
  changeAmount?: number | string | null;
  amount: number | string;
}

const METHODS = ['CASH', 'CARD', 'TRANSFER', 'QR', 'INSURANCE', 'MIXED'] as const;
const MIXED_METHODS = ['CASH', 'QR', 'CARD', 'TRANSFER'] as const;

export function ChargeModal({
  order,
  onClose,
  onCharged,
}: {
  order: ChargeableOrder | null;
  onClose: () => void;
  onCharged: (receipt: ReceiptResult) => void;
}) {
  const balance = order ? Number(order.balance) : 0;
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]>('CASH');
  const [received, setReceived] = useState('');
  const [reference, setReference] = useState('');
  const [concept, setConcept] = useState('');
  const [mixed, setMixed] = useState<Record<string, string>>({
    CASH: '',
    QR: '',
    CARD: '',
    TRANSFER: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<ReceiptResult | null>(null);

  useEffect(() => {
    if (!order) return;
    setAmount(balance > 0 ? String(balance) : '');
    setMethod('CASH');
    setReceived('');
    setReference('');
    setConcept('');
    setMixed({ CASH: '', QR: '', CARD: '', TRANSFER: '' });
    setError('');
    setReceipt(null);
  }, [order, balance]);

  const numericAmount = Number.parseFloat(amount) || 0;
  const mixedTotal = useMemo(
    () =>
      MIXED_METHODS.reduce(
        (sum, key) => sum + (Number.parseFloat(mixed[key] ?? '') || 0),
        0,
      ),
    [mixed],
  );
  const mixedCash = Number.parseFloat(mixed.CASH ?? '') || 0;
  const cashRequired =
    method === 'CASH'
      ? numericAmount
      : method === 'MIXED'
        ? mixedCash
        : 0;
  const change = Math.max(0, (Number.parseFloat(received) || 0) - cashRequired);

  if (!order) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');

    if (numericAmount <= 0) {
      setError('El monto debe ser mayor a cero.');
      return;
    }
    if (numericAmount > balance + 0.001) {
      setError('El monto supera el saldo de la orden.');
      return;
    }

    const paymentDetails =
      method === 'MIXED'
        ? MIXED_METHODS.map((key) => ({
            method: key,
            amount: Number.parseFloat(mixed[key] ?? '') || 0,
          })).filter((detail) => detail.amount > 0)
        : undefined;

    if (method === 'MIXED') {
      if (!paymentDetails || paymentDetails.length === 0) {
        setError('Agrega al menos un método en el desglose.');
        return;
      }
      if (Math.abs(mixedTotal - numericAmount) > 0.001) {
        setError('La suma del desglose debe coincidir con el monto.');
        return;
      }
    }

    setSaving(true);
    try {
      const response = await api.receipts.create({
        serviceOrderId: order!.id,
        amount: numericAmount,
        method,
        ...(received !== '' && { receivedAmount: Number.parseFloat(received) }),
        ...(reference && { reference }),
        ...(concept && { concept }),
        ...(paymentDetails && { paymentDetails }),
      });
      const created = response.data as ReceiptResult;
      setReceipt(created);
      onCharged(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo emitir el recibo');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Cobrar ${order.orderNumber}`} size="lg">
      {receipt ? (
        <div className="space-y-4">
          <Alert tone="success">
            Recibo <span className="font-semibold">{receipt.receiptNumber}</span> emitido por{' '}
            {formatCurrency(receipt.amount)}.
            {receipt.changeAmount !== null && receipt.changeAmount !== undefined
              ? ` Cambio: ${formatCurrency(receipt.changeAmount)}.`
              : ''}
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                void downloadFile(
                  `/receipts/${receipt.id}/pdf?format=a4`,
                  `${receipt.receiptNumber}-a4.pdf`,
                )
              }
            >
              <Printer className="h-4 w-4" /> Imprimir A4
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                void downloadFile(
                  `/receipts/${receipt.id}/pdf?format=ticket80`,
                  `${receipt.receiptNumber}-80mm.pdf`,
                )
              }
            >
              <ReceiptText className="h-4 w-4" /> Ticket 80 mm
            </Button>
            <Button onClick={onClose} className="ml-auto">
              Cerrar
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <p className="text-xs text-slate-500">
              {order.patient
                ? `${order.patient.firstName} ${order.patient.lastName}`
                : 'Paciente'}
            </p>
            <p className="text-xs text-slate-500">Saldo pendiente</p>
            <p className="text-2xl font-bold text-slate-900">{formatCurrency(balance)}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Monto a cobrar</span>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                max={balance}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Método</span>
              <Select
                value={method}
                onChange={(event) =>
                  setMethod(event.target.value as (typeof METHODS)[number])
                }
              >
                {METHODS.map((item) => (
                  <option key={item} value={item}>
                    {PAYMENT_METHOD_LABELS[item] ?? item}
                  </option>
                ))}
              </Select>
            </label>
          </div>

          {method === 'MIXED' ? (
            <div className="space-y-2 rounded-lg border border-slate-200 p-3">
              <p className="text-sm font-medium text-slate-700">Desglose del pago</p>
              {MIXED_METHODS.map((key) => (
                <div key={key} className="flex items-center gap-3">
                  <span className="w-32 text-sm text-slate-600">
                    {PAYMENT_METHOD_LABELS[key]}
                  </span>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={mixed[key]}
                    onChange={(event) =>
                      setMixed((current) => ({ ...current, [key]: event.target.value }))
                    }
                  />
                </div>
              ))}
              <p
                className={
                  Math.abs(mixedTotal - numericAmount) > 0.001
                    ? 'text-xs font-medium text-red-600'
                    : 'text-xs font-medium text-green-700'
                }
              >
                Suma: {formatCurrency(mixedTotal)} / {formatCurrency(numericAmount)}
              </p>
            </div>
          ) : null}

          {cashRequired > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">
                  Efectivo recibido (opcional)
                </span>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={received}
                  onChange={(event) => setReceived(event.target.value)}
                />
              </label>
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <p className="text-xs text-slate-500">Cambio</p>
                <p className="text-lg font-semibold text-slate-900">
                  {formatCurrency(change)}
                </p>
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Referencia (opcional)
              </span>
              <Input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Nro. operación / voucher"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Concepto (opcional)
              </span>
              <Input
                value={concept}
                onChange={(event) => setConcept(event.target.value)}
                placeholder={`Cobro de orden ${order.orderNumber}`}
              />
            </label>
          </div>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              <ReceiptText className="h-4 w-4" />
              {saving ? 'Emitiendo…' : 'Emitir recibo'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FlaskConical,
  Save,
  Syringe,
} from 'lucide-react';
import { api, downloadFile } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/format';
import {
  LAB_FLAG_LABELS,
  LAB_ITEM_STATUS_LABELS,
  LAB_PRIORITY_LABELS,
  LAB_SOURCE_LABELS,
  LAB_STATUS_LABELS,
  LabAnalyte,
  LabOrder,
  LabOrderItem,
  fullName,
  labFlagColor,
  labOrderPatientName,
  labPaymentInfo,
  labStatusColor,
} from '@/lib/lab';
import {
  LAB_CANCEL_ROLES,
  LAB_DELIVER_ROLES,
  LAB_PROCESS_ROLES,
  LAB_REQUEST_ROLES,
  hasAnyRole,
} from '@/lib/roles';

interface DraftState {
  values: Record<string, string>;
  notes: string;
}

function resultValue(result?: {
  valueNumeric?: string | number | null;
  valueText?: string | null;
}) {
  if (!result) return '';
  if (result.valueText !== null && result.valueText !== undefined) {
    return result.valueText;
  }
  if (result.valueNumeric !== null && result.valueNumeric !== undefined) {
    return String(result.valueNumeric);
  }
  return '';
}

function InfoRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-800">{children}</dd>
    </div>
  );
}

function emptyDraft(): DraftState {
  return { values: {}, notes: '' };
}

export default function LabOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { user } = useAuth();
  const role = user?.role ?? '';
  const canProcess = hasAnyRole(role, LAB_PROCESS_ROLES);
  const canRequest = hasAnyRole(role, LAB_REQUEST_ROLES);
  const canCancel = hasAnyRole(role, LAB_CANCEL_ROLES);
  const canDeliver = hasAnyRole(role, LAB_DELIVER_ROLES);
  const canViewClinical = ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'LAB'].includes(
    role,
  );
  const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);

  const [order, setOrder] = useState<LabOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [collectOpen, setCollectOpen] = useState(false);
  const [collectNotes, setCollectNotes] = useState('');
  const [authorizeUnpaid, setAuthorizeUnpaid] = useState(false);
  const [authorizationReason, setAuthorizationReason] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [correctingItemId, setCorrectingItemId] = useState<string | null>(null);
  const [correctionReason, setCorrectionReason] = useState('');

  const applyOrder = useCallback((next: LabOrder) => {
    setOrder(next);
    const nextDrafts: Record<string, DraftState> = {};
    for (const item of next.items) {
      const values: Record<string, string> = {};
      for (const result of item.results ?? []) {
        values[result.analyteId] = resultValue(result);
      }
      nextDrafts[item.id] = { values, notes: item.resultNotes ?? '' };
    }
    setDrafts(nextDrafts);
  }, []);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.lab.get(id);
      applyOrder(response.data as unknown as LabOrder);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cargar la orden',
      );
    } finally {
      setLoading(false);
    }
  }, [applyOrder, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const payment = order ? labPaymentInfo(order) : null;

  const canCollect = Boolean(
    order &&
      canProcess &&
      order.status === 'REQUESTED' &&
      (payment?.canCollect || isAdmin),
  );

  const allEntered = useMemo(
    () =>
      Boolean(
        order &&
          order.items.length > 0 &&
          order.items.every((item) => item.status === 'ENTERED'),
      ),
    [order],
  );

  async function collect() {
    if (!order) return;
    setActionLoading(true);
    setError('');
    try {
      const response = await api.lab.collect(order.id, {
        notes: collectNotes.trim() || undefined,
        authorizeUnpaid: isAdmin && authorizeUnpaid ? true : undefined,
        authorizationReason:
          isAdmin && authorizeUnpaid
            ? authorizationReason.trim() || undefined
            : undefined,
      });
      applyOrder(response.data as unknown as LabOrder);
      setCollectOpen(false);
      setCollectNotes('');
      setAuthorizeUnpaid(false);
      setAuthorizationReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo tomar la muestra');
    } finally {
      setActionLoading(false);
    }
  }

  function updateDraft(
    itemId: string,
    analyteId: string,
    value: string,
  ) {
    setDrafts((current) => ({
      ...current,
      [itemId]: {
        notes: current[itemId]?.notes ?? '',
        values: { ...(current[itemId]?.values ?? {}), [analyteId]: value },
      },
    }));
  }

  function updateDraftNotes(itemId: string, notes: string) {
    setDrafts((current) => ({
      ...current,
      [itemId]: {
        values: current[itemId]?.values ?? {},
        notes,
      },
    }));
  }

  function buildResultInputs(item: LabOrderItem) {
    const draft = drafts[item.id] ?? emptyDraft();
    const analytes = item.examType?.analytes ?? [];
    return analytes.map((analyte) => {
      const raw = (draft.values[analyte.id] ?? '').trim();
      if (analyte.valueType === 'NUMBER') {
        return {
          analyteId: analyte.id,
          valueNumeric: raw === '' ? undefined : Number(raw),
        };
      }
      return { analyteId: analyte.id, valueText: raw };
    });
  }

  async function saveItemResults(item: LabOrderItem) {
    if (!order) return;
    setActionLoading(true);
    setError('');
    try {
      const draft = drafts[item.id] ?? emptyDraft();
      const response = await api.lab.recordResults(order.id, {
        items: [
          {
            labOrderItemId: item.id,
            resultNotes: draft.notes.trim() || undefined,
            results: buildResultInputs(item),
          },
        ],
      });
      applyOrder(response.data as unknown as LabOrder);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron guardar los resultados',
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function saveCorrection(item: LabOrderItem) {
    if (!order) return;
    if (!correctionReason.trim()) {
      setError('Indique el motivo de la corrección');
      return;
    }
    setActionLoading(true);
    setError('');
    try {
      const draft = drafts[item.id] ?? emptyDraft();
      const response = await api.lab.correctResults(order.id, item.id, {
        reason: correctionReason.trim(),
        resultNotes: draft.notes.trim() || undefined,
        results: buildResultInputs(item),
      });
      applyOrder(response.data as unknown as LabOrder);
      setCorrectingItemId(null);
      setCorrectionReason('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo corregir el resultado',
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function validateItems(itemIds?: string[]) {
    if (!order) return;
    setActionLoading(true);
    setError('');
    try {
      const response = await api.lab.validate(order.id, itemIds ? { itemIds } : {});
      applyOrder(response.data as unknown as LabOrder);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron validar los resultados',
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function cancelOrder() {
    if (!order) return;
    if (!cancelReason.trim()) {
      setError('Indique el motivo de anulación');
      return;
    }
    setActionLoading(true);
    setError('');
    try {
      const response = await api.lab.cancel(order.id, cancelReason.trim());
      applyOrder(response.data as unknown as LabOrder);
      setCancelOpen(false);
      setCancelReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo anular la orden');
    } finally {
      setActionLoading(false);
    }
  }

  async function deliverOrder() {
    if (!order) return;
    setActionLoading(true);
    setError('');
    try {
      const response = await api.lab.deliver(order.id, 'PRINT');
      applyOrder(response.data as unknown as LabOrder);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo marcar la entrega',
      );
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-500">
        <FlaskConical className="mr-2 h-5 w-5 animate-pulse" /> Cargando orden...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="space-y-4">
        <Link
          href="/lab-orders"
          className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Volver a laboratorio
        </Link>
        <Alert tone="error">{error || 'Orden de laboratorio no encontrada'}</Alert>
      </div>
    );
  }

  const doctorLabel =
    fullName(order.doctor) ||
    [order.externalDoctorName, order.externalClinicName].filter(Boolean).join(' · ') ||
    'Sin médico';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/lab-orders"
            className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Volver a laboratorio
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">
              {order.orderNumber}
            </h1>
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-medium',
                labStatusColor(order.status),
              )}
            >
              {LAB_STATUS_LABELS[order.status] ?? order.status}
            </span>
            {order.priority === 'URGENT' ? (
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                Urgente
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {LAB_SOURCE_LABELS[order.source] ?? order.source} ·{' '}
            {LAB_PRIORITY_LABELS[order.priority] ?? order.priority} · Creada el{' '}
            {formatDate(order.createdAt, true)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() =>
              void downloadFile(
                `/lab-orders/${order.id}/pdf`,
                `${order.orderNumber}.pdf`,
              )
            }
          >
            <Download className="h-4 w-4" /> PDF
          </Button>
          {order.status === 'REQUESTED' && canProcess ? (
            <Button
              disabled={!canCollect || actionLoading}
              onClick={() => setCollectOpen(true)}
              title={
                !payment?.canCollect && !isAdmin
                  ? 'Registre un adelanto antes de tomar la muestra'
                  : undefined
              }
            >
              <Syringe className="h-4 w-4" /> Tomar muestra
            </Button>
          ) : null}
          {order.status === 'IN_PROGRESS' && canProcess && allEntered ? (
            <Button
              disabled={actionLoading}
              onClick={() => void validateItems()}
            >
              <ClipboardCheck className="h-4 w-4" /> Validar todo
            </Button>
          ) : null}
          {order.status === 'COMPLETED' &&
          canDeliver &&
          !order.deliveredAt ? (
            <Button
              variant="secondary"
              disabled={actionLoading}
              onClick={() => void deliverOrder()}
            >
              <CheckCircle2 className="h-4 w-4" /> Marcar entregado
            </Button>
          ) : null}
          {canCancel &&
          !['COMPLETED', 'CANCELLED'].includes(order.status) ? (
            <Button
              variant="danger"
              disabled={actionLoading}
              onClick={() => setCancelOpen(true)}
            >
              <Ban className="h-4 w-4" /> Anular
            </Button>
          ) : null}
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {order.status === 'REQUESTED' && canProcess && !payment?.canCollect && !isAdmin ? (
        <Alert tone="info">
          La orden está pendiente de pago. Recepción o caja debe registrar al
          menos un adelanto antes de tomar la muestra.
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="font-semibold text-slate-900">Paciente y origen</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <InfoRow label="Paciente">
              {order.patient ? (
                <Link
                  href={`/patients/${order.patient.id}`}
                  className="font-medium text-primary-700 hover:underline"
                >
                  {labOrderPatientName(order)}
                </Link>
              ) : (
                labOrderPatientName(order)
              )}
              <span className="block text-xs text-slate-500">
                CI: {order.patient?.dni ?? '—'}
              </span>
            </InfoRow>
            <InfoRow label="Médico / procedencia">{doctorLabel}</InfoRow>
            <InfoRow label="Solicitado por">
              {fullName(order.requestedBy) || '—'}
            </InfoRow>
            {order.externalOrderReference ? (
              <InfoRow label="Referencia externa">
                {order.externalOrderReference}
              </InfoRow>
            ) : null}
            <InfoRow label="Muestra tomada">
              {order.collectedAt
                ? `${formatDate(order.collectedAt, true)}${
                    order.collectedBy
                      ? ` · ${fullName(order.collectedBy)}`
                      : ''
                  }`
                : '—'}
            </InfoRow>
            {order.suppliesConsumedAt ? (
              <InfoRow label="Insumos descontados">
                {formatDate(order.suppliesConsumedAt, true)}
              </InfoRow>
            ) : null}
            <InfoRow label="Validación">
              {order.validatedAt
                ? `${formatDate(order.validatedAt, true)}${
                    order.validatedBy
                      ? ` · ${fullName(order.validatedBy)}`
                      : ''
                  }`
                : '—'}
            </InfoRow>
            {order.deliveredAt ? (
              <InfoRow label="Entrega de resultados">
                {formatDate(order.deliveredAt, true)}
                {order.deliveredBy ? ` · ${fullName(order.deliveredBy)}` : ''}
              </InfoRow>
            ) : null}
          </dl>
          {order.notes ? (
            <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <span className="font-medium">Notas:</span> {order.notes}
            </p>
          ) : null}
          {order.collectionNotes ? (
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <span className="font-medium">Observaciones de muestra:</span>{' '}
              {order.collectionNotes}
            </p>
          ) : null}
          {order.cancelReason ? (
            <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <span className="font-medium">Anulada:</span> {order.cancelReason}
            </p>
          ) : null}
          {order.medicalRecordId ? (
            <Link
              href={`/medical-records/${order.medicalRecordId}`}
              className="mt-3 inline-flex text-sm font-medium text-primary-600 hover:underline"
            >
              Ver historia clínica de origen
            </Link>
          ) : null}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Pago y facturación</h2>
          {payment ? (
            <>
              <span
                className={cn(
                  'mt-3 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium',
                  payment.className,
                )}
              >
                {payment.label}
              </span>
              {order.serviceOrder ? (
                <dl className="mt-4 space-y-3">
                  <InfoRow label="Orden de servicio">
                    <span className="font-mono">
                      {order.serviceOrder.orderNumber}
                    </span>
                  </InfoRow>
                  <InfoRow label="Total / paciente paga">
                    Bs {Number(order.serviceOrder.patientPayable ?? 0).toFixed(2)}
                  </InfoRow>
                  <InfoRow label="Pagado">
                    Bs {Number(order.serviceOrder.paidAmount ?? 0).toFixed(2)}
                  </InfoRow>
                  <InfoRow label="Saldo">
                    Bs {Number(order.serviceOrder.balance ?? 0).toFixed(2)}
                  </InfoRow>
                </dl>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  Esta orden todavía no tiene orden de servicio.
                </p>
              )}
              <div className="mt-4 flex flex-col gap-2">
                <Link
                  href="/service-orders"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Ir a órdenes de servicio / caja
                </Link>
                {!order.serviceOrder && canRequest ? (
                  <Button
                    variant="secondary"
                    disabled={actionLoading}
                    onClick={async () => {
                      setActionLoading(true);
                      setError('');
                      try {
                        await api.serviceOrders.fromLabOrder(order.id);
                        await load();
                      } catch (err) {
                        setError(
                          err instanceof Error
                            ? err.message
                            : 'No se pudo generar la orden de servicio',
                        );
                      } finally {
                        setActionLoading(false);
                      }
                    }}
                  >
                    Generar orden de servicio
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </section>
      </div>

      <div className="space-y-4">
        {order.items.map((item) => {
          const analytes: LabAnalyte[] = item.examType?.analytes ?? [];
          const draft = drafts[item.id] ?? emptyDraft();
          const isCorrecting = canProcess && correctingItemId === item.id;
          const editable =
            isCorrecting ||
            (canProcess &&
              order.status === 'IN_PROGRESS' &&
              item.status !== 'VALIDATED');
          const resultByAnalyte = new Map(
            (item.results ?? []).map((result) => [result.analyteId, result]),
          );
          return (
            <section
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-slate-900">
                      {item.examName}
                    </h2>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-xs font-medium',
                        labStatusColor(item.status),
                      )}
                    >
                      {LAB_ITEM_STATUS_LABELS[item.status] ?? item.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.examCode}
                    {item.sampleType ? ` · Muestra: ${item.sampleType}` : ''} · Bs{' '}
                    {Number(item.unitPrice).toFixed(2)}
                  </p>
                </div>
                {isCorrecting ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={actionLoading}
                      onClick={() => void saveCorrection(item)}
                    >
                      <Save className="h-3.5 w-3.5" /> Guardar corrección
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={actionLoading}
                      onClick={() => {
                        setCorrectingItemId(null);
                        setCorrectionReason('');
                        applyOrder(order);
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                ) : editable ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={actionLoading}
                      onClick={() => void saveItemResults(item)}
                    >
                      <Save className="h-3.5 w-3.5" /> Guardar resultados
                    </Button>
                    {item.status === 'ENTERED' ? (
                      <Button
                        size="sm"
                        disabled={actionLoading}
                        onClick={() => void validateItems([item.id])}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" /> Validar
                      </Button>
                    ) : null}
                  </div>
                ) : canProcess && item.status === 'VALIDATED' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={actionLoading}
                    onClick={() => {
                      setCorrectingItemId(item.id);
                      setCorrectionReason('');
                    }}
                  >
                    Corregir resultados
                  </Button>
                ) : null}
              </div>

              {analytes.length > 0 ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Analito</th>
                        <th className="py-2 pr-3">Resultado</th>
                        <th className="py-2 pr-3">Unidad</th>
                        <th className="py-2 pr-3">Referencia</th>
                        <th className="py-2">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytes.map((analyte) => {
                        const result = resultByAnalyte.get(analyte.id);
                        const rawValue = draft.values[analyte.id] ?? '';
                        const options = Array.isArray(analyte.options)
                          ? analyte.options
                          : [];
                        return (
                          <tr key={analyte.id}>
                            <td className="py-2.5 pr-3 font-medium text-slate-800">
                              {analyte.name}
                              <span className="block text-xs font-normal text-slate-400">
                                {analyte.code}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3">
                              {editable ? (
                                analyte.valueType === 'SELECT' ||
                                analyte.valueType === 'BOOLEAN' ? (
                                  <select
                                    value={rawValue}
                                    onChange={(event) =>
                                      updateDraft(
                                        item.id,
                                        analyte.id,
                                        event.target.value,
                                      )
                                    }
                                    className="w-full min-w-[150px] rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                                  >
                                    <option value="">Seleccionar...</option>
                                    {(analyte.valueType === 'BOOLEAN'
                                      ? ['true', 'false']
                                      : options
                                    ).map((option) => (
                                      <option key={option} value={option}>
                                        {analyte.valueType === 'BOOLEAN'
                                          ? option === 'true'
                                            ? 'Sí'
                                            : 'No'
                                          : option}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type={
                                      analyte.valueType === 'NUMBER'
                                        ? 'number'
                                        : 'text'
                                    }
                                    step="any"
                                    value={rawValue}
                                    onChange={(event) =>
                                      updateDraft(
                                        item.id,
                                        analyte.id,
                                        event.target.value,
                                      )
                                    }
                                    className="w-full min-w-[130px] rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                                  />
                                )
                              ) : (
                                <span
                                  className={cn(
                                    'inline-flex rounded px-2 py-0.5 text-sm font-medium',
                                    result?.flag
                                      ? labFlagColor(result.flag)
                                      : 'text-slate-700',
                                  )}
                                >
                                  {result
                                    ? resultValue(result) || '—'
                                    : canViewClinical
                                      ? 'Pendiente'
                                      : 'No disponible'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 pr-3 text-slate-500">
                              {result?.unit ?? analyte.unit ?? '—'}
                            </td>
                            <td className="py-2.5 pr-3 text-xs text-slate-500">
                              {result?.referenceText ??
                                analyte.referenceText ??
                                [
                                  analyte.referenceMin ?? '',
                                  analyte.referenceMax ?? '',
                                ]
                                  .filter((value) => value !== '')
                                  .join(' - ') ??
                                '—'}
                            </td>
                            <td className="py-2.5">
                              {result?.flag ? (
                                <span
                                  className={cn(
                                    'rounded-full px-2 py-0.5 text-xs font-medium',
                                    labFlagColor(result.flag),
                                  )}
                                >
                                  {LAB_FLAG_LABELS[result.flag] ?? result.flag}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  Este examen no tiene analitos configurados.
                </p>
              )}

              {editable ? (
                <div className="mt-3 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Observaciones del examen
                    </label>
                    <textarea
                      rows={2}
                      value={draft.notes}
                      onChange={(event) =>
                        updateDraftNotes(item.id, event.target.value)
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  {isCorrecting ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <label className="mb-1 block text-xs font-medium text-amber-800">
                        Motivo de la corrección *
                      </label>
                      <textarea
                        rows={2}
                        value={correctionReason}
                        onChange={(event) =>
                          setCorrectionReason(event.target.value)
                        }
                        className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                        placeholder="Ej. valor mal transcrito, repetición de muestra..."
                      />
                    </div>
                  ) : null}
                </div>
              ) : item.resultNotes ? (
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                  <span className="font-medium">Observaciones:</span>{' '}
                  {item.resultNotes}
                </p>
              ) : null}

              {canViewClinical && (item.corrections?.length ?? 0) > 0 ? (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                    Historial de correcciones
                  </p>
                  <ul className="mt-2 space-y-2">
                    {item.corrections?.map((correction) => (
                      <li key={correction.id} className="text-xs text-amber-900">
                        <span className="font-medium">
                          {formatDate(correction.createdAt, true)}
                        </span>
                        {correction.correctedBy
                          ? ` · ${fullName(correction.correctedBy)}`
                          : ''}
                        {' · '}
                        {correction.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {!canViewClinical ? (
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                  Los resultados clínicos solo están disponibles para
                  laboratorio y el médico tratante.
                </p>
              ) : null}
            </section>
          );
        })}
      </div>

      <Modal
        open={collectOpen}
        onClose={() => setCollectOpen(false)}
        title="Tomar muestra"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {order.patient
              ? `Paciente: ${labOrderPatientName(order)} · CI ${
                  order.patient.dni ?? '—'
                }`
              : ''}
          </p>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">
              Observaciones de toma de muestra
            </span>
            <textarea
              rows={3}
              value={collectNotes}
              onChange={(event) => setCollectNotes(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Ej. muestra tomada en ayunas, tubo EDTA..."
            />
          </label>
          {isAdmin && !payment?.canCollect ? (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <label className="flex items-center gap-2 text-sm text-amber-800">
                <input
                  type="checkbox"
                  checked={authorizeUnpaid}
                  onChange={(event) => setAuthorizeUnpaid(event.target.checked)}
                  className="h-4 w-4 rounded border-amber-300"
                />
                Autorizar toma sin pago (excepción)
              </label>
              {authorizeUnpaid ? (
                <textarea
                  rows={2}
                  value={authorizationReason}
                  onChange={(event) =>
                    setAuthorizationReason(event.target.value)
                  }
                  placeholder="Motivo de la autorización..."
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                />
              ) : null}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCollectOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={actionLoading || (!payment?.canCollect && !authorizeUnpaid)}
              onClick={() => void collect()}
            >
              Confirmar toma de muestra
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Anular orden de laboratorio"
      >
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">
              Motivo de anulación *
            </span>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>
              Volver
            </Button>
            <Button
              variant="danger"
              disabled={actionLoading}
              onClick={() => void cancelOrder()}
            >
              Anular orden
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

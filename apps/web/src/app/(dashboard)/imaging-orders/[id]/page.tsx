'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Paperclip,
  Pencil,
  Save,
  ScanLine,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, downloadFile } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';
import { formatCurrency, formatDate } from '@/lib/format';
import {
  IMAGING_ITEM_STATUS_LABELS,
  IMAGING_MODALITY_LABELS,
  IMAGING_PRIORITY_LABELS,
  IMAGING_SOURCE_LABELS,
  IMAGING_STATUS_LABELS,
  ImagingOrder,
  ImagingOrderItem,
  imagingOrderPatientName,
  imagingPaymentInfo,
  imagingPersonName,
  imagingStatusColor,
} from '@/lib/imaging';
import {
  IMAGING_CANCEL_ROLES,
  IMAGING_DELIVER_ROLES,
  IMAGING_PROCESS_ROLES,
  IMAGING_REPORT_VIEW_ROLES,
  IMAGING_REQUEST_ROLES,
  hasAnyRole,
} from '@/lib/roles';

interface ReportDraft {
  technique: string;
  findings: string;
  impression: string;
  recommendation: string;
  reportNotes: string;
}

function draftFromItem(item: ImagingOrderItem): ReportDraft {
  return {
    technique: item.technique ?? '',
    findings: item.findings ?? '',
    impression: item.impression ?? '',
    recommendation: item.recommendation ?? '',
    reportNotes: item.reportNotes ?? '',
  };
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

export default function ImagingOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { user } = useAuth();
  const role = user?.role ?? '';
  const canProcess = hasAnyRole(role, IMAGING_PROCESS_ROLES);
  const canRequest = hasAnyRole(role, IMAGING_REQUEST_ROLES);
  const canCancel = hasAnyRole(role, IMAGING_CANCEL_ROLES);
  const canDeliver = hasAnyRole(role, IMAGING_DELIVER_ROLES);
  const canViewClinical = hasAnyRole(role, IMAGING_REPORT_VIEW_ROLES);
  const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);

  const [order, setOrder] = useState<ImagingOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, ReportDraft>>({});
  const [acquireItemId, setAcquireItemId] = useState<string | null>(null);
  const [acquisitionNotes, setAcquisitionNotes] = useState('');
  const [authorizeUnpaid, setAuthorizeUnpaid] = useState(false);
  const [authorizationReason, setAuthorizationReason] = useState('');
  const [externalStudyUrl, setExternalStudyUrl] = useState('');
  const [safety, setSafety] = useState({
    pregnancyScreened: false,
    allergiesReviewed: false,
    consentSigned: false,
    contrastAdministered: false,
    notes: '',
  });
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [correctingItemId, setCorrectingItemId] = useState<string | null>(null);
  const [correctionReason, setCorrectionReason] = useState('');
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadItemRef = useRef<string | null>(null);

  const applyOrder = useCallback((next: ImagingOrder) => {
    setOrder(next);
    const nextDrafts: Record<string, ReportDraft> = {};
    for (const item of next.items) {
      nextDrafts[item.id] = draftFromItem(item);
    }
    setDrafts(nextDrafts);
  }, []);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.imaging.get(id);
      applyOrder(response.data as unknown as ImagingOrder);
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

  const payment = order ? imagingPaymentInfo(order) : null;
  const acquireItem = useMemo(
    () => order?.items.find((item) => item.id === acquireItemId) ?? null,
    [acquireItemId, order],
  );
  const correctingItem = useMemo(
    () => order?.items.find((item) => item.id === correctingItemId) ?? null,
    [correctingItemId, order],
  );

  function openAcquire(item: ImagingOrderItem) {
    setAcquireItemId(item.id);
    setAcquisitionNotes('');
    setAuthorizeUnpaid(false);
    setAuthorizationReason('');
    setExternalStudyUrl(item.externalStudyUrl ?? '');
    setSafety({
      pregnancyScreened: Boolean(item.safetyChecklist?.pregnancyScreened),
      allergiesReviewed: Boolean(item.safetyChecklist?.allergiesReviewed),
      consentSigned: Boolean(item.safetyChecklist?.consentSigned),
      contrastAdministered: Boolean(item.safetyChecklist?.contrastAdministered),
      notes: item.safetyChecklist?.notes ?? '',
    });
  }

  async function acquire() {
    if (!order || !acquireItem) return;
    setActionLoading(true);
    setError('');
    try {
      const response = await api.imaging.acquire(order.id, acquireItem.id, {
        notes: acquisitionNotes.trim() || undefined,
        authorizeUnpaid: isAdmin && authorizeUnpaid ? true : undefined,
        authorizationReason:
          isAdmin && authorizeUnpaid
            ? authorizationReason.trim() || undefined
            : undefined,
        externalStudyUrl: externalStudyUrl.trim() || undefined,
        safetyChecklist: {
          pregnancyScreened: safety.pregnancyScreened,
          allergiesReviewed: safety.allergiesReviewed,
          consentSigned: safety.consentSigned,
          contrastAdministered: safety.contrastAdministered,
          notes: safety.notes.trim() || undefined,
        },
      });
      applyOrder(response.data as unknown as ImagingOrder);
      setAcquireItemId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo realizar el estudio',
      );
    } finally {
      setActionLoading(false);
    }
  }

  function updateDraft(itemId: string, field: keyof ReportDraft, value: string) {
    setDrafts((current) => ({
      ...current,
      [itemId]: {
        ...(current[itemId] ?? {
          technique: '',
          findings: '',
          impression: '',
          recommendation: '',
          reportNotes: '',
        }),
        [field]: value,
      },
    }));
  }

  async function saveReport(item: ImagingOrderItem) {
    if (!order) return;
    setActionLoading(true);
    setError('');
    try {
      const draft = drafts[item.id] ?? draftFromItem(item);
      const response = await api.imaging.saveReport(order.id, item.id, {
        technique: draft.technique.trim() || undefined,
        findings: draft.findings.trim() || undefined,
        impression: draft.impression.trim() || undefined,
        recommendation: draft.recommendation.trim() || undefined,
        reportNotes: draft.reportNotes.trim() || undefined,
      });
      applyOrder(response.data as unknown as ImagingOrder);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar el informe',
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
      const response = await api.imaging.validate(
        order.id,
        itemIds ? { itemIds } : {},
      );
      applyOrder(response.data as unknown as ImagingOrder);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo validar el informe',
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function correctReport() {
    if (!order || !correctingItem) return;
    if (!correctionReason.trim()) {
      setError('Indique el motivo de la corrección');
      return;
    }
    const draft = drafts[correctingItem.id] ?? draftFromItem(correctingItem);
    setActionLoading(true);
    setError('');
    try {
      const response = await api.imaging.correctReport(
        order.id,
        correctingItem.id,
        {
          reason: correctionReason.trim(),
          technique: draft.technique,
          findings: draft.findings,
          impression: draft.impression,
          recommendation: draft.recommendation.trim() || undefined,
          reportNotes: draft.reportNotes.trim() || undefined,
        },
      );
      applyOrder(response.data as unknown as ImagingOrder);
      setCorrectingItemId(null);
      setCorrectionReason('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo corregir el informe',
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
      const response = await api.imaging.cancel(order.id, cancelReason.trim());
      applyOrder(response.data as unknown as ImagingOrder);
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
      const response = await api.imaging.deliver(order.id, 'PRINT');
      applyOrder(response.data as unknown as ImagingOrder);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo marcar la entrega',
      );
    } finally {
      setActionLoading(false);
    }
  }

  function triggerUpload(itemId: string) {
    uploadItemRef.current = itemId;
    fileInputRef.current?.click();
  }

  async function onFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    const itemId = uploadItemRef.current;
    event.target.value = '';
    if (!file || !itemId || !order) return;
    setUploadingItemId(itemId);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.imaging.uploadAttachment(
        order.id,
        itemId,
        formData,
      );
      applyOrder(response.data as unknown as ImagingOrder);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo subir el adjunto',
      );
    } finally {
      setUploadingItemId(null);
      uploadItemRef.current = null;
    }
  }

  async function deleteAttachment(itemId: string, attachmentId: string) {
    if (!order) return;
    setActionLoading(true);
    setError('');
    try {
      const response = await api.imaging.deleteAttachment(order.id, attachmentId);
      applyOrder(response.data as unknown as ImagingOrder);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo eliminar el adjunto',
      );
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-500">
        <ScanLine className="mr-2 h-5 w-5 animate-pulse" /> Cargando orden...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="space-y-4">
        <Link
          href="/imaging-orders"
          className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Volver a imagenología
        </Link>
        <Alert tone="error">{error || 'Orden de imagenología no encontrada'}</Alert>
      </div>
    );
  }

  const doctorLabel =
    imagingPersonName(order.doctor) ||
    [order.externalDoctorName, order.externalClinicName]
      .filter(Boolean)
      .join(' · ') ||
    'Sin médico';
  const allAcquiredOrValidated =
    order.items.length > 0 &&
    order.items.every((item) => item.status !== 'PENDING');

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => void onFileSelected(event)}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/imaging-orders"
            className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Volver a imagenología
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">
              {order.orderNumber}
            </h1>
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-medium',
                imagingStatusColor(order.status),
              )}
            >
              {IMAGING_STATUS_LABELS[order.status] ?? order.status}
            </span>
            {order.priority === 'URGENT' ? (
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                Urgente
              </span>
            ) : null}
            {order.serviceOrder ? (
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-medium',
                  payment?.className,
                )}
              >
                {payment?.label}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {IMAGING_SOURCE_LABELS[order.source] ?? order.source} ·{' '}
            {IMAGING_PRIORITY_LABELS[order.priority] ?? order.priority} · Creada
            el {formatDate(order.createdAt, true)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() =>
              void downloadFile(
                `/imaging-orders/${order.id}/pdf`,
                `${order.orderNumber}.pdf`,
              )
            }
          >
            <Download className="h-4 w-4" /> PDF
          </Button>
          {order.status === 'IN_PROGRESS' &&
          canProcess &&
          allAcquiredOrValidated ? (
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
          {canCancel && !['COMPLETED', 'CANCELLED'].includes(order.status) ? (
            <Button
              variant="secondary"
              disabled={actionLoading}
              onClick={() => setCancelOpen(true)}
            >
              <Ban className="h-4 w-4" /> Anular
            </Button>
          ) : null}
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Paciente</h2>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <InfoRow label="Nombre">
              {imagingOrderPatientName(order)}
            </InfoRow>
            <InfoRow label="CI">{order.patient?.dni ?? '—'}</InfoRow>
            <InfoRow label="Teléfono">{order.patient?.phone ?? '—'}</InfoRow>
            <InfoRow label="Correo">{order.patient?.email ?? '—'}</InfoRow>
            <InfoRow label="Médico solicitante">{doctorLabel}</InfoRow>
            <InfoRow label="Solicitado por">
              {imagingPersonName(order.requestedBy) || '—'}
            </InfoRow>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Datos clínicos</h2>
          <dl className="mt-3 space-y-3">
            <InfoRow label="Indicación clínica">
              {canViewClinical
                ? order.clinicalIndication || '—'
                : 'Dato clínico restringido'}
            </InfoRow>
            <InfoRow label="Notas">
              {canViewClinical ? order.notes || '—' : 'Dato clínico restringido'}
            </InfoRow>
            {order.externalOrderReference ? (
              <InfoRow label="Referencia externa">
                {order.externalOrderReference}
              </InfoRow>
            ) : null}
            {order.validatedAt ? (
              <InfoRow label="Informe validado">
                {formatDate(order.validatedAt, true)}
                {order.validatedBy
                  ? ` · ${imagingPersonName(order.validatedBy)}`
                  : ''}
              </InfoRow>
            ) : null}
            {order.deliveredAt ? (
              <InfoRow label="Entregado">
                {formatDate(order.deliveredAt, true)}
                {order.deliveredBy
                  ? ` · ${imagingPersonName(order.deliveredBy)}`
                  : ''}
              </InfoRow>
            ) : null}
          </dl>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Pago y orden de servicio</h2>
          {order.serviceOrder ? (
            <dl className="mt-3 space-y-3">
              <InfoRow label="Orden de servicio">
                {order.serviceOrder.orderNumber}
              </InfoRow>
              <InfoRow label="Estado de pago">
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-medium',
                    payment?.className,
                  )}
                >
                  {payment?.label}
                </span>
              </InfoRow>
              <InfoRow label="Total paciente">
                {formatCurrency(order.serviceOrder.patientPayable)}
              </InfoRow>
              <InfoRow label="Pagado / saldo">
                {formatCurrency(order.serviceOrder.paidAmount)} ·{' '}
                {formatCurrency(order.serviceOrder.balance)}
              </InfoRow>
              <p className="text-xs text-slate-500">
                Los pagos y recibos se gestionan desde Órdenes de servicio y
                Recepción.
              </p>
            </dl>
          ) : (
            <p className="mt-3 text-sm text-amber-700">
              Esta orden no tiene orden de servicio vinculada.
            </p>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {order.items.map((item) => {
          const draft = drafts[item.id] ?? draftFromItem(item);
          const isCorrecting = correctingItemId === item.id;
          const readOnlyReport =
            !canProcess || (item.status === 'VALIDATED' && !isCorrecting);
          const showEditor =
            canProcess &&
            (item.status === 'ACQUIRED' || item.status === 'VALIDATED');
          const itemCanAcquire =
            canProcess &&
            item.status === 'PENDING' &&
            !['CANCELLED', 'COMPLETED'].includes(order.status);
          return (
            <section
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-slate-900">
                      {item.studyName}
                    </h2>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        imagingStatusColor(item.status),
                      )}
                    >
                      {IMAGING_ITEM_STATUS_LABELS[item.status] ?? item.status}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {IMAGING_MODALITY_LABELS[item.modality] ?? item.modality}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.studyCode}
                    {item.bodyPart ? ` · ${item.bodyPart}` : ''} · Bs{' '}
                    {Number(item.unitPrice).toFixed(2)}
                  </p>
                  {item.studyType?.preparationInstructions ? (
                    <p className="mt-2 max-w-3xl rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      <strong>Preparación:</strong>{' '}
                      {item.studyType.preparationInstructions}
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.studyType?.requiresContrast ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                        Requiere contraste
                      </span>
                    ) : null}
                    {item.studyType?.requiresPregnancyCheck ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                        Control de embarazo
                      </span>
                    ) : null}
                    {item.performedAt ? (
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                        Realizado {formatDate(item.performedAt, true)}
                        {item.performedBy
                          ? ` · ${imagingPersonName(item.performedBy)}`
                          : ''}
                      </span>
                    ) : null}
                    {item.validatedAt ? (
                      <span className="rounded bg-green-50 px-1.5 py-0.5 text-[10px] font-medium text-green-700">
                        Validado {formatDate(item.validatedAt, true)}
                        {item.validatedBy
                          ? ` · ${imagingPersonName(item.validatedBy)}`
                          : ''}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {itemCanAcquire ? (
                    <Button
                      size="sm"
                      disabled={
                        actionLoading || (!payment?.canPerform && !isAdmin)
                      }
                      title={
                        !payment?.canPerform && !isAdmin
                          ? 'Registre un adelanto antes de realizar el estudio'
                          : undefined
                      }
                      onClick={() => openAcquire(item)}
                    >
                      <ScanLine className="h-4 w-4" /> Realizar estudio
                    </Button>
                  ) : null}
                  {item.status === 'ACQUIRED' && canProcess ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={actionLoading}
                        onClick={() => void saveReport(item)}
                      >
                        <Save className="h-4 w-4" /> Guardar borrador
                      </Button>
                      <Button
                        size="sm"
                        disabled={actionLoading}
                        onClick={() => void validateItems([item.id])}
                      >
                        <ClipboardCheck className="h-4 w-4" /> Validar informe
                      </Button>
                    </>
                  ) : null}
                  {item.status === 'VALIDATED' && canProcess && !isCorrecting ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={actionLoading}
                      onClick={() => {
                        setCorrectingItemId(item.id);
                        setCorrectionReason('');
                        setDrafts((current) => ({
                          ...current,
                          [item.id]: draftFromItem(item),
                        }));
                      }}
                    >
                      <Pencil className="h-4 w-4" /> Corregir informe
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-5 p-5 lg:grid-cols-[1fr_300px]">
                <div className="min-w-0 space-y-4">
                  {item.status === 'PENDING' ? (
                    <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                      El estudio aún no ha sido realizado.
                    </p>
                  ) : null}

                  {showEditor ? (
                    <div className="space-y-3">
                      {!canProcess && item.status === 'VALIDATED' ? (
                        <p className="text-sm text-slate-600">
                          Informe validado.
                        </p>
                      ) : null}
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Técnica
                        </span>
                        <textarea
                          rows={2}
                          value={draft.technique}
                          readOnly={readOnlyReport}
                          onChange={(event) =>
                            updateDraft(item.id, 'technique', event.target.value)
                          }
                          placeholder="Descripción de la técnica y protocolo realizado..."
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm read-only:bg-slate-50 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Hallazgos
                        </span>
                        <textarea
                          rows={5}
                          value={draft.findings}
                          readOnly={readOnlyReport}
                          onChange={(event) =>
                            updateDraft(item.id, 'findings', event.target.value)
                          }
                          placeholder="Descripción detallada de los hallazgos..."
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm read-only:bg-slate-50 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Impresión diagnóstica
                        </span>
                        <textarea
                          rows={3}
                          value={draft.impression}
                          readOnly={readOnlyReport}
                          onChange={(event) =>
                            updateDraft(item.id, 'impression', event.target.value)
                          }
                          placeholder="Conclusión principal del estudio..."
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm read-only:bg-slate-50 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                        />
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Recomendaciones
                          </span>
                          <textarea
                            rows={2}
                            value={draft.recommendation}
                            readOnly={readOnlyReport}
                            onChange={(event) =>
                              updateDraft(
                                item.id,
                                'recommendation',
                                event.target.value,
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm read-only:bg-slate-50 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Observaciones
                          </span>
                          <textarea
                            rows={2}
                            value={draft.reportNotes}
                            readOnly={readOnlyReport}
                            onChange={(event) =>
                              updateDraft(item.id, 'reportNotes', event.target.value)
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm read-only:bg-slate-50 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                          />
                        </label>
                      </div>
                    </div>
                  ) : null}

                  {item.status === 'VALIDATED' &&
                  !canProcess &&
                  canViewClinical ? (
                    <div className="space-y-3 text-sm text-slate-700">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Técnica
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">
                          {item.technique || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Hallazgos
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">
                          {item.findings || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Impresión diagnóstica
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">
                          {item.impression || '—'}
                        </p>
                      </div>
                      {item.recommendation ? (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Recomendaciones
                          </p>
                          <p className="mt-1 whitespace-pre-wrap">
                            {item.recommendation}
                          </p>
                        </div>
                      ) : null}
                      {item.reportNotes ? (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Observaciones
                          </p>
                          <p className="mt-1 whitespace-pre-wrap">
                            {item.reportNotes}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {!canViewClinical ? (
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                      El contenido clínico del informe solo está disponible para
                      personal clínico autorizado.
                    </p>
                  ) : null}

                  {isCorrecting ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                      <label className="block">
                        <span className="mb-1 block text-sm font-medium text-amber-900">
                          Motivo de la corrección *
                        </span>
                        <textarea
                          rows={2}
                          value={correctionReason}
                          onChange={(event) =>
                            setCorrectionReason(event.target.value)
                          }
                          placeholder="Ej. Ampliación de hallazgo, corrección de lateralidad..."
                          className="w-full rounded-lg border border-amber-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-100"
                        />
                      </label>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          disabled={actionLoading}
                          onClick={() => void correctReport()}
                        >
                          Guardar corrección
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={actionLoading}
                          onClick={() => {
                            setCorrectingItemId(null);
                            setCorrectionReason('');
                            setDrafts((current) => ({
                              ...current,
                              [item.id]: draftFromItem(item),
                            }));
                          }}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {item.corrections && item.corrections.length > 0 ? (
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Correcciones
                      </h3>
                      <ul className="mt-2 space-y-2">
                        {item.corrections.map((correction) => (
                          <li
                            key={correction.id}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                          >
                            <p className="font-medium">
                              {formatDate(correction.createdAt, true)}
                              {correction.correctedBy
                                ? ` · ${imagingPersonName(correction.correctedBy)}`
                                : ''}
                            </p>
                            <p className="mt-0.5">{correction.reason}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                <aside className="space-y-4">
                  {canViewClinical ? (
                    <div className="rounded-lg border border-slate-200 p-4">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Paperclip className="h-4 w-4" /> Adjuntos
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        PDF, JPG, PNG o WebP (máx. 10 MB). No DICOM.
                      </p>
                      {item.status !== 'PENDING' &&
                      canProcess &&
                      order.status !== 'CANCELLED' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="mt-3 w-full"
                          disabled={uploadingItemId === item.id}
                          onClick={() => triggerUpload(item.id)}
                        >
                          <Upload className="h-4 w-4" />
                          {uploadingItemId === item.id
                            ? 'Subiendo...'
                            : 'Subir adjunto'}
                        </Button>
                      ) : null}
                      {item.attachments && item.attachments.length > 0 ? (
                        <ul className="mt-3 space-y-2">
                          {item.attachments.map((attachment) => (
                            <li
                              key={attachment.id}
                              className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">
                                  {attachment.fileName}
                                </p>
                                <p className="text-slate-500">
                                  {formatDate(attachment.createdAt, true)}
                                </p>
                              </div>
                              <div className="flex shrink-0 gap-1">
                                <button
                                  type="button"
                                  title="Descargar adjunto"
                                  onClick={() =>
                                    void downloadFile(
                                      `/imaging-orders/${order.id}/attachments/${attachment.id}/download`,
                                      attachment.fileName,
                                    )
                                  }
                                  className="rounded p-1 text-primary-600 hover:bg-primary-50"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                                {canProcess &&
                                order.status !== 'CANCELLED' ? (
                                  <button
                                    type="button"
                                    title="Eliminar adjunto"
                                    onClick={() =>
                                      void deleteAttachment(item.id, attachment.id)
                                    }
                                    className="rounded p-1 text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                ) : null}
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 text-xs text-slate-400">
                          Sin adjuntos cargados.
                        </p>
                      )}
                    </div>
                  ) : null}

                  {item.externalStudyUrl && canViewClinical ? (
                    <div className="rounded-lg border border-slate-200 p-4">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <FileText className="h-4 w-4" /> Enlace de imágenes
                      </h3>
                      <a
                        href={item.externalStudyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 block break-all text-xs font-medium text-primary-700 hover:underline"
                      >
                        {item.externalStudyUrl}
                      </a>
                    </div>
                  ) : null}
                </aside>
              </div>
            </section>
          );
        })}
      </div>

      {canRequest && allAcquiredOrValidated && order.status === 'COMPLETED' ? (
        <p className="text-xs text-slate-400">
          Todos los estudios de esta orden tienen informe validado.
        </p>
      ) : null}

      <Modal
        open={Boolean(acquireItemId && acquireItem)}
        onClose={() => setAcquireItemId(null)}
        title={`Realizar estudio: ${acquireItem?.studyName ?? ''}`}
      >
        {acquireItem ? (
          <div className="space-y-4">
            {acquireItem.studyType?.preparationInstructions ? (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <strong>Preparación:</strong>{' '}
                {acquireItem.studyType.preparationInstructions}
              </p>
            ) : null}

            {acquireItem.studyType?.requiresPregnancyCheck ? (
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={safety.pregnancyScreened}
                  onChange={(event) =>
                    setSafety({ ...safety, pregnancyScreened: event.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300"
                />
                Confirmo que se evaluó la posibilidad de embarazo. *
              </label>
            ) : null}

            {acquireItem.studyType?.requiresContrast ? (
              <>
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={safety.allergiesReviewed}
                    onChange={(event) =>
                      setSafety({
                        ...safety,
                        allergiesReviewed: event.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  Confirmo que se revisaron alergias y antecedentes de contraste. *
                </label>
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={safety.consentSigned}
                    onChange={(event) =>
                      setSafety({ ...safety, consentSigned: event.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  Confirmo que el consentimiento informado está firmado. *
                </label>
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={safety.contrastAdministered}
                    onChange={(event) =>
                      setSafety({
                        ...safety,
                        contrastAdministered: event.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  Se administró medio de contraste.
                </label>
              </>
            ) : null}

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Notas de realización
              </span>
              <textarea
                rows={2}
                value={acquisitionNotes}
                onChange={(event) => setAcquisitionNotes(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Enlace de imágenes / PACS (opcional)
              </span>
              <input
                type="url"
                value={externalStudyUrl}
                onChange={(event) => setExternalStudyUrl(event.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </label>
            {!payment?.canPerform && isAdmin ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <label className="flex items-start gap-2 text-sm text-amber-900">
                  <input
                    type="checkbox"
                    checked={authorizeUnpaid}
                    onChange={(event) => setAuthorizeUnpaid(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-amber-300"
                  />
                  Autorizar realización sin adelanto (solo administración)
                </label>
                {authorizeUnpaid ? (
                  <input
                    value={authorizationReason}
                    onChange={(event) => setAuthorizationReason(event.target.value)}
                    placeholder="Motivo de la autorización"
                    className="mt-2 w-full rounded-lg border border-amber-300 px-3 py-2 text-sm"
                  />
                ) : null}
              </div>
            ) : null}
            {!payment?.canPerform && !isAdmin ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Registre al menos un adelanto antes de realizar el estudio.
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setAcquireItemId(null)}
                disabled={actionLoading}
              >
                Cancelar
              </Button>
              <Button disabled={actionLoading} onClick={() => void acquire()}>
                {actionLoading ? 'Registrando...' : 'Confirmar realización'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Anular orden">
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">
              Motivo de anulación *
            </span>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setCancelOpen(false)}
              disabled={actionLoading}
            >
              Volver
            </Button>
            <Button
              disabled={actionLoading}
              onClick={() => void cancelOrder()}
            >
              {actionLoading ? 'Anulando...' : 'Anular orden'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

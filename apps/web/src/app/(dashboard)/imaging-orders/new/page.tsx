'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Loader2,
  ScanLine,
  Search,
  UserPlus,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  IMAGING_MODALITY_LABELS,
  ImagingOrderPriority,
  ImagingOrderSource,
  ImagingStudyType,
} from '@/lib/imaging';
import { IMAGING_REQUEST_ROLES, hasAnyRole } from '@/lib/roles';

interface PatientOption {
  id: string;
  dni?: string;
  firstName?: string;
  lastName?: string;
  birthDate?: string;
  phone?: string;
  email?: string | null;
}

interface MedicalRecordOption {
  id: string;
  visitDate?: string;
  createdAt?: string;
  reason?: string | null;
  doctorId?: string;
  doctor?: { id?: string; firstName?: string; lastName?: string } | null;
}

const SOURCE_OPTIONS: Array<{
  value: ImagingOrderSource;
  label: string;
  description: string;
}> = [
  {
    value: 'DIRECT',
    label: 'Solicitud directa',
    description: 'Paciente viene por un estudio permitido sin orden médica.',
  },
  {
    value: 'EXTERNAL',
    label: 'Orden externa',
    description: 'Paciente trae orden de otra clínica o médico externo.',
  },
  {
    value: 'INTERNAL',
    label: 'Orden interna',
    description: 'Paciente con historia clínica en el consultorio.',
  },
];

function ImagingNewOrderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const canRequest = hasAnyRole(user?.role, IMAGING_REQUEST_ROLES);
  const [patient, setPatient] = useState<PatientOption | null>(null);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState<PatientOption[]>([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [newPatient, setNewPatient] = useState({
    dni: '',
    firstName: '',
    lastName: '',
    birthDate: '',
    gender: 'MALE',
    phone: '',
    email: '',
  });
  const [creatingPatient, setCreatingPatient] = useState(false);
  const [source, setSource] = useState<ImagingOrderSource>('DIRECT');
  const [priority, setPriority] = useState<ImagingOrderPriority>('ROUTINE');
  const [records, setRecords] = useState<MedicalRecordOption[]>([]);
  const [medicalRecordId, setMedicalRecordId] = useState('');
  const [externalDoctorName, setExternalDoctorName] = useState('');
  const [externalClinicName, setExternalClinicName] = useState('');
  const [externalOrderReference, setExternalOrderReference] = useState('');
  const [clinicalIndication, setClinicalIndication] = useState('');
  const [notes, setNotes] = useState('');
  const [studyTypes, setStudyTypes] = useState<ImagingStudyType[]>([]);
  const [studySearch, setStudySearch] = useState('');
  const [selectedStudyIds, setSelectedStudyIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    const initialSource = searchParams.get('source') as ImagingOrderSource | null;
    if (initialSource && ['DIRECT', 'EXTERNAL', 'INTERNAL'].includes(initialSource)) {
      setSource(initialSource);
    } else if (user.role === 'DOCTOR') {
      setSource('INTERNAL');
    }
    const initialPatientId = searchParams.get('patientId');
    if (initialPatientId) {
      api.patients
        .get(initialPatientId)
        .then((response) => {
          setPatient(response.data as unknown as PatientOption);
        })
        .catch(() => {});
    }
  }, [searchParams, user]);

  useEffect(() => {
    api.imaging
      .studyTypes()
      .then((response) =>
        setStudyTypes((response.data ?? []) as ImagingStudyType[]),
      )
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : 'No se pudieron cargar los estudios',
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (source !== 'INTERNAL' || !patient) {
      setRecords([]);
      setMedicalRecordId('');
      return;
    }
    api.medicalRecords
      .byPatient(patient.id)
      .then((response) => {
        const list = (response.data ?? []) as unknown as MedicalRecordOption[];
        setRecords(list);
        const prefill = searchParams.get('medicalRecordId');
        if (prefill && list.some((record) => record.id === prefill)) {
          setMedicalRecordId(prefill);
        } else if (list.length > 0 && !medicalRecordId) {
          setMedicalRecordId(list[0].id);
        }
      })
      .catch(() => setRecords([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient, source]);

  useEffect(() => {
    if (source !== 'DIRECT') return;
    setSelectedStudyIds((current) =>
      current.filter((id) => {
        const study = studyTypes.find((item) => item.id === id);
        return study ? !study.requiresMedicalOrder : false;
      }),
    );
  }, [studyTypes, source]);

  useEffect(() => {
    const term = patientQuery.trim();
    if (term.length < 2) {
      setPatientResults([]);
      return;
    }
    setSearchingPatients(true);
    const timer = setTimeout(() => {
      api.patients
        .search(term)
        .then((response) =>
          setPatientResults((response.data ?? []) as unknown as PatientOption[]),
        )
        .catch(() => setPatientResults([]))
        .finally(() => setSearchingPatients(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [patientQuery]);

  async function createQuickPatient() {
    setError('');
    if (
      !newPatient.dni.trim() ||
      !newPatient.firstName.trim() ||
      !newPatient.lastName.trim() ||
      !newPatient.birthDate
    ) {
      setError('Complete CI, nombres, apellidos y fecha de nacimiento.');
      return;
    }
    setCreatingPatient(true);
    try {
      const response = await api.patients.create({
        dni: newPatient.dni.trim(),
        firstName: newPatient.firstName.trim(),
        lastName: newPatient.lastName.trim(),
        birthDate: newPatient.birthDate,
        gender: newPatient.gender,
        phone: newPatient.phone.trim() || '00000000',
        email: newPatient.email.trim() || undefined,
      });
      const created = response.data as unknown as PatientOption;
      setPatient(created);
      setShowNewPatient(false);
      setPatientQuery('');
      setPatientResults([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo crear el paciente',
      );
    } finally {
      setCreatingPatient(false);
    }
  }

  const filteredStudies = useMemo(() => {
    const term = studySearch.trim().toLowerCase();
    return studyTypes.filter((study) => {
      if (source === 'DIRECT' && study.requiresMedicalOrder) return false;
      if (!term) return true;
      return (
        study.name.toLowerCase().includes(term) ||
        study.code.toLowerCase().includes(term) ||
        (study.category ?? '').toLowerCase().includes(term) ||
        (study.bodyPart ?? '').toLowerCase().includes(term)
      );
    });
  }, [studySearch, studyTypes, source]);

  const groupedStudies = useMemo(() => {
    const groups = new Map<string, ImagingStudyType[]>();
    for (const study of filteredStudies) {
      const key =
        IMAGING_MODALITY_LABELS[study.modality] ?? study.category ?? 'Otros';
      const list = groups.get(key) ?? [];
      list.push(study);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredStudies]);

  function toggleStudy(id: string) {
    setSelectedStudyIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  const selectedTotal = useMemo(
    () =>
      studyTypes
        .filter((study) => selectedStudyIds.includes(study.id))
        .reduce((sum, study) => sum + Number(study.price ?? 0), 0),
    [studyTypes, selectedStudyIds],
  );

  async function submit() {
    setError('');
    if (!patient) {
      setError('Seleccione o cree el paciente.');
      return;
    }
    if (source === 'INTERNAL' && !medicalRecordId) {
      setError('Seleccione la historia clínica de origen.');
      return;
    }
    if (
      source === 'EXTERNAL' &&
      !externalDoctorName.trim() &&
      !externalClinicName.trim()
    ) {
      setError('Indique el médico o la clínica de origen.');
      return;
    }
    if (selectedStudyIds.length === 0) {
      setError('Seleccione al menos un estudio.');
      return;
    }

    setSaving(true);
    try {
      const response = await api.imaging.create({
        source,
        priority,
        patientId: patient.id,
        ...(source === 'INTERNAL'
          ? { medicalRecordId }
          : {
              externalDoctorName: externalDoctorName.trim() || undefined,
              externalClinicName: externalClinicName.trim() || undefined,
              externalOrderReference:
                externalOrderReference.trim() || undefined,
            }),
        clinicalIndication: clinicalIndication.trim() || undefined,
        notes: notes.trim() || undefined,
        items: selectedStudyIds.map((studyTypeId) => ({ studyTypeId })),
      });
      const created = response.data as { id: string };
      router.push(`/imaging-orders/${created.id}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo crear la orden',
      );
    } finally {
      setSaving(false);
    }
  }

  if (!user) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (!canRequest) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        No tienes permiso para registrar órdenes de imagenología.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            href="/imaging-orders"
            className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Volver a imagenología
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Nueva orden de imagenología
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Tomografía, ecografía y rayos X · paciente interno, orden externa o
            solicitud directa
          </p>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">1. Paciente</h2>
            {patient ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary-200 bg-primary-50 p-3">
                <div>
                  <p className="font-medium text-slate-900">
                    {patient.firstName} {patient.lastName}
                  </p>
                  <p className="text-xs text-slate-500">
                    CI: {patient.dni ?? '—'}
                    {patient.phone ? ` · Tel. ${patient.phone}` : ''}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPatient(null);
                    setRecords([]);
                    setMedicalRecordId('');
                  }}
                >
                  Cambiar
                </Button>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={patientQuery}
                    onChange={(event) => setPatientQuery(event.target.value)}
                    placeholder="Buscar paciente por nombre o CI..."
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                  {patientQuery.trim().length >= 2 ? (
                    <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                      {searchingPatients ? (
                        <p className="px-3 py-2 text-xs text-slate-500">
                          Buscando...
                        </p>
                      ) : patientResults.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-slate-500">
                          Sin resultados.
                        </p>
                      ) : (
                        patientResults.map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => {
                              setPatient(option);
                              setPatientQuery('');
                              setPatientResults([]);
                            }}
                            className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                          >
                            <span className="font-medium text-slate-900">
                              {option.firstName} {option.lastName}
                            </span>
                            <span className="ml-2 text-xs text-slate-500">
                              CI {option.dni ?? '—'}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewPatient((current) => !current)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:text-primary-700"
                >
                  <UserPlus className="h-4 w-4" />
                  {showNewPatient ? 'Cerrar registro rápido' : 'Crear paciente nuevo'}
                </button>
                {showNewPatient ? (
                  <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                    <Input
                      placeholder="CI *"
                      value={newPatient.dni}
                      onChange={(event) =>
                        setNewPatient({ ...newPatient, dni: event.target.value })
                      }
                    />
                    <Input
                      type="date"
                      value={newPatient.birthDate}
                      onChange={(event) =>
                        setNewPatient({
                          ...newPatient,
                          birthDate: event.target.value,
                        })
                      }
                    />
                    <Input
                      placeholder="Nombres *"
                      value={newPatient.firstName}
                      onChange={(event) =>
                        setNewPatient({
                          ...newPatient,
                          firstName: event.target.value,
                        })
                      }
                    />
                    <Input
                      placeholder="Apellidos *"
                      value={newPatient.lastName}
                      onChange={(event) =>
                        setNewPatient({
                          ...newPatient,
                          lastName: event.target.value,
                        })
                      }
                    />
                    <select
                      value={newPatient.gender}
                      onChange={(event) =>
                        setNewPatient({
                          ...newPatient,
                          gender: event.target.value,
                        })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="MALE">Masculino</option>
                      <option value="FEMALE">Femenino</option>
                      <option value="OTHER">Otro</option>
                    </select>
                    <Input
                      placeholder="Teléfono"
                      value={newPatient.phone}
                      onChange={(event) =>
                        setNewPatient({
                          ...newPatient,
                          phone: event.target.value,
                        })
                      }
                    />
                    <Input
                      type="email"
                      placeholder="Correo electrónico (opcional)"
                      value={newPatient.email}
                      onChange={(event) =>
                        setNewPatient({
                          ...newPatient,
                          email: event.target.value,
                        })
                      }
                      className="sm:col-span-2"
                    />
                    <div className="sm:col-span-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={creatingPatient}
                        onClick={() => void createQuickPatient()}
                      >
                        {creatingPatient ? 'Creando...' : 'Crear y seleccionar'}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">2. Origen de la orden</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {SOURCE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setSource(option.value)}
                  className={cn(
                    'rounded-lg border p-3 text-left transition-colors',
                    source === option.value
                      ? 'border-primary-400 bg-primary-50'
                      : 'border-slate-200 hover:bg-slate-50',
                  )}
                >
                  <p className="text-sm font-medium text-slate-900">
                    {option.label}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {option.description}
                  </p>
                </button>
              ))}
            </div>

            {source === 'INTERNAL' ? (
              <div className="mt-4">
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Historia clínica *
                </label>
                <select
                  value={medicalRecordId}
                  onChange={(event) => setMedicalRecordId(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Seleccionar...</option>
                  {records.map((record) => (
                    <option key={record.id} value={record.id}>
                      {new Date(record.visitDate ?? record.createdAt ?? '').toLocaleDateString(
                        'es-BO',
                      )}{' '}
                      · {record.reason || 'Consulta'}
                      {record.doctor
                        ? ` · ${record.doctor.firstName ?? ''} ${record.doctor.lastName ?? ''}`
                        : ''}
                    </option>
                  ))}
                </select>
                {patient && records.length === 0 ? (
                  <p className="mt-1 text-xs text-amber-600">
                    Este paciente no tiene historia clínica accesible.
                  </p>
                ) : null}
              </div>
            ) : null}

            {source === 'EXTERNAL' ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Médico externo
                  </label>
                  <Input
                    value={externalDoctorName}
                    onChange={(event) => setExternalDoctorName(event.target.value)}
                    placeholder="Dr. Nombre Apellido"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Clínica o institución
                  </label>
                  <Input
                    value={externalClinicName}
                    onChange={(event) => setExternalClinicName(event.target.value)}
                    placeholder="Clínica / Centro médico"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Referencia de la orden externa
                  </label>
                  <Input
                    value={externalOrderReference}
                    onChange={(event) =>
                      setExternalOrderReference(event.target.value)
                    }
                    placeholder="N° de orden, fecha o nota"
                  />
                </div>
              </div>
            ) : null}

            {source === 'DIRECT' ? (
              <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                Solo se muestran los estudios que pueden realizarse sin orden
                médica.
              </p>
            ) : null}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-slate-900">3. Estudios</h2>
              <span className="text-xs text-slate-500">
                {selectedStudyIds.length} seleccionado(s) · Bs{' '}
                {selectedTotal.toFixed(2)}
              </span>
            </div>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={studySearch}
                onChange={(event) => setStudySearch(event.target.value)}
                placeholder="Buscar estudio, región o modalidad..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>
            {loading ? (
              <p className="mt-4 text-sm text-slate-500">Cargando estudios...</p>
            ) : filteredStudies.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No hay estudios disponibles para este origen.
              </p>
            ) : (
              <div className="mt-4 max-h-[480px] space-y-4 overflow-y-auto pr-1">
                {groupedStudies.map(([modality, studies]) => (
                  <div key={modality}>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {modality}
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {studies.map((study) => {
                        const selected = selectedStudyIds.includes(study.id);
                        return (
                          <button
                            key={study.id}
                            type="button"
                            onClick={() => toggleStudy(study.id)}
                            className={cn(
                              'flex items-start gap-3 rounded-lg border p-3 text-left transition-colors',
                              selected
                                ? 'border-primary-400 bg-primary-50'
                                : 'border-slate-200 hover:bg-slate-50',
                            )}
                          >
                            <span
                              className={cn(
                                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                                selected
                                  ? 'border-primary-600 bg-primary-600 text-white'
                                  : 'border-slate-300 bg-white',
                              )}
                            >
                              {selected ? <Check className="h-3 w-3" /> : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-slate-900">
                                {study.name}
                              </span>
                              <span className="mt-0.5 block text-xs text-slate-500">
                                {study.code} · Bs {Number(study.price).toFixed(2)}
                                {study.bodyPart ? ` · ${study.bodyPart}` : ''}
                              </span>
                              <span className="mt-1 flex flex-wrap gap-1">
                                {study.requiresContrast ? (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                                    Requiere contraste
                                  </span>
                                ) : null}
                                {!study.requiresMedicalOrder ? (
                                  <span className="rounded bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-700">
                                    Sin orden médica
                                  </span>
                                ) : null}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">4. Detalles</h2>
            <div className="mt-3 space-y-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700">
                  Prioridad
                </span>
                <select
                  value={priority}
                  onChange={(event) =>
                    setPriority(event.target.value as ImagingOrderPriority)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="ROUTINE">Rutina</option>
                  <option value="URGENT">Urgente</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700">
                  Indicación clínica
                </span>
                <textarea
                  rows={3}
                  value={clinicalIndication}
                  onChange={(event) => setClinicalIndication(event.target.value)}
                  placeholder="Motivo del estudio, diagnóstico presuntivo o pregunta clínica..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700">
                  Notas / observaciones
                </span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </label>
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                Al guardar se genera automáticamente la orden de servicio
                pendiente de pago. Imagenología podrá realizar el estudio cuando
                exista al menos un adelanto y se complete el checklist de
                seguridad correspondiente.
              </div>
              <Button
                type="button"
                className="w-full"
                disabled={saving}
                onClick={() => void submit()}
              >
                {saving ? (
                  'Creando orden...'
                ) : (
                  <>
                    <ScanLine className="h-4 w-4" /> Crear orden
                  </>
                )}
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function ImagingNewOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      }
    >
      <ImagingNewOrderContent />
    </Suspense>
  );
}

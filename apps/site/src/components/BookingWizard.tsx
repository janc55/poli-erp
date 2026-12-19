'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Phone,
  Stethoscope,
} from 'lucide-react';
import { Barcode } from '@/components/Barcode';
import { siteConfig, whatsappUrl } from '@/content/site';
import { clientApiBase } from '@/lib/public-api';
import { cn, formatDateEs } from '@/lib/utils';

interface PublicSpecialty {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  doctors: Array<{ id: string; firstName: string; lastName: string }>;
}

interface PublicDoctor {
  id: string;
  firstName: string;
  lastName: string;
  title?: string | null;
  biography?: string | null;
  specialties: Array<{ id: string; code: string; name: string }>;
}

interface PublicSlot {
  time: string;
  dateTime: string;
  duration: number;
}

interface BookingRequestResult {
  id: string;
  dateTime: string;
  duration: number;
  status: string;
  requiresConfirmation?: boolean;
  code?: string;
  doctorName: string;
  specialtyName: string;
  patientName: string;
}

class BookingRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${clientApiBase()}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    });
  } catch {
    throw new BookingRequestError(
      'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo nuevamente.',
      0,
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errorPayload = payload as
      | { message?: string | string[]; error?: string }
      | null;
    const rawMessage = errorPayload?.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage[0]
      : rawMessage || errorPayload?.error || 'No se pudo completar la solicitud.';
    if (response.status === 429) {
      throw new BookingRequestError(
        'Demasiados intentos en poco tiempo. Espera unos minutos antes de volver a intentarlo.',
        429,
      );
    }
    throw new BookingRequestError(String(message), response.status);
  }

  return payload as T;
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(base: Date, days: number) {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function dayLabel(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00`);
  return {
    weekday: new Intl.DateTimeFormat('es-BO', { weekday: 'short' }).format(date),
    day: new Intl.DateTimeFormat('es-BO', { day: 'numeric' }).format(date),
    month: new Intl.DateTimeFormat('es-BO', { month: 'short' }).format(date),
  };
}

const STEPS = [
  { id: 1, label: 'Especialidad' },
  { id: 2, label: 'Médico' },
  { id: 3, label: 'Fecha y hora' },
  { id: 4, label: 'Tus datos' },
] as const;

const EMPTY_PATIENT = {
  firstName: '',
  lastName: '',
  dni: '',
  birthDate: '',
  gender: '',
  phone: '',
  email: '',
  reason: '',
  website: '',
};

export function BookingWizard() {
  const searchParams = useSearchParams();
  const [step, setStep] = useState(1);
  const [specialties, setSpecialties] = useState<PublicSpecialty[]>([]);
  const [loadingSpecialties, setLoadingSpecialties] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [specialtyId, setSpecialtyId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(false);

  const [dateKey, setDateKey] = useState('');
  const [slots, setSlots] = useState<PublicSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [isHoliday, setIsHoliday] = useState(false);
  const [slotError, setSlotError] = useState('');
  const [slotRefreshKey, setSlotRefreshKey] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<PublicSlot | null>(null);

  const [patient, setPatient] = useState({ ...EMPTY_PATIENT });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingRequestResult | null>(null);

  const wizardTopRef = useRef<HTMLDivElement | null>(null);
  const prefillApplied = useRef(false);

  const [dateBounds, setDateBounds] = useState<{
    todayKey: string;
    maxDateKey: string;
    quickDates: string[];
  }>({ todayKey: '', maxDateKey: '', quickDates: [] });
  const { todayKey, maxDateKey, quickDates } = dateBounds;

  useEffect(() => {
    const now = new Date();
    const today = localDateKey(now);
    const max = localDateKey(addDays(now, 60));
    const quick: string[] = [];
    for (let offset = 0; quick.length < 6 && offset <= 12; offset += 1) {
      const candidate = addDays(now, offset);
      const weekday = candidate.getDay();
      if (weekday === 0 || weekday === 6) continue;
      quick.push(localDateKey(candidate));
    }
    setDateBounds({ todayKey: today, maxDateKey: max, quickDates: quick });
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingSpecialties(true);
      setLoadError('');
      try {
        const response = await apiFetch<{ success: boolean; data: PublicSpecialty[] }>(
          '/api/public/booking/specialties',
        );
        if (!active) return;
        const list = response.data ?? [];
        setSpecialties(list);
        if (!prefillApplied.current) {
          prefillApplied.current = true;
          const requestedCode = searchParams.get('especialidad')?.toUpperCase();
          const match = requestedCode
            ? list.find((item) => item.code.toUpperCase() === requestedCode)
            : undefined;
          if (match) setSpecialtyId(match.id);
        }
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'No pudimos cargar las especialidades disponibles.',
        );
      } finally {
        if (active) setLoadingSpecialties(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const selectedSpecialty = useMemo(
    () => specialties.find((item) => item.id === specialtyId) ?? null,
    [specialties, specialtyId],
  );
  const selectedDoctor = useMemo(
    () => doctors.find((item) => item.id === doctorId) ?? null,
    [doctors, doctorId],
  );

  const loadDoctors = useCallback(async (nextSpecialtyId: string) => {
    setLoadingDoctors(true);
    setLoadError('');
    setDoctors([]);
    try {
      const response = await apiFetch<{ success: boolean; data: PublicDoctor[] }>(
        `/api/public/booking/doctors?specialtyId=${encodeURIComponent(nextSpecialtyId)}`,
      );
      setDoctors(response.data ?? []);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : 'No pudimos cargar los médicos disponibles.',
      );
    } finally {
      setLoadingDoctors(false);
    }
  }, []);

  useEffect(() => {
    if (step !== 2 || !specialtyId || doctors.length > 0) return;
    void loadDoctors(specialtyId);
  }, [step, specialtyId, doctors.length, loadDoctors]);

  useEffect(() => {
    if (step !== 3 || !doctorId || !dateKey) return;
    let active = true;
    async function loadSlots() {
      setLoadingSlots(true);
      setSlotError('');
      setSlots([]);
      setIsHoliday(false);
      try {
        const response = await apiFetch<{
          success: boolean;
          data: { isHoliday: boolean; slots: PublicSlot[] };
        }>(
          `/api/public/booking/availability?doctorId=${encodeURIComponent(
            doctorId,
          )}&date=${encodeURIComponent(dateKey)}`,
        );
        if (!active) return;
        setIsHoliday(Boolean(response.data?.isHoliday));
        setSlots(response.data?.slots ?? []);
      } catch (error) {
        if (!active) return;
        setSlotError(
          error instanceof Error
            ? error.message
            : 'No pudimos consultar los horarios disponibles.',
        );
      } finally {
        if (active) setLoadingSlots(false);
      }
    }
    void loadSlots();
    return () => {
      active = false;
    };
  }, [step, doctorId, dateKey, slotRefreshKey]);

  function scrollToTop() {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    wizardTopRef.current?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  function goToStep(next: number) {
    setStep(next);
    setLoadError('');
    window.requestAnimationFrame(scrollToTop);
  }

  function chooseSpecialty(id: string) {
    if (id === specialtyId) return;
    setSpecialtyId(id);
    setDoctorId('');
    setDoctors([]);
    setSelectedSlot(null);
  }

  function chooseDoctor(id: string) {
    if (id === doctorId) return;
    setDoctorId(id);
    setSelectedSlot(null);
    setSlots([]);
  }

  function chooseDate(nextDateKey: string) {
    setDateKey(nextDateKey);
    setSelectedSlot(null);
  }

  async function submitBooking(event: React.FormEvent) {
    event.preventDefault();
    setFormError('');
    if (!selectedSlot || !specialtyId || !doctorId) {
      setFormError('Falta seleccionar especialidad, médico u horario.');
      return;
    }
    if (
      patient.firstName.trim().length < 2 ||
      patient.lastName.trim().length < 2 ||
      patient.dni.trim().length < 3
    ) {
      setFormError('Completa nombres, apellidos y documento de identidad.');
      return;
    }
    if (!patient.birthDate || (todayKey && patient.birthDate > todayKey)) {
      setFormError('Ingresa una fecha de nacimiento válida.');
      return;
    }
    if (!patient.gender) {
      setFormError('Selecciona tu género.');
      return;
    }
    if (patient.phone.trim().length < 5) {
      setFormError('Ingresa un número de teléfono válido.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patient.email.trim())) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }
    const payload = {
      doctorId,
      specialtyId,
      dateTime: selectedSlot.dateTime,
      reason: patient.reason.trim() || undefined,
      dni: patient.dni.trim(),
      firstName: patient.firstName.trim(),
      lastName: patient.lastName.trim(),
      birthDate: new Date(`${patient.birthDate}T12:00:00`).toISOString(),
      gender: patient.gender,
      phone: patient.phone.trim(),
      email: patient.email.trim(),
      website: patient.website,
    };

    setSubmitting(true);
    try {
      const response = await apiFetch<{
        success: boolean;
        data: BookingRequestResult;
      }>('/api/public/booking/appointments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setConfirmation(response.data);
      setStep(5);
      window.requestAnimationFrame(scrollToTop);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudo enviar la solicitud. Inténtalo nuevamente.';
      if (error instanceof BookingRequestError && error.status === 409) {
        setSlotError(message);
        setSelectedSlot(null);
        setStep(3);
        setSlotRefreshKey((value) => value + 1);
      } else {
        setFormError(message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  function resetWizard() {
    setConfirmation(null);
    setStep(1);
    setSpecialtyId('');
    setDoctorId('');
    setDoctors([]);
    setDateKey('');
    setSlots([]);
    setSelectedSlot(null);
    setPatient({ ...EMPTY_PATIENT });
    setFormError('');
    setSlotError('');
    setSlotRefreshKey(0);
    window.requestAnimationFrame(scrollToTop);
  }

  const inputClass =
    'w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink placeholder:text-ink-400 focus:border-brand-600';
  const labelClass = 'mb-1.5 block text-sm font-bold text-ink-800';
  const primaryButton =
    'inline-flex items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-6 py-3.5 text-sm font-bold text-white transition-[filter,transform] duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none';
  const secondaryButton =
    'inline-flex items-center justify-center gap-2 rounded-[10px] border border-ink/15 bg-paper px-5 py-3.5 text-sm font-bold text-ink transition-colors hover:bg-mist focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-50';

  return (
    <div ref={wizardTopRef} className="scroll-mt-28">
      {step < 5 ? (
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Pasos de la solicitud de cita">
          {STEPS.map((item) => {
            const done = step > item.id;
            const current = step === item.id;
            return (
              <li
                key={item.id}
                aria-current={current ? 'step' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-lg border px-4 py-3 transition-colors',
                  current && 'border-brand-600 bg-brand-600 text-white',
                  done && 'border-brand-200 bg-brand-50 text-brand-800',
                  !current && !done && 'border-ink/10 bg-paper text-ink-600',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-bold tabular-nums',
                    current && 'bg-white text-brand-700',
                    done && 'bg-brand-600 text-white',
                    !current && !done && 'bg-mist text-ink-600',
                  )}
                >
                  {done ? <Check className="h-4 w-4" aria-hidden="true" /> : `0${item.id}`}
                </span>
                <span className="text-[13px] font-bold">{item.label}</span>
              </li>
            );
          })}
        </ol>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="mt-5 flex flex-col items-start justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-5 py-4 text-sm text-brand-800 sm:flex-row sm:items-center"
        >
          <p>{loadError}</p>
          {step === 1 ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-800"
            >
              Reintentar
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5 overflow-hidden rounded-2xl border border-ink/10 bg-paper">
        <div className="on-brand flex items-center justify-between gap-4 bg-gradient-to-r from-brand-800 to-brand-600 px-5 py-4 text-white sm:px-8">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white">
              {step === 5 ? 'Solicitud enviada' : `Paso ${step} de 4`}
            </p>
            <p className="mt-0.5 truncate font-display text-lg font-semibold tracking-[-0.02em] sm:text-xl">
              {step === 5
                ? 'Pendiente de confirmación'
                : selectedSpecialty?.name ?? 'Solicitud de cita'}
            </p>
          </div>
          <Barcode light className="hidden h-5 w-24 shrink-0 sm:block" />
        </div>

        <div className="p-5 sm:p-8">
          {/* Paso 1 */}
          {step === 1 ? (
            <div>
              <h2 className="text-balance font-display text-[clamp(1.9rem,3.6vw,2.8rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-ink">
                ¿Qué especialidad necesitas?
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-600">
                Mostramos solo las especialidades con médicos activos y
                disponibles para solicitud en línea.
              </p>

              {loadingSpecialties ? (
                <div className="mt-7 space-y-2.5" aria-busy="true">
                  {[0, 1, 2].map((index) => (
                    <div key={index} className="h-20 animate-pulse rounded-xl bg-mist" />
                  ))}
                  <span className="sr-only">Cargando especialidades…</span>
                </div>
              ) : specialties.length === 0 ? (
                <div className="mt-7 rounded-xl border border-dashed border-ink/20 bg-mist p-7 text-center">
                  <Stethoscope className="mx-auto h-8 w-8 text-brand-600" aria-hidden="true" />
                  <h3 className="mt-3 font-display text-xl font-semibold tracking-[-0.02em] text-ink">
                    La solicitud en línea no está disponible en este momento.
                  </h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-600">
                    Comunícate con recepción al {siteConfig.phoneDisplay} o por
                    WhatsApp al {siteConfig.whatsappDisplay} para agendar tu cita.
                  </p>
                  <a
                    href={whatsappUrl('Hola, quisiera agendar una cita médica.')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white"
                  >
                    Escribir por WhatsApp
                  </a>
                </div>
              ) : (
                <div
                  role="radiogroup"
                  aria-label="Especialidades disponibles"
                  className="mt-7 space-y-2.5"
                >
                  {specialties.map((item) => {
                    const active = item.id === specialtyId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => chooseSpecialty(item.id)}
                        className={cn(
                          'group flex w-full items-start gap-4 rounded-xl border p-4 text-left transition-colors duration-200 sm:p-5',
                          active
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-ink/10 bg-paper text-ink hover:bg-mist',
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold',
                            active ? 'bg-brand-700 text-white' : 'bg-mist text-brand-700',
                          )}
                          aria-hidden="true"
                        >
                          {item.name.charAt(0)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center justify-between gap-3">
                            <span className="font-display text-xl font-semibold leading-none tracking-[-0.025em] sm:text-2xl">
                              {item.name}
                            </span>
                            <span
                              className={cn(
                                'rounded-md px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em]',
                                active ? 'bg-brand-700 text-white' : 'bg-mist text-ink-600',
                              )}
                            >
                              {item.doctors.length}{' '}
                              {item.doctors.length === 1 ? 'profesional' : 'profesionales'}
                            </span>
                          </span>
                          {item.description ? (
                            <span
                              className={cn(
                                'mt-2 block text-sm leading-relaxed',
                                active ? 'text-white' : 'text-ink-600',
                              )}
                            >
                              {item.description}
                            </span>
                          ) : null}
                        </span>
                        <span
                          className={cn(
                            'mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                            active
                              ? 'border-white bg-white text-brand-700'
                              : 'border-ink/20 text-transparent',
                          )}
                          aria-hidden="true"
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-8 flex flex-col-reverse gap-3 border-t border-ink/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-ink-600">
                  ¿No encuentras tu especialidad? Escríbenos por WhatsApp al{' '}
                  {siteConfig.whatsappDisplay}.
                </p>
                <button
                  type="button"
                  disabled={!specialtyId}
                  onClick={() => goToStep(2)}
                  className={cn(primaryButton, 'shrink-0')}
                >
                  Elegir médico
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}

          {/* Paso 2 */}
          {step === 2 ? (
            <div>
              <h2 className="text-balance font-display text-[clamp(1.9rem,3.6vw,2.8rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-ink">
                Elige a tu profesional.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-600">
                La disponibilidad de horarios se calcula según la agenda de cada
                médico.
              </p>

              {loadingDoctors ? (
                <div className="mt-7 space-y-2.5" aria-busy="true">
                  {[0, 1].map((index) => (
                    <div key={index} className="h-24 animate-pulse rounded-xl bg-mist" />
                  ))}
                  <span className="sr-only">Cargando médicos…</span>
                </div>
              ) : doctors.length === 0 ? (
                <div className="mt-7 rounded-xl border border-dashed border-ink/20 bg-mist p-7 text-center text-sm text-ink-600">
                  No hay médicos disponibles para esta especialidad en este
                  momento. Vuelve atrás y elige otra especialidad o contáctanos.
                </div>
              ) : (
                <div role="radiogroup" aria-label="Médicos disponibles" className="mt-7 space-y-2.5">
                  {doctors.map((doctor) => {
                    const active = doctor.id === doctorId;
                    const fullName = `${doctor.firstName} ${doctor.lastName}`.trim();
                    return (
                      <button
                        key={doctor.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => chooseDoctor(doctor.id)}
                        className={cn(
                          'flex w-full items-start gap-4 rounded-xl border p-4 text-left transition-colors duration-200 sm:p-5',
                          active
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-ink/10 bg-paper text-ink hover:bg-mist',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold',
                            active ? 'bg-white text-brand-700' : 'bg-mist text-brand-700',
                          )}
                          aria-hidden="true"
                        >
                          {doctor.firstName.charAt(0)}
                          {doctor.lastName.charAt(0)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-display text-xl font-semibold leading-tight tracking-[-0.025em] sm:text-2xl">
                            {doctor.title ? `${doctor.title} ` : ''}
                            {fullName}
                          </span>
                          {doctor.specialties.length > 0 ? (
                            <span
                              className={cn(
                                'mt-2 inline-flex rounded-md px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em]',
                                active ? 'bg-brand-700 text-white' : 'bg-mist text-ink-600',
                              )}
                            >
                              {doctor.specialties.map((s) => s.name).join(' · ')}
                            </span>
                          ) : null}
                          {doctor.biography ? (
                            <span
                              className={cn(
                                'mt-2.5 block text-sm leading-relaxed',
                                active ? 'text-white' : 'text-ink-600',
                              )}
                            >
                              {doctor.biography}
                            </span>
                          ) : null}
                        </span>
                        <span
                          className={cn(
                            'mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                            active
                              ? 'border-white bg-white text-brand-700'
                              : 'border-ink/20 text-transparent',
                          )}
                          aria-hidden="true"
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-8 flex flex-col-reverse gap-3 border-t border-ink/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <button type="button" onClick={() => goToStep(1)} className={secondaryButton}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Especialidad
                </button>
                <button
                  type="button"
                  disabled={!doctorId}
                  onClick={() => goToStep(3)}
                  className={primaryButton}
                >
                  Ver horarios
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}

          {/* Paso 3 */}
          {step === 3 ? (
            <div>
              <h2 className="text-balance font-display text-[clamp(1.9rem,3.6vw,2.8rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-ink">
                Elige fecha y horario.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-600">
                Con {selectedDoctor?.title ? `${selectedDoctor.title} ` : ''}
                {selectedDoctor
                  ? `${selectedDoctor.firstName} ${selectedDoctor.lastName}`.trim()
                  : 'el profesional seleccionado'}
                . Puedes solicitar desde hoy hasta dentro de 60 días.
              </p>

              <div className="mt-7">
                <label htmlFor="booking-date" className={labelClass}>
                  Fecha de la cita
                </label>
                <div className="flex flex-wrap gap-2">
                  {quickDates.map((key) => {
                    const label = dayLabel(key);
                    const active = key === dateKey;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => chooseDate(key)}
                        aria-pressed={active}
                        className={cn(
                          'flex min-w-[72px] flex-col items-center rounded-lg border px-3 py-2.5 text-center transition-colors duration-200',
                          active
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-ink/15 bg-paper text-ink hover:border-brand-600 hover:bg-brand-50',
                        )}
                      >
                        <span
                          className={cn(
                            'text-[10px] font-bold uppercase tracking-[0.08em]',
                            active ? 'text-white' : 'text-ink-600',
                          )}
                        >
                          {label.weekday}
                        </span>
                        <span className="font-display text-xl font-semibold leading-tight">
                          {label.day}
                        </span>
                        <span
                          className={cn(
                            'text-[10px] font-semibold uppercase',
                            active ? 'text-white' : 'text-ink-600',
                          )}
                        >
                          {label.month}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4 flex flex-col gap-2">
                  <input
                    id="booking-date"
                    type="date"
                    value={dateKey}
                    min={todayKey}
                    max={maxDateKey}
                    onChange={(event) => chooseDate(event.target.value)}
                    className="w-full max-w-xs rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm font-semibold text-ink focus:border-brand-600"
                  />
                  <p className="text-xs text-ink-600">
                    También puedes elegir otra fecha dentro de los próximos 60 días.
                  </p>
                </div>
              </div>

              <div className="mt-7" aria-live="polite">
                {!dateKey ? (
                  <div className="rounded-xl border border-dashed border-ink/20 bg-mist px-5 py-8 text-center text-sm text-ink-600">
                    Selecciona una fecha para ver los horarios disponibles.
                  </div>
                ) : loadingSlots ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl border border-ink/10 bg-mist px-5 py-8 text-sm text-ink-600">
                    <Loader2 className="h-4 w-4 animate-spin text-brand-600" aria-hidden="true" />
                    Consultando disponibilidad…
                  </div>
                ) : slotError ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-brand-200 bg-brand-50 px-5 py-4 text-sm font-medium text-brand-800"
                  >
                    {slotError}
                    <button
                      type="button"
                      onClick={() => setSlotRefreshKey((value) => value + 1)}
                      className="ml-2 font-bold underline"
                    >
                      Volver a consultar
                    </button>
                  </div>
                ) : isHoliday ? (
                  <div className="rounded-xl border border-brand-200 bg-brand-50 px-5 py-6 text-sm font-medium text-brand-800">
                    La fecha seleccionada es feriado. Elige otro día para tu atención.
                  </div>
                ) : slots.length === 0 ? (
                  <div className="rounded-xl border border-ink/10 bg-mist px-5 py-7 text-center">
                    <p className="text-sm font-semibold text-ink-800">
                      No hay horarios disponibles para {formatDateEs(dateKey)}.
                    </p>
                    <p className="mt-1 text-xs text-ink-600">
                      Prueba con otra fecha o elige otro profesional.
                    </p>
                  </div>
                ) : (
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-ink-800">
                        Horarios para {formatDateEs(dateKey)}
                      </p>
                      <span className="text-xs tabular-nums text-ink-600">
                        {slots.length} {slots.length === 1 ? 'horario libre' : 'horarios libres'}
                      </span>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="Horarios disponibles"
                      className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5"
                    >
                      {slots.map((slot) => {
                        const active = selectedSlot?.dateTime === slot.dateTime;
                        return (
                          <button
                            key={slot.dateTime}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setSelectedSlot(slot)}
                            className={cn(
                              'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-3 text-sm font-bold tabular-nums transition-colors duration-200',
                              active
                                ? 'border-brand-600 bg-brand-600 text-white'
                                : 'border-ink/15 bg-paper text-ink hover:border-brand-600 hover:bg-brand-50',
                            )}
                          >
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {slot.time}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-8 flex flex-col-reverse gap-3 border-t border-ink/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <button type="button" onClick={() => goToStep(2)} className={secondaryButton}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Médico
                </button>
                <button
                  type="button"
                  disabled={!selectedSlot}
                  onClick={() => goToStep(4)}
                  className={primaryButton}
                >
                  Completar mis datos
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}

          {/* Paso 4 */}
          {step === 4 && selectedSlot ? (
            <form onSubmit={submitBooking} noValidate>
              <h2 className="text-balance font-display text-[clamp(1.9rem,3.6vw,2.8rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-ink">
                Tus datos de paciente.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-600">
                Usaremos tu correo para avisarte cuando recepción revise tu
                solicitud. Si ya eres paciente, no modificaremos tus datos
                registrados.
              </p>

              <div className="mt-7 rounded-xl border border-brand-100 bg-brand-50 p-5 text-ink">
                <div className="grid gap-4 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink">
                      Especialidad
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold leading-tight">
                      {selectedSpecialty?.name}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink">
                      Profesional
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold leading-tight">
                      {selectedDoctor?.title ? `${selectedDoctor.title} ` : ''}
                      {selectedDoctor
                        ? `${selectedDoctor.firstName} ${selectedDoctor.lastName}`.trim()
                        : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink">
                      Fecha y hora
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold leading-tight">
                      {formatDateEs(dateKey)} · {selectedSlot.time}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="mt-4 text-xs font-bold text-brand-700 underline underline-offset-4 hover:text-brand-800"
                >
                  Cambiar horario
                </button>
              </div>

              <div className="mt-7 grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="booking-first-name" className={labelClass}>
                    Nombres *
                  </label>
                  <input
                    id="booking-first-name"
                    name="firstName"
                    autoComplete="given-name"
                    required
                    value={patient.firstName}
                    onChange={(event) =>
                      setPatient({ ...patient, firstName: event.target.value })
                    }
                    className={inputClass}
                    placeholder="Nombres completos…"
                  />
                </div>
                <div>
                  <label htmlFor="booking-last-name" className={labelClass}>
                    Apellidos *
                  </label>
                  <input
                    id="booking-last-name"
                    name="lastName"
                    autoComplete="family-name"
                    required
                    value={patient.lastName}
                    onChange={(event) =>
                      setPatient({ ...patient, lastName: event.target.value })
                    }
                    className={inputClass}
                    placeholder="Apellidos completos…"
                  />
                </div>
                <div>
                  <label htmlFor="booking-dni" className={labelClass}>
                    Documento de identidad (C.I.) *
                  </label>
                  <input
                    id="booking-dni"
                    name="dni"
                    inputMode="numeric"
                    autoComplete="off"
                    required
                    minLength={3}
                    value={patient.dni}
                    onChange={(event) =>
                      setPatient({ ...patient, dni: event.target.value })
                    }
                    className={inputClass}
                    placeholder="Ej. 12345678…"
                  />
                </div>
                <div>
                  <label htmlFor="booking-birth-date" className={labelClass}>
                    Fecha de nacimiento *
                  </label>
                  <input
                    id="booking-birth-date"
                    name="birthDate"
                    type="date"
                    autoComplete="bday"
                    required
                    max={todayKey || undefined}
                    value={patient.birthDate}
                    onChange={(event) =>
                      setPatient({ ...patient, birthDate: event.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="booking-gender" className={labelClass}>
                    Género *
                  </label>
                  <select
                    id="booking-gender"
                    name="gender"
                    required
                    value={patient.gender}
                    onChange={(event) =>
                      setPatient({ ...patient, gender: event.target.value })
                    }
                    className={inputClass}
                  >
                    <option value="">Selecciona…</option>
                    <option value="FEMALE">Femenino</option>
                    <option value="MALE">Masculino</option>
                    <option value="OTHER">Otro</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="booking-phone" className={labelClass}>
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    id="booking-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    minLength={5}
                    value={patient.phone}
                    onChange={(event) =>
                      setPatient({ ...patient, phone: event.target.value })
                    }
                    className={inputClass}
                    placeholder="Ej. 71847037…"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="booking-email" className={labelClass}>
                    Correo electrónico *
                  </label>
                  <input
                    id="booking-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    required
                    value={patient.email}
                    onChange={(event) =>
                      setPatient({ ...patient, email: event.target.value })
                    }
                    className={inputClass}
                    placeholder="tucorreo@ejemplo.com…"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="booking-reason" className={labelClass}>
                    Motivo de consulta (opcional)
                  </label>
                  <textarea
                    id="booking-reason"
                    name="reason"
                    rows={3}
                    value={patient.reason}
                    onChange={(event) =>
                      setPatient({ ...patient, reason: event.target.value })
                    }
                    className={inputClass}
                    placeholder="Describe brevemente el motivo de tu consulta…"
                  />
                </div>
                <div className="hidden sm:col-span-2" aria-hidden="true">
                  <label htmlFor="booking-website">No completar este campo</label>
                  <input
                    id="booking-website"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={patient.website}
                    onChange={(event) =>
                      setPatient({ ...patient, website: event.target.value })
                    }
                  />
                </div>
              </div>

              <div className="mt-6 rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm leading-relaxed text-brand-800">
                <strong>Tu cita quedará pendiente de confirmación.</strong>{' '}
                Recepción revisará la disponibilidad y te contactará por correo
                o WhatsApp. No es una cita confirmada hasta que nuestro equipo
                te lo indique.
              </div>

              {formError ? (
                <p
                  role="alert"
                  className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
                >
                  {formError}
                </p>
              ) : null}

              <p className="mt-5 text-xs leading-relaxed text-ink-600">
                Al enviar aceptas que te contactemos por correo, teléfono o
                WhatsApp para gestionar tu solicitud. Tus datos se tratan de
                forma confidencial; consulta nuestra{' '}
                <a href="/privacidad" className="font-bold underline">
                  política de privacidad
                </a>
                .
              </p>

              <div className="mt-8 flex flex-col-reverse gap-3 border-t border-ink/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => goToStep(3)}
                  className={secondaryButton}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Volver
                </button>
                <button type="submit" disabled={submitting} className={primaryButton}>
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  )}
                  {submitting ? 'Enviando solicitud…' : 'Enviar solicitud de cita'}
                </button>
              </div>
            </form>
          ) : null}

          {/* Paso 5: solicitud recibida */}
          {step === 5 && confirmation ? (
            <div role="status" aria-live="polite">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-white">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </span>
              <h2 className="mt-5 text-balance font-display text-[clamp(2rem,3.8vw,3rem)] font-semibold leading-[0.95] tracking-[-0.035em] text-ink">
                Solicitud recibida.
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-ink">
                Recibimos tu solicitud de cita. <strong className="text-ink">Recepción la revisará y te confirmará</strong>{' '}
                por correo o WhatsApp. Hasta entonces, la cita está pendiente de
                confirmación.
              </p>

              <div className="mt-7 grid gap-5 overflow-hidden rounded-2xl border border-ink/10 bg-mist sm:grid-cols-[1fr_230px]">
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-brand-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-white">
                      Pendiente de confirmación
                    </span>
                    {confirmation.code ? (
                      <span className="rounded-md bg-paper px-2.5 py-1 text-xs font-bold tabular-nums text-ink-700 ring-1 ring-ink/10">
                        Código {confirmation.code}
                      </span>
                    ) : null}
                  </div>
                  <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-600">
                        Paciente
                      </dt>
                      <dd className="mt-1 font-semibold text-ink">{confirmation.patientName}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-600">
                        Especialidad
                      </dt>
                      <dd className="mt-1 font-semibold text-ink">
                        {confirmation.specialtyName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-600">
                        Profesional
                      </dt>
                      <dd className="mt-1 font-semibold text-ink">{confirmation.doctorName}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-600">
                        Fecha y hora solicitada
                      </dt>
                      <dd className="mt-1 font-semibold text-ink">
                        {formatDateEs(confirmation.dateTime, true)}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-5 flex items-start gap-2 border-t border-ink/10 pt-4 text-xs leading-relaxed text-ink-600">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                    {siteConfig.address}
                  </p>
                </div>
                <div className="on-brand flex flex-col justify-between bg-gradient-to-br from-brand-800 to-brand-600 p-5 text-white">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white">
                      Pase de solicitud
                    </p>
                    <p className="mt-2 font-display text-2xl font-semibold leading-none tracking-[-0.03em]">
                      UNIOR
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-white">
                      Guarda este código para consultar por tu cita.
                    </p>
                  </div>
                  <div className="mt-5">
                    <p className="font-mono text-2xl font-bold tracking-[0.08em] text-white">
                      {confirmation.code ?? confirmation.id.slice(0, 8).toUpperCase()}
                    </p>
                    <Barcode light className="mt-3 h-6 w-full" />
                  </div>
                </div>
              </div>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <a
                  href={whatsappUrl(
                    `Hola, envié una solicitud de cita de ${confirmation.specialtyName} para el ${formatDateEs(confirmation.dateTime, true)}${confirmation.code ? ` con código ${confirmation.code}` : ''}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={primaryButton}
                >
                  Consultar por WhatsApp
                </a>
                <button type="button" onClick={resetWizard} className={secondaryButton}>
                  Enviar otra solicitud
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {step < 5 ? (
        <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-xl border border-ink/10 bg-paper px-5 py-4 text-sm text-ink-600 sm:flex-row sm:items-center">
          <span>¿Prefieres agendar por teléfono o WhatsApp?</span>
          <span className="flex flex-wrap items-center gap-5">
            <a
              href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
              className="inline-flex items-center gap-1.5 font-bold text-ink transition-colors hover:text-brand-700"
            >
              <Phone className="h-4 w-4 text-brand-600" aria-hidden="true" />
              {siteConfig.phoneDisplay}
            </a>
            <a
              href={whatsappUrl('Hola, necesito ayuda para agendar una cita.')}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-brand-700 transition-colors hover:text-brand-800"
            >
              WhatsApp {siteConfig.whatsappDisplay}
            </a>
          </span>
        </div>
      ) : null}
    </div>
  );
}

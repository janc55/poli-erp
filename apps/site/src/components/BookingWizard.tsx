'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
  User,
  UserRound,
} from 'lucide-react';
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

interface BookingConfirmation {
  id: string;
  dateTime: string;
  duration: number;
  status: string;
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
        'Demasiados intentos en poco tiempo. Espera un minuto antes de volver a intentarlo.',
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
  { id: 1, label: 'Especialidad', icon: Stethoscope },
  { id: 2, label: 'Médico', icon: UserRound },
  { id: 3, label: 'Fecha y hora', icon: CalendarDays },
  { id: 4, label: 'Tus datos', icon: User },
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
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(
    null,
  );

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
        const response = await apiFetch<{
          success: boolean;
          data: PublicSpecialty[];
        }>('/api/public/booking/specialties');
        if (!active) return;
        const list = response.data ?? [];
        setSpecialties(list);

        if (!prefillApplied.current) {
          prefillApplied.current = true;
          const requestedCode = searchParams.get('especialidad')?.toUpperCase();
          const match = requestedCode
            ? list.find((item) => item.code.toUpperCase() === requestedCode)
            : undefined;
          if (match) {
            setSpecialtyId(match.id);
          }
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
    if (step !== 2 || !specialtyId) return;
    if (doctors.length > 0) return;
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
    wizardTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      setFormError('Falta seleccionar especialidad, médico o horario.');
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
        data: BookingConfirmation;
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
          : 'No se pudo completar la reserva. Inténtalo nuevamente.';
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

  return (
    <div ref={wizardTopRef} className="scroll-mt-28">
      {/* Progreso */}
      {step < 5 ? (
        <ol
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          aria-label="Pasos para reservar tu cita"
        >
          {STEPS.map((item) => {
            const Icon = item.icon;
            const done = step > item.id;
            const current = step === item.id;
            return (
              <li
                key={item.id}
                aria-current={current ? 'step' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors',
                  current && 'border-brand-300 bg-white shadow-sm',
                  done && 'border-brand-100 bg-brand-50/60',
                  !current && !done && 'border-ink-100 bg-white/50',
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                    current && 'bg-brand-600 text-white',
                    done && 'bg-brand-100 text-brand-700',
                    !current && !done && 'bg-ink-100 text-ink-500',
                  )}
                >
                  {done ? <Check className="h-4 w-4" aria-hidden="true" /> : item.id}
                </span>
                <span
                  className={cn(
                    'text-sm font-semibold',
                    current || done ? 'text-ink-900' : 'text-ink-500',
                  )}
                >
                  {item.label}
                </span>
                <Icon
                  className="ml-auto hidden h-4 w-4 text-ink-300 sm:block"
                  aria-hidden="true"
                />
              </li>
            );
          })}
        </ol>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800 sm:flex-row sm:items-center"
        >
          <p>{loadError}</p>
          {step === 1 ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              Reintentar
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 rounded-3xl border border-ink-100 bg-white p-5 shadow-soft sm:p-8">
        {/* Paso 1: especialidad */}
        {step === 1 ? (
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
                  Paso 1 de 4
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-ink-900">
                  ¿Qué especialidad necesitas?
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
                  Mostramos solo las especialidades con médicos activos y
                  disponibles para reserva en línea.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Disponibilidad real
              </span>
            </div>

            {loadingSpecialties ? (
              <div className="mt-8 grid gap-3 sm:grid-cols-2" aria-busy="true">
                {[0, 1, 2, 3].map((index) => (
                  <div
                    key={index}
                    className="h-24 animate-pulse rounded-2xl bg-ink-50"
                  />
                ))}
                <span className="sr-only">Cargando especialidades…</span>
              </div>
            ) : specialties.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-dashed border-ink-200 bg-cream p-8 text-center">
                <Stethoscope
                  className="mx-auto h-8 w-8 text-brand-400"
                  aria-hidden="true"
                />
                <h3 className="mt-3 font-display text-lg font-semibold text-ink-900">
                  La reserva en línea no está disponible en este momento
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-600">
                  Comunícate con recepción al {siteConfig.phoneDisplay} o por
                  WhatsApp al {siteConfig.whatsappDisplay} para agendar tu cita.
                </p>
                <a
                  href={whatsappUrl('Hola, quisiera agendar una cita médica.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Escribir por WhatsApp
                </a>
              </div>
            ) : (
              <div
                role="radiogroup"
                aria-label="Especialidades disponibles"
                className="mt-7 grid gap-3 sm:grid-cols-2"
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
                        'group flex items-start gap-4 rounded-2xl border p-5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2',
                        active
                          ? 'border-brand-500 bg-brand-50/70 shadow-sm ring-1 ring-brand-500'
                          : 'border-ink-100 bg-white hover:border-brand-200 hover:bg-brand-50/30',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors',
                          active
                            ? 'bg-brand-600 text-white'
                            : 'bg-brand-50 text-brand-700 group-hover:bg-brand-100',
                        )}
                      >
                        <Stethoscope className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-3">
                          <span className="font-display text-base font-semibold text-ink-900">
                            {item.name}
                          </span>
                          <span
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                              active
                                ? 'border-brand-600 bg-brand-600 text-white'
                                : 'border-ink-200 bg-white text-transparent',
                            )}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                        </span>
                        {item.description ? (
                          <span className="mt-1.5 block text-sm leading-relaxed text-ink-500">
                            {item.description}
                          </span>
                        ) : null}
                        <span className="mt-3 inline-flex rounded-full bg-white px-2.5 py-1 text-xs font-medium text-ink-600 ring-1 ring-ink-100">
                          {item.doctors.length}{' '}
                          {item.doctors.length === 1
                            ? 'profesional disponible'
                            : 'profesionales disponibles'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-8 flex flex-col-reverse gap-3 border-t border-ink-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-500">
                ¿No encuentras tu especialidad? Escríbenos por WhatsApp.
              </p>
              <button
                type="button"
                disabled={!specialtyId}
                onClick={() => goToStep(2)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-card transition-all hover:from-brand-700 hover:to-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Elegir médico
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Paso 2: médico */}
        {step === 2 ? (
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
              Paso 2 de 4 · {selectedSpecialty?.name}
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-ink-900">
              Elige al profesional que te atenderá
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
              La disponibilidad de horarios se calcula según la agenda de cada
              médico.
            </p>

            {loadingDoctors ? (
              <div className="mt-7 space-y-3" aria-busy="true">
                {[0, 1].map((index) => (
                  <div
                    key={index}
                    className="h-28 animate-pulse rounded-2xl bg-ink-50"
                  />
                ))}
                <span className="sr-only">Cargando médicos…</span>
              </div>
            ) : doctors.length === 0 ? (
              <div className="mt-7 rounded-2xl border border-dashed border-ink-200 bg-cream p-7 text-center text-sm text-ink-600">
                No hay médicos disponibles para esta especialidad en este momento.
                Vuelve atrás y elige otra especialidad o contáctanos.
              </div>
            ) : (
              <div
                role="radiogroup"
                aria-label="Médicos disponibles"
                className="mt-7 space-y-3"
              >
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
                        'flex w-full items-start gap-4 rounded-2xl border p-5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2',
                        active
                          ? 'border-brand-500 bg-brand-50/70 shadow-sm ring-1 ring-brand-500'
                          : 'border-ink-100 bg-white hover:border-brand-200 hover:bg-brand-50/30',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold',
                          active
                            ? 'bg-brand-600 text-white'
                            : 'bg-brand-50 text-brand-700',
                        )}
                        aria-hidden="true"
                      >
                        {doctor.firstName.charAt(0)}
                        {doctor.lastName.charAt(0)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-lg font-semibold text-ink-900">
                            {doctor.title ? `${doctor.title} ` : ''}
                            {fullName}
                          </span>
                          {doctor.specialties.length > 0 ? (
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-ink-600 ring-1 ring-ink-100">
                              {doctor.specialties.map((s) => s.name).join(' · ')}
                            </span>
                          ) : null}
                        </span>
                        {doctor.biography ? (
                          <span className="mt-2 block text-sm leading-relaxed text-ink-500">
                            {doctor.biography}
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          'mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                          active
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-ink-200 bg-white text-transparent',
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

            <div className="mt-8 flex flex-col-reverse gap-3 border-t border-ink-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Especialidad
              </button>
              <button
                type="button"
                disabled={!doctorId}
                onClick={() => goToStep(3)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-card transition-all hover:from-brand-700 hover:to-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Ver horarios
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Paso 3: fecha y hora */}
        {step === 3 ? (
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
              Paso 3 de 4 · {selectedSpecialty?.name}
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-ink-900">
              Elige fecha y horario
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
              Con {selectedDoctor?.title ? `${selectedDoctor.title} ` : ''}
              {selectedDoctor
                ? `${selectedDoctor.firstName} ${selectedDoctor.lastName}`.trim()
                : 'el profesional seleccionado'}
              . Puedes reservar desde hoy hasta dentro de 60 días.
            </p>

            <div className="mt-7">
              <label
                htmlFor="booking-date"
                className="mb-2 block text-sm font-medium text-ink-800"
              >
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
                        'flex min-w-[72px] flex-col items-center rounded-xl border px-3 py-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2',
                        active
                          ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                          : 'border-ink-200 bg-white text-ink-700 hover:border-brand-200 hover:bg-brand-50',
                      )}
                    >
                      <span
                        className={cn(
                          'text-[11px] font-medium uppercase tracking-wide',
                          active ? 'text-white/80' : 'text-ink-400',
                        )}
                      >
                        {label.weekday}
                      </span>
                      <span className="font-display text-lg font-semibold leading-tight">
                        {label.day}
                      </span>
                      <span
                        className={cn(
                          'text-[11px]',
                          active ? 'text-white/80' : 'text-ink-400',
                        )}
                      >
                        {label.month}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-col gap-1.5">
                <input
                  id="booking-date"
                  type="date"
                  value={dateKey}
                  min={todayKey}
                  max={maxDateKey}
                  onChange={(event) => chooseDate(event.target.value)}
                  className="w-full max-w-xs rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
                <p className="text-xs text-ink-400">
                  También puedes elegir otra fecha dentro de los próximos 60 días.
                </p>
              </div>
            </div>

            <div className="mt-7" aria-live="polite">
              {!dateKey ? (
                <div className="rounded-2xl border border-dashed border-ink-200 bg-cream px-5 py-8 text-center text-sm text-ink-500">
                  Selecciona una fecha para ver los horarios disponibles.
                </div>
              ) : loadingSlots ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-ink-100 bg-cream px-5 py-8 text-sm text-ink-500">
                  <Loader2
                    className="h-4 w-4 animate-spin text-brand-600"
                    aria-hidden="true"
                  />
                  Consultando disponibilidad…
                </div>
              ) : slotError ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
                >
                  {slotError}
                </div>
              ) : isHoliday ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-6 text-sm text-amber-800">
                  La fecha seleccionada es feriado. Elige otro día para tu cita.
                </div>
              ) : slots.length === 0 ? (
                <div className="rounded-2xl border border-ink-100 bg-cream px-5 py-7 text-center">
                  <p className="text-sm font-medium text-ink-800">
                    No hay horarios disponibles para {formatDateEs(dateKey)}.
                  </p>
                  <p className="mt-1 text-xs text-ink-500">
                    Prueba con otra fecha o elige otro profesional.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-ink-800">
                      Horarios para {formatDateEs(dateKey)}
                    </p>
                    <span className="text-xs text-ink-400">
                      {slots.length}{' '}
                      {slots.length === 1 ? 'horario libre' : 'horarios libres'}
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
                            'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2',
                            active
                              ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                              : 'border-ink-200 bg-white text-ink-700 hover:border-brand-300 hover:bg-brand-50',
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

            <div className="mt-8 flex flex-col-reverse gap-3 border-t border-ink-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Médico
              </button>
              <button
                type="button"
                disabled={!selectedSlot}
                onClick={() => goToStep(4)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-card transition-all hover:from-brand-700 hover:to-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Completar mis datos
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Paso 4: datos */}
        {step === 4 && selectedSlot ? (
          <form onSubmit={submitBooking} noValidate>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
              Paso 4 de 4 · Confirmar reserva
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-ink-900">
              Tus datos de paciente
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
              Usaremos tu correo para enviarte la confirmación de la cita. Si ya
              eres paciente del policonsultorio, no modificaremos tus datos
              registrados.
            </p>

            <div className="mt-7 rounded-2xl border border-brand-100 bg-brand-50/60 p-4 sm:p-5">
              <div className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-400">
                    Especialidad
                  </p>
                  <p className="mt-1 font-semibold text-ink-900">
                    {selectedSpecialty?.name}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-400">
                    Profesional
                  </p>
                  <p className="mt-1 font-semibold text-ink-900">
                    {selectedDoctor?.title ? `${selectedDoctor.title} ` : ''}
                    {selectedDoctor
                      ? `${selectedDoctor.firstName} ${selectedDoctor.lastName}`.trim()
                      : ''}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-400">
                    Fecha y hora
                  </p>
                  <p className="mt-1 font-semibold text-ink-900">
                    {formatDateEs(dateKey)} · {selectedSlot.time}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => goToStep(3)}
                className="mt-3 text-xs font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Cambiar horario
              </button>
            </div>

            <div className="mt-7 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="booking-first-name"
                  className="mb-1.5 block text-sm font-medium text-ink-800"
                >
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
                  className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  placeholder="Nombres completos"
                />
              </div>
              <div>
                <label
                  htmlFor="booking-last-name"
                  className="mb-1.5 block text-sm font-medium text-ink-800"
                >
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
                  className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  placeholder="Apellidos completos"
                />
              </div>
              <div>
                <label
                  htmlFor="booking-dni"
                  className="mb-1.5 block text-sm font-medium text-ink-800"
                >
                  Documento de identidad (C.I.) *
                </label>
                <input
                  id="booking-dni"
                  name="dni"
                  required
                  minLength={3}
                  value={patient.dni}
                  onChange={(event) =>
                    setPatient({ ...patient, dni: event.target.value })
                  }
                  className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  placeholder="Ej. 12345678"
                />
              </div>
              <div>
                <label
                  htmlFor="booking-birth-date"
                  className="mb-1.5 block text-sm font-medium text-ink-800"
                >
                  Fecha de nacimiento *
                </label>
                <input
                  id="booking-birth-date"
                  name="birthDate"
                  type="date"
                  autoComplete="bday"
                  required
                  max={todayKey}
                  value={patient.birthDate}
                  onChange={(event) =>
                    setPatient({ ...patient, birthDate: event.target.value })
                  }
                  className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <div>
                <label
                  htmlFor="booking-gender"
                  className="mb-1.5 block text-sm font-medium text-ink-800"
                >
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
                  className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                >
                  <option value="">Selecciona</option>
                  <option value="FEMALE">Femenino</option>
                  <option value="MALE">Masculino</option>
                  <option value="OTHER">Otro</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="booking-phone"
                  className="mb-1.5 block text-sm font-medium text-ink-800"
                >
                  Teléfono / WhatsApp *
                </label>
                <input
                  id="booking-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  minLength={5}
                  value={patient.phone}
                  onChange={(event) =>
                    setPatient({ ...patient, phone: event.target.value })
                  }
                  className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  placeholder="Ej. 71847037"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="booking-email"
                  className="mb-1.5 block text-sm font-medium text-ink-800"
                >
                  Correo electrónico *
                </label>
                <input
                  id="booking-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={patient.email}
                  onChange={(event) =>
                    setPatient({ ...patient, email: event.target.value })
                  }
                  className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  placeholder="tucorreo@ejemplo.com"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="booking-reason"
                  className="mb-1.5 block text-sm font-medium text-ink-800"
                >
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
                  className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  placeholder="Describe brevemente el motivo de tu consulta"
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

            {formError ? (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {formError}
              </p>
            ) : null}

            <p className="mt-5 text-xs leading-relaxed text-ink-400">
              Al confirmar aceptas que te contactemos por correo, teléfono o
              WhatsApp para gestionar tu cita. Tus datos se tratan de forma
              confidencial. Consulta nuestra política de privacidad.
            </p>

            <div className="mt-8 flex flex-col-reverse gap-3 border-t border-ink-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                disabled={submitting}
                onClick={() => goToStep(3)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Volver
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-6 py-3 text-sm font-semibold text-white shadow-card transition-all hover:from-brand-700 hover:to-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                )}
                {submitting ? 'Confirmando reserva…' : 'Confirmar cita'}
              </button>
            </div>
          </form>
        ) : null}

        {/* Paso 5: confirmación */}
        {step === 5 && confirmation ? (
          <div role="status" aria-live="polite" className="text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </span>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
              Cita confirmada
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-ink-900 sm:text-3xl">
              ¡Tu cita fue reservada con éxito!
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-ink-600">
              Te enviamos la confirmación al correo indicado. Guarda los datos de
              tu cita y acude con tu documento de identidad.
            </p>

            <div className="mx-auto mt-7 max-w-lg rounded-2xl border border-ink-100 bg-cream p-5 text-left sm:p-6">
              <dl className="space-y-4 text-sm">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-ink-400">
                    Paciente
                  </dt>
                  <dd className="mt-1 font-semibold text-ink-900">
                    {confirmation.patientName}
                  </dd>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-400">
                      Especialidad
                    </dt>
                    <dd className="mt-1 font-semibold text-ink-900">
                      {confirmation.specialtyName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-400">
                      Profesional
                    </dt>
                    <dd className="mt-1 font-semibold text-ink-900">
                      {confirmation.doctorName}
                    </dd>
                  </div>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-ink-400">
                    Fecha y hora
                  </dt>
                  <dd className="mt-1 font-semibold text-ink-900">
                    {formatDateEs(confirmation.dateTime, true)}
                  </dd>
                </div>
                <div className="flex items-start gap-2 border-t border-ink-100 pt-4 text-xs text-ink-500">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <span>{siteConfig.address}</span>
                </div>
              </dl>
            </div>

            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <a
                href={whatsappUrl(
                  `Hola, acabo de reservar una cita de ${confirmation.specialtyName} para el ${formatDateEs(confirmation.dateTime, true)}.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Consultar por WhatsApp
              </a>
              <button
                type="button"
                onClick={resetWizard}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Reservar otra cita
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Ayuda */}
      {step < 5 ? (
        <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-ink-100 bg-white/70 px-5 py-4 text-sm text-ink-600 sm:flex-row sm:items-center">
          <span>¿Prefieres agendar por teléfono o WhatsApp?</span>
          <span className="flex flex-wrap items-center gap-4">
            <a
              href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
              className="inline-flex items-center gap-1.5 font-semibold text-ink-800 hover:text-brand-700"
            >
              <Phone className="h-4 w-4 text-brand-600" aria-hidden="true" />
              {siteConfig.phoneDisplay}
            </a>
            <a
              href={whatsappUrl('Hola, necesito ayuda para agendar una cita.')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:text-brand-800"
            >
              WhatsApp {siteConfig.whatsappDisplay}
            </a>
          </span>
        </div>
      ) : null}
    </div>
  );
}

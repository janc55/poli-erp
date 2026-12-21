'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Banknote,
  BarChart3,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  Clock,
  FileText,
  FlaskConical,
  ScanLine,
  MonitorPlay,
  Package,
  Receipt,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import { formatCurrency, statusColor, statusLabel } from '@/lib/format';
import { hasAnyRole } from '@/lib/roles';
import { cn } from '@/lib/utils';

type Icon = React.ComponentType<{ className?: string }>;

interface DashboardStats {
  patientsToday: number;
  appointmentsToday: number;
  waitingQueue: number;
  pendingBilling: number | null;
  todayRevenue: number | null;
  activeDoctors: number;
  newPatientsToday: number | null;
  pendingLabOrders: number;
  pendingImagingOrders: number;
  appointmentsByStatus: {
    scheduled: number;
    confirmed: number;
    checkedIn: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    noShow: number;
  };
}

interface TodayAppointment {
  id: string;
  dateTime?: string;
  status?: string;
  patient?: {
    firstName?: string;
    lastName?: string;
    fullName?: string;
  };
  doctor?: {
    firstName?: string;
    lastName?: string;
    fullName?: string;
  };
  specialty?: { name?: string };
}

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Administrador',
  DOCTOR: 'Médico',
  NURSE: 'Enfermería',
  RECEPTION: 'Recepción',
  ACCOUNTING: 'Contabilidad',
  PHARMACY: 'Farmacia',
  LAB: 'Laboratorio',
  IMAGING: 'Imagenología',
  PATIENT: 'Paciente',
};

const APPOINTMENT_VIEW_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'RECEPTION',
  'NURSE',
  'DOCTOR',
];

const CARD_KEYS_BY_ROLE: Record<string, string[]> = {
  SUPER_ADMIN: [
    'appointmentsToday',
    'patientsToday',
    'waitingQueue',
    'newPatientsToday',
    'pendingBilling',
    'todayRevenue',
  ],
  ADMIN: [
    'appointmentsToday',
    'patientsToday',
    'waitingQueue',
    'newPatientsToday',
    'pendingBilling',
    'todayRevenue',
  ],
  RECEPTION: [
    'appointmentsToday',
    'patientsToday',
    'waitingQueue',
    'newPatientsToday',
    'pendingBilling',
  ],
  DOCTOR: [
    'appointmentsToday',
    'patientsToday',
    'waitingQueue',
    'pendingLabOrders',
    'pendingImagingOrders',
  ],
  NURSE: ['appointmentsToday', 'patientsToday', 'waitingQueue', 'newPatientsToday'],
  ACCOUNTING: ['pendingBilling', 'todayRevenue', 'appointmentsToday', 'patientsToday'],
  LAB: ['pendingLabOrders'],
  IMAGING: ['pendingImagingOrders'],
  PHARMACY: [],
};

const CARD_DEFS: Record<
  string,
  { label: string; icon: Icon; tone: string; format?: 'currency' }
> = {
  appointmentsToday: {
    label: 'Citas hoy',
    icon: CalendarDays,
    tone: 'bg-primary-50 text-primary-600',
  },
  patientsToday: {
    label: 'Atendidos hoy',
    icon: UserCheck,
    tone: 'bg-green-50 text-green-600',
  },
  waitingQueue: {
    label: 'En cola OPD',
    icon: Clock,
    tone: 'bg-amber-50 text-amber-600',
  },
  newPatientsToday: {
    label: 'Pacientes nuevos',
    icon: UserPlus,
    tone: 'bg-blue-50 text-blue-600',
  },
  pendingBilling: {
    label: 'Facturas pendientes',
    icon: Receipt,
    tone: 'bg-red-50 text-red-600',
  },
  todayRevenue: {
    label: 'Ingresos de hoy',
    icon: TrendingUp,
    tone: 'bg-emerald-50 text-emerald-600',
    format: 'currency',
  },
  pendingLabOrders: {
    label: 'Laboratorio pendiente',
    icon: FlaskConical,
    tone: 'bg-purple-50 text-purple-600',
  },
  pendingImagingOrders: {
    label: 'Imagenología pendiente',
    icon: ScanLine,
    tone: 'bg-cyan-50 text-cyan-600',
  },
  activeDoctors: {
    label: 'Equipo activo',
    icon: Users,
    tone: 'bg-slate-100 text-slate-600',
  },
};

const ACTION_DEFS: Record<
  string,
  { href: string; label: string; description: string; icon: Icon }
> = {
  newAppointment: {
    href: '/appointments?new=1',
    label: 'Nueva cita',
    description: 'Agendar una cita',
    icon: CalendarPlus,
  },
  newPatient: {
    href: '/patients?new=1',
    label: 'Nuevo paciente',
    description: 'Registrar un paciente',
    icon: UserPlus,
  },
  queue: {
    href: '/queue',
    label: 'Cola OPD',
    description: 'Gestionar la sala de espera',
    icon: MonitorPlay,
  },
  appointments: {
    href: '/appointments',
    label: 'Agenda de citas',
    description: 'Ver la agenda del día',
    icon: CalendarDays,
  },
  serviceOrders: {
    href: '/service-orders',
    label: 'Órdenes de servicio',
    description: 'Crear y cobrar órdenes',
    icon: ClipboardList,
  },
  receipts: {
    href: '/receipts',
    label: 'Recibos',
    description: 'Emitir y consultar recibos',
    icon: Receipt,
  },
  cash: {
    href: '/cash-sessions',
    label: 'Caja y vales',
    description: 'Abrir caja y registrar movimientos',
    icon: Banknote,
  },
  medicalRecords: {
    href: '/medical-records',
    label: 'Historias clínicas',
    description: 'Consultar y registrar atenciones',
    icon: FileText,
  },
  patients: {
    href: '/patients',
    label: 'Pacientes',
    description: 'Consultar pacientes',
    icon: Users,
  },
  reports: {
    href: '/reports',
    label: 'Reportes',
    description: 'Indicadores clínicos y operativos',
    icon: BarChart3,
  },
  inventory: {
    href: '/inventory',
    label: 'Inventario',
    description: 'Stock y movimientos',
    icon: Package,
  },
  accounting: {
    href: '/accounting',
    label: 'Contabilidad',
    description: 'Asientos y estados financieros',
    icon: Wallet,
  },
  laboratory: {
    href: '/lab-orders',
    label: 'Laboratorio',
    description: 'Órdenes, muestras y resultados',
    icon: FlaskConical,
  },
  imaging: {
    href: '/imaging-orders',
    label: 'Imagenología',
    description: 'Órdenes, estudios e informes',
    icon: ScanLine,
  },
};

const ACTION_KEYS_BY_ROLE: Record<string, string[]> = {
  SUPER_ADMIN: [
    'newAppointment',
    'newPatient',
    'queue',
    'laboratory',
    'serviceOrders',
    'cash',
  ],
  ADMIN: [
    'newAppointment',
    'newPatient',
    'queue',
    'laboratory',
    'serviceOrders',
    'cash',
  ],
  RECEPTION: [
    'newAppointment',
    'newPatient',
    'queue',
    'laboratory',
    'serviceOrders',
    'cash',
  ],
  DOCTOR: ['appointments', 'medicalRecords', 'laboratory', 'imaging', 'reports'],
  NURSE: ['newPatient', 'appointments', 'queue', 'medicalRecords', 'inventory'],
  ACCOUNTING: ['laboratory', 'imaging', 'serviceOrders', 'receipts', 'reports', 'accounting'],
  LAB: ['laboratory', 'medicalRecords', 'reports', 'patients'],
  IMAGING: ['imaging', 'medicalRecords', 'reports', 'patients'],
  PHARMACY: ['inventory', 'patients'],
};

const STATUS_ITEMS: Array<{
  key: keyof DashboardStats['appointmentsByStatus'];
  label: string;
  color: string;
}> = [
  { key: 'scheduled', label: 'Programadas', color: 'bg-slate-400' },
  { key: 'confirmed', label: 'Confirmadas', color: 'bg-blue-500' },
  { key: 'checkedIn', label: 'En espera', color: 'bg-amber-500' },
  { key: 'inProgress', label: 'En consulta', color: 'bg-purple-500' },
  { key: 'completed', label: 'Completadas', color: 'bg-green-500' },
  { key: 'cancelled', label: 'Canceladas', color: 'bg-red-400' },
  { key: 'noShow', label: 'No asistió', color: 'bg-gray-400' },
];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function timeLabel(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-BO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/La_Paz',
  }).format(date);
}

function patientName(appointment: TodayAppointment) {
  if (appointment.patient?.fullName) return appointment.patient.fullName;
  if (appointment.patient) {
    return `${appointment.patient.firstName ?? ''} ${
      appointment.patient.lastName ?? ''
    }`.trim();
  }
  return 'Paciente';
}

function doctorName(appointment: TodayAppointment) {
  if (appointment.doctor?.fullName) return appointment.doctor.fullName;
  if (appointment.doctor) {
    return `${appointment.doctor.firstName ?? ''} ${
      appointment.doctor.lastName ?? ''
    }`.trim();
  }
  return '';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const isDoctor = role === 'DOCTOR';
  const canSeeAppointments = hasAnyRole(role, APPOINTMENT_VIEW_ROLES);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [todayAppointments, setTodayAppointments] = useState<TodayAppointment[]>(
    [],
  );

  useEffect(() => {
    let active = true;
    api.reports
      .dashboard()
      .then((response) => {
        if (active) setStats(response.data);
      })
      .catch(console.error);

    if (canSeeAppointments) {
      api.appointments
        .today()
        .then((response) => {
          if (active) {
            setTodayAppointments(
              Array.isArray(response.data)
                ? (response.data as unknown as TodayAppointment[])
                : [],
            );
          }
        })
        .catch(console.error);
    } else {
      setTodayAppointments([]);
    }

    return () => {
      active = false;
    };
  }, [canSeeAppointments]);

  const cards = useMemo(() => {
    const keys = CARD_KEYS_BY_ROLE[role] ?? [];
    const values: Record<string, number | null> = {
      appointmentsToday: stats?.appointmentsToday ?? null,
      patientsToday: stats?.patientsToday ?? null,
      waitingQueue: stats?.waitingQueue ?? null,
      newPatientsToday: stats?.newPatientsToday ?? null,
      pendingBilling: stats?.pendingBilling ?? null,
      todayRevenue: stats?.todayRevenue ?? null,
      pendingLabOrders: stats?.pendingLabOrders ?? null,
      pendingImagingOrders: stats?.pendingImagingOrders ?? null,
      activeDoctors: stats?.activeDoctors ?? null,
    };

    return keys.flatMap((key) => {
      const definition = CARD_DEFS[key];
      if (!definition) return [];
      const value = values[key];
      return [
        {
          key,
          ...definition,
          label:
            key === 'appointmentsToday' && isDoctor
              ? 'Mis citas hoy'
              : definition.label,
          value:
            value === null || value === undefined
              ? '—'
              : definition.format === 'currency'
                ? formatCurrency(value)
                : String(value),
        },
      ];
    });
  }, [isDoctor, role, stats]);

  const actions = useMemo(() => {
    return (ACTION_KEYS_BY_ROLE[role] ?? []).flatMap((key) => {
      const definition = ACTION_DEFS[key];
      return definition ? [{ key, ...definition }] : [];
    });
  }, [role]);

  const upcoming = useMemo(() => {
    const activeStatuses = new Set([
      'SCHEDULED',
      'CONFIRMED',
      'CHECKED_IN',
      'IN_PROGRESS',
    ]);
    return todayAppointments
      .filter(
        (appointment) =>
          appointment.dateTime &&
          activeStatuses.has(appointment.status ?? ''),
      )
      .sort(
        (left, right) =>
          new Date(left.dateTime ?? 0).getTime() -
          new Date(right.dateTime ?? 0).getTime(),
      )
      .slice(0, 5);
  }, [todayAppointments]);

  const dateLabel = new Intl.DateTimeFormat('es-BO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  const dateLabelDisplay =
    dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">
            {greeting()}, {user?.firstName ?? user?.email ?? ''}
          </p>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            {dateLabelDisplay} · {ROLE_LABELS[role] ?? role}
          </p>
        </div>
        {canSeeAppointments ? (
          <Link
            href="/appointments"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Ver agenda
            <ArrowRight className="h-4 w-4" />
          </Link>
        ) : null}
      </div>

      {cards.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.key}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div
                  className={cn(
                    'inline-flex rounded-lg p-2',
                    card.tone,
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <p className="mt-3 text-sm text-slate-500">{card.label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {card.value}
                </p>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <section
          className={cn(
            'rounded-xl border border-slate-200 bg-white p-5 shadow-sm',
            canSeeAppointments ? 'lg:col-span-2' : 'lg:col-span-3',
          )}
        >
          <div className="mb-4">
            <h2 className="font-semibold text-slate-900">Acciones rápidas</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Accesos directos según tu rol.
            </p>
          </div>
          {actions.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {actions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.key}
                    href={action.href}
                    className="group flex items-start gap-3 rounded-lg border border-slate-200 p-3 transition-colors hover:border-primary-200 hover:bg-primary-50/40"
                  >
                    <span className="rounded-lg bg-slate-100 p-2 text-slate-600 group-hover:bg-white group-hover:text-primary-600">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-900">
                        {action.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {action.description}
                      </span>
                    </span>
                    <ArrowRight className="ml-auto mt-1 h-4 w-4 shrink-0 text-slate-300 group-hover:text-primary-500" />
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              No hay acciones rápidas para tu rol.
            </p>
          )}
        </section>

        {canSeeAppointments ? (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">Citas de hoy</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Distribución por estado.
                </p>
              </div>
              <Link
                href="/appointments"
                className="text-xs font-medium text-primary-600 hover:text-primary-700"
              >
                Ver agenda
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {STATUS_ITEMS.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span className="flex items-center gap-2 text-slate-600">
                    <span
                      className={cn('h-2.5 w-2.5 rounded-full', item.color)}
                    />
                    {item.label}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {stats?.appointmentsByStatus?.[item.key] ?? 0}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
              <span className="text-slate-500">Total</span>
              <span className="font-bold text-slate-900">
                {stats?.appointmentsToday ?? '—'}
              </span>
            </div>
          </section>
        ) : null}
      </div>

      {canSeeAppointments ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">
                {isDoctor ? 'Mis próximas citas' : 'Próximas citas'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Pacientes que siguen en la agenda de hoy.
              </p>
            </div>
            <Link
              href="/appointments"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
            >
              Ver todas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {upcoming.length > 0 ? (
            <div className="mt-3 divide-y divide-slate-100">
              {upcoming.map((appointment) => (
                <Link
                  key={appointment.id}
                  href={`/appointments/${appointment.id}`}
                  className="flex items-center gap-3 py-3 transition-colors hover:bg-slate-50"
                >
                  <span className="w-14 shrink-0 font-mono text-sm text-slate-700">
                    {timeLabel(appointment.dateTime)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {patientName(appointment)}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {appointment.specialty?.name ?? 'Consulta'}
                      {!isDoctor && doctorName(appointment)
                        ? ` · ${doctorName(appointment)}`
                        : ''}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium',
                      statusColor(appointment.status ?? ''),
                    )}
                  >
                    {statusLabel(appointment.status ?? '')}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-500">
              No hay citas pendientes para hoy.
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}

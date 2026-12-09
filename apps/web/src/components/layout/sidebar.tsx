'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Calendar,
  FileText,
  Wallet,
  Package,
  BarChart3,
  Settings,
  MonitorPlay,
  UserCog,
  Stethoscope,
  Receipt,
  Banknote,
  Calculator,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: string[];
};

type NavSection = {
  title: string;
  items: NavItem[];
};

const sections: NavSection[] = [
  {
    title: 'Operación',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      {
        href: '/queue',
        label: 'Cola OPD',
        icon: MonitorPlay,
        roles: ['SUPER_ADMIN', 'ADMIN', 'RECEPTION', 'NURSE'],
      },
      { href: '/patients', label: 'Pacientes', icon: Users },
      {
        href: '/appointments',
        label: 'Citas',
        icon: Calendar,
        roles: ['SUPER_ADMIN', 'ADMIN', 'RECEPTION', 'NURSE', 'DOCTOR'],
      },
    ],
  },
  {
    title: 'Clínico',
    items: [
      {
        href: '/medical-records',
        label: 'Historias Clínicas',
        icon: FileText,
        roles: ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'NURSE', 'LAB'],
      },
      {
        href: '/service-orders',
        label: 'Órdenes de Servicio',
        icon: Wallet,
        roles: ['SUPER_ADMIN', 'ADMIN', 'RECEPTION', 'ACCOUNTING'],
      },
      {
        href: '/receipts',
        label: 'Recibos',
        icon: Receipt,
        roles: ['SUPER_ADMIN', 'ADMIN', 'RECEPTION', 'ACCOUNTING'],
      },
      {
        href: '/cash-sessions',
        label: 'Caja y Vales',
        icon: Banknote,
        roles: ['SUPER_ADMIN', 'ADMIN', 'RECEPTION', 'ACCOUNTING'],
      },
    ],
  },
  {
    title: 'Administración',
    items: [
      {
        href: '/accounting',
        label: 'Contabilidad',
        icon: Calculator,
        roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTING'],
      },
      {
        href: '/inventory',
        label: 'Inventario',
        icon: Package,
        roles: ['SUPER_ADMIN', 'ADMIN', 'PHARMACY', 'NURSE'],
      },
      {
        href: '/admin',
        label: 'Administración',
        icon: ShieldCheck,
        roles: ['SUPER_ADMIN', 'ADMIN'],
      },
      {
        href: '/users',
        label: 'Usuarios',
        icon: UserCog,
        roles: ['SUPER_ADMIN', 'ADMIN'],
      },
      { href: '/settings', label: 'Configuración', icon: Settings },
    ],
  },
  {
    title: 'Analítica',
    items: [
      {
        href: '/reports',
        label: 'Reportes',
        icon: BarChart3,
        roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTING', 'DOCTOR', 'LAB'],
      },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();

  const fullName = user ? `${user.firstName} ${user.lastName}`.trim() : 'Usuario';
  const initials = (user?.firstName?.charAt(0) ?? 'U').toUpperCase();

  return (
    <aside className="flex w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#1B1C1F]">
      <div className="flex min-h-[88px] items-center border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="dark:hidden">
          <Image
            src="/brand/logo.webp"
            alt="Policonsultorio UNIOR"
            width={400}
            height={200}
            priority
            className="h-14 w-auto"
          />
        </div>
        <div className="hidden items-center gap-3 dark:flex">
          <Image
            src="/brand/logo-blanco.webp"
            alt="UNIOR"
            width={80}
            height={80}
            priority
            className="h-9 w-9"
          />
          <div>
            <p className="text-sm font-bold tracking-wide text-white">UNIOR</p>
            <p className="text-[11px] text-slate-400">Policonsultorio</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto p-4">
        {sections.map((section) => (
          <div key={section.title}>
            <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {section.title}
            </p>
            <div className="space-y-1">
              {section.items
                .filter(
                  (item) =>
                    !item.roles ||
                    (user?.role ? item.roles.includes(user.role) : false),
                )
                .map(({ href, label, icon: Icon }) => {
                const isActive =
                  pathname === href || pathname.startsWith(href + '/');
                return (
                  <Link
                    key={href}
                    href={href}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary-50 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700 dark:bg-primary-500/20 dark:text-primary-300">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{fullName}</p>
            <p className="flex items-center gap-1 truncate text-xs text-slate-500 dark:text-slate-500">
              <Stethoscope className="h-3 w-3" />
              {user?.role ?? '—'}
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-600">
          <span className="font-mono">UNIOR</span>
          <span>v1.0.0</span>
        </div>
      </div>
    </aside>
  );
}
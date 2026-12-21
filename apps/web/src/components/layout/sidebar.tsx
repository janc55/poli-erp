'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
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
  FlaskConical,
  ScanLine,
  Receipt,
  Banknote,
  Calculator,
  ShieldCheck,
  Mail,
  Inbox,
  FileClock,
  PanelLeftClose,
  PanelLeftOpen,
  X,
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
      {
        href: '/contacts',
        label: 'Buzón de contacto',
        icon: Inbox,
        roles: ['SUPER_ADMIN', 'ADMIN', 'RECEPTION'],
      },
      {
        href: '/lab-orders',
        label: 'Laboratorio',
        icon: FlaskConical,
        roles: [
          'SUPER_ADMIN',
          'ADMIN',
          'RECEPTION',
          'ACCOUNTING',
          'DOCTOR',
          'LAB',
        ],
      },
      {
        href: '/imaging-orders',
        label: 'Imagenología',
        icon: ScanLine,
        roles: [
          'SUPER_ADMIN',
          'ADMIN',
          'RECEPTION',
          'ACCOUNTING',
          'DOCTOR',
          'IMAGING',
        ],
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
        href: '/notifications',
        label: 'Notificaciones',
        icon: Mail,
        roles: ['SUPER_ADMIN', 'ADMIN'],
      },
      {
        href: '/audit',
        label: 'Auditoría',
        icon: FileClock,
        roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTING'],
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
        roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTING', 'DOCTOR', 'LAB', 'IMAGING'],
      },
    ],
  },
];

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({
  mobileOpen,
  onClose,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (mobileOpen) closeButtonRef.current?.focus();
  }, [mobileOpen]);

  const fullName = user ? `${user.firstName} ${user.lastName}`.trim() : 'Usuario';
  const initials = (user?.firstName?.charAt(0) ?? 'U').toUpperCase();

  return (
    <aside
      id="app-sidebar"
      aria-label="Navegación principal"
      className={cn(
        'fixed inset-y-0 left-0 z-50 flex h-screen w-72 shrink-0 -translate-x-full flex-col overflow-hidden border-r border-slate-200 bg-white transition-[transform,width] duration-200 dark:border-slate-800 dark:bg-[#1B1C1F] lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:translate-x-0',
        mobileOpen && 'translate-x-0',
        !mobileOpen && 'invisible lg:visible',
        collapsed ? 'lg:w-20' : 'lg:w-64',
      )}
    >
      <div
        className={cn(
          'flex min-h-[88px] items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800',
          collapsed && 'lg:px-2',
        )}
      >
        <div className={cn('dark:hidden', collapsed && 'lg:hidden')}>
          <Image
            src="/brand/logo.webp"
            alt="Policonsultorio UNIOR"
            width={400}
            height={200}
            priority
            className="h-14 w-auto"
          />
        </div>
        <div
          className={cn(
            'hidden items-center gap-3 dark:flex',
            collapsed && 'lg:hidden',
          )}
        >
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

        <div className={cn('hidden', collapsed && 'lg:flex')}>
          <Image
            src="/brand/icon.webp"
            alt="UNIOR"
            width={40}
            height={40}
            priority
            className="h-8 w-8 object-contain dark:hidden"
          />
          <Image
            src="/brand/logo-blanco.webp"
            alt="UNIOR"
            width={40}
            height={40}
            priority
            className="hidden h-8 w-8 object-contain dark:block"
          />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Cerrar menú de navegación"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 dark:hover:bg-white/5 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
            title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
            className="hidden rounded p-1 text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 dark:hover:bg-white/5 lg:flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-5 w-5" />
            ) : (
              <PanelLeftClose className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      <nav
        className={cn(
          'flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4',
          collapsed && 'lg:p-2',
        )}
      >
        {sections.map((section) => (
          <div key={section.title}>
            <p
              className={cn(
                'mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500',
                collapsed && 'lg:hidden',
              )}
            >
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
                      title={label}
                      onClick={onClose}
                      className={cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        collapsed && 'lg:justify-center lg:px-2',
                        isActive
                          ? 'bg-primary-50 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className={cn('truncate', collapsed && 'lg:hidden')}>
                        {label}
                      </span>
                    </Link>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>

      <div
        className={cn(
          'border-t border-slate-200 p-4 dark:border-slate-800',
          collapsed && 'lg:px-2',
        )}
      >
        <div
          className={cn(
            'flex items-center gap-3',
            collapsed && 'lg:justify-center',
          )}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700 dark:bg-primary-500/20 dark:text-primary-300">
            {initials}
          </span>
          <div className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
              {fullName}
            </p>
            <p className="flex items-center gap-1 truncate text-xs text-slate-500 dark:text-slate-500">
              <Stethoscope className="h-3 w-3" />
              {user?.role ?? '—'}
            </p>
          </div>
        </div>
        <div
          className={cn(
            'mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-600',
            collapsed && 'lg:hidden',
          )}
        >
          <span className="font-mono">UNIOR</span>
          <span>v1.0.0</span>
        </div>
      </div>
    </aside>
  );
}

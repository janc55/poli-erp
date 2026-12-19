'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarPlus, LogIn, Menu, Phone, X } from 'lucide-react';
import { siteConfig } from '@/content/site';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/', label: 'Inicio' },
  { href: '/servicios', label: 'Servicios' },
  { href: '/nosotros', label: 'Nosotros' },
  { href: '/noticias', label: 'Noticias' },
  { href: '/contacto', label: 'Contacto' },
];

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      const menuButton = menuButtonRef.current;
      if (!panel || !menuButton) return;
      const focusables: HTMLElement[] = [
        menuButton,
        ...Array.from(
          panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
        ),
      ];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !focusables.includes(active)) {
        event.preventDefault();
        first.focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const firstLink = panelRef.current?.querySelector<HTMLElement>('a,button');
    firstLink?.focus();
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-50 border-b border-ink-100/80 bg-cream/90 backdrop-blur-xl">
      <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
          aria-label={`${siteConfig.name} — Inicio`}
        >
          <Image
            src="/brand/logo.webp"
            alt={siteConfig.name}
            width={560}
            height={140}
            priority
            className="h-11 w-auto sm:h-12"
          />
        </Link>

        <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={cn(
                'rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                isActive(item.href)
                  ? 'bg-white text-brand-700 shadow-sm ring-1 ring-brand-100'
                  : 'text-ink-600 hover:bg-white hover:text-ink-900',
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <a
            href={siteConfig.erpUrl + '/login'}
            className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium text-ink-600 transition-colors hover:bg-white hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Iniciar sesión
          </a>
          <Link
            href="/citas"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            Agendar cita
          </Link>
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-800 shadow-sm transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open ? (
        <div
          id="mobile-navigation"
          ref={panelRef}
          className="fixed inset-x-0 bottom-0 top-20 z-40 overflow-y-auto border-t border-ink-100 bg-cream px-4 pb-8 pt-5 lg:hidden"
        >
          <nav aria-label="Navegación móvil" className="mx-auto max-w-xl space-y-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(item.href) ? 'page' : undefined}
                className={cn(
                  'block rounded-xl px-4 py-3 text-base font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                  isActive(item.href)
                    ? 'bg-white text-brand-700 shadow-sm'
                    : 'text-ink-700 hover:bg-white',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mx-auto mt-6 max-w-xl space-y-3 border-t border-ink-100 pt-6">
            <Link
              href="/citas"
              onClick={() => setOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-4 py-3 text-sm font-semibold text-white shadow-card"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              Agendar cita en línea
            </Link>
            <a
              href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm font-medium text-ink-700"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              Llamar al {siteConfig.phoneDisplay}
            </a>
            <a
              href={siteConfig.erpUrl + '/login'}
              className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-ink-500 hover:text-ink-800"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Acceso para personal
            </a>
          </div>
        </div>
      ) : null}
    </header>
  );
}

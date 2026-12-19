'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Menu, X } from 'lucide-react';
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
    <header className="sticky top-0 z-50 border-b border-ink/10 bg-paper">
      <div className="h-1 w-full bg-gradient-to-r from-brand-800 via-brand-600 to-brand-500" />
      <div className="mx-auto flex h-[76px] w-full max-w-[1400px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-10">
        <Link
          href="/"
          className="flex shrink-0 items-center rounded-md"
          aria-label={`${siteConfig.name} — Inicio`}
        >
          <Image
            src="/brand/logo.webp"
            alt={siteConfig.name}
            width={560}
            height={140}
            priority
            className="h-10 w-auto sm:h-11"
          />
        </Link>

        <nav aria-label="Principal" className="hidden h-full items-stretch gap-7 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={cn(
                'relative flex items-center text-[14px] font-semibold transition-colors',
                isActive(item.href)
                  ? 'text-brand-700'
                  : 'text-ink hover:text-brand-700',
              )}
            >
              {item.label}
              {isActive(item.href) ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-1 bg-brand-600"
                />
              ) : null}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-5 lg:flex">
          <a
            href={`${siteConfig.erpUrl}/login`}
            className="text-[13px] font-semibold text-ink transition-colors hover:text-brand-700"
          >
            Acceso personal
          </a>
          <Link
            href="/citas"
            className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[transform,filter] duration-200 hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transform-none motion-reduce:transition-none"
          >
            Reservar cita
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-ink/15 bg-paper text-ink transition-colors hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 lg:hidden"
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
          className="fixed inset-x-0 bottom-0 top-[80px] z-40 flex flex-col overflow-y-auto overscroll-contain bg-paper px-5 pb-10 pt-4 lg:hidden"
        >
          <nav aria-label="Navegación móvil" className="mx-auto w-full max-w-xl">
            {NAV.map((item, index) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(item.href) ? 'page' : undefined}
                style={{ animationDelay: `${index * 45}ms` }}
                className={cn(
                  'hero-rise flex items-center justify-between border-b border-ink/10 py-4 font-display text-[2rem] font-semibold leading-none tracking-[-0.03em] transition-colors',
                  isActive(item.href)
                    ? 'text-brand-700'
                    : 'text-ink hover:text-brand-700',
                )}
              >
                {item.label}
                <ArrowUpRight
                  className={cn(
                    'h-6 w-6',
                    isActive(item.href) ? 'text-brand-600' : 'text-ink-400',
                  )}
                  aria-hidden="true"
                />
              </Link>
            ))}
          </nav>

          <div className="mx-auto mt-8 w-full max-w-xl space-y-3">
            <Link
              href="/citas"
              onClick={() => setOpen(false)}
              className="flex w-full items-center justify-between rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-4 text-base font-bold text-white"
            >
              Reservar cita en línea
              <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <a
                href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                className="rounded-[10px] border border-ink/15 bg-mist px-4 py-3 font-semibold text-ink transition-colors hover:border-brand-200 hover:text-brand-700"
              >
                {siteConfig.phoneDisplay}
              </a>
              <a
                href={siteConfig.socials.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-[10px] border border-ink/15 bg-mist px-4 py-3 font-semibold text-ink transition-colors hover:border-brand-200 hover:text-brand-700"
              >
                WhatsApp
              </a>
            </div>
            <p className="pt-4 text-sm leading-relaxed text-ink">
              {siteConfig.address}
              <br />
              {siteConfig.hours}
            </p>
            <a
              href={`${siteConfig.erpUrl}/login`}
              className="inline-flex text-sm font-semibold text-ink-600 underline underline-offset-4 hover:text-brand-700"
            >
              Acceso para personal
            </a>
          </div>
        </div>
      ) : null}
    </header>
  );
}

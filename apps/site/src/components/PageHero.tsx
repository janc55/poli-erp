import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { JsonLd } from '@/components/JsonLd';
import { siteConfig } from '@/content/site';

export function Breadcrumbs({
  items,
}: {
  items: Array<{ label: string; href?: string }>;
}) {
  const base = siteConfig.url.replace(/\/$/, '');
  const itemListElement = [
    { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${base}/` },
    ...items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 2,
      name: item.label,
      ...(item.href ? { item: `${base}${item.href}` } : {}),
    })),
  ];

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement,
        }}
      />
      <nav aria-label="Ruta de navegación" className="text-sm text-ink">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="transition-colors hover:text-brand-700">
              Inicio
            </Link>
          </li>
          {items.map((item) => (
            <li key={item.label} className="flex items-center gap-1.5">
              <ChevronRight className="h-3.5 w-3.5 text-brand-300" aria-hidden="true" />
              {item.href ? (
                <Link
                  href={item.href}
                  className="transition-colors hover:text-brand-700"
                >
                  {item.label}
                </Link>
              ) : (
                <span aria-current="page" className="font-semibold text-brand-700">
                  {item.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}

export function PageHero({
  title,
  description,
  children,
  meta,
}: {
  title: ReactNode;
  description?: string;
  children?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden border-b border-ink/10 bg-mist">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 top-1/2 -z-10 -translate-y-1/2 select-none font-display text-[26rem] font-semibold leading-none text-brand-600/[0.055]"
      >
        +
      </span>
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-800 via-brand-500 to-brand-200"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 640 120"
        fill="none"
        className="pointer-events-none absolute bottom-0 right-0 -z-10 h-24 w-[38rem] max-w-[65%] opacity-40"
      >
        <path
          d="M0 78h104l16-28 22 54 22-88 20 62h96l14-20 18 36 24-62 18 46h286"
          stroke="#C82022"
          strokeWidth="2"
          pathLength={120}
          className="pulse-line pulse-anim"
        />
      </svg>
      <div className="relative mx-auto w-full max-w-[1400px] px-4 pb-12 pt-7 sm:px-6 sm:pb-16 sm:pt-9 lg:px-10 lg:pb-20">
        {children ? <div className="mb-9">{children}</div> : null}
        <div className="grid gap-7 lg:grid-cols-[1fr_360px] lg:items-end">
          <h1 className="max-w-5xl text-balance font-display text-[clamp(2.65rem,6.4vw,5.5rem)] font-semibold leading-[0.9] tracking-[-0.04em] text-ink">
            {title}
          </h1>
          {description ? (
            <div className="max-w-md lg:pb-1.5">
              <p className="text-base leading-relaxed text-ink sm:text-lg">
                {description}
              </p>
              {meta ? <div className="mt-5">{meta}</div> : null}
            </div>
          ) : meta ? (
            <div>{meta}</div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

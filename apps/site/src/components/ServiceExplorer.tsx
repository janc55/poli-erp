'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import type { ServiceContent } from '@/content/services';
import { getServiceImage } from '@/content/images';
import { ServiceGlyph } from '@/components/ServiceGlyph';
import { cn } from '@/lib/utils';

export function ServiceExplorer({ items }: { items: ServiceContent[] }) {
  const [activeSlug, setActiveSlug] = useState(items[0]?.slug ?? '');
  const panelRef = useRef<HTMLDivElement | null>(null);

  function activate(slug: string, scrollOnMobile = false) {
    setActiveSlug(slug);
    if (!scrollOnMobile || !window.matchMedia('(max-width: 1023px)').matches) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'nearest',
      });
    });
  }

  if (items.length === 0) return null;
  const activeService = items.find((item) => item.slug === activeSlug) ?? items[0];
  const image = getServiceImage(activeService.slug);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-start lg:gap-10">
      <ul className="overflow-hidden rounded-2xl border border-ink/10 bg-paper">
        {items.map((service, index) => {
          const active = activeService.slug === service.slug;
          return (
            <li key={service.slug} className="last:[&>button]:border-b-0">
              <button
                type="button"
                aria-expanded={active}
                aria-controls="service-detail-panel"
                onClick={() => activate(service.slug, true)}
                onFocus={() => activate(service.slug)}
                className={cn(
                  'group flex w-full items-center gap-3 border-b px-4 py-4 text-left transition-colors duration-200 sm:gap-4 sm:px-5 sm:py-5',
                  active
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-ink/10 bg-paper text-ink hover:bg-mist',
                )}
              >
                <span
                  className={cn(
                    'w-7 shrink-0 text-xs font-bold tabular-nums',
                    active ? 'text-white' : 'text-ink',
                  )}
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1 font-display text-[clamp(1.35rem,2.4vw,2.05rem)] font-semibold leading-[0.95] tracking-[-0.03em]">
                  {service.name}
                </span>
                <span
                  className={cn(
                    'hidden shrink-0 text-[10px] font-bold uppercase tracking-[0.12em] sm:block',
                    active ? 'text-white' : 'text-ink-500',
                  )}
                >
                  {service.category === 'specialty' ? 'Consulta' : 'Diagnóstico'}
                </span>
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors duration-200',
                    active
                      ? 'border-white/40 bg-white text-brand-700'
                      : 'border-ink/15 text-ink group-hover:border-brand-600 group-hover:text-brand-600',
                  )}
                  aria-hidden="true"
                >
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div
        ref={panelRef}
        id="service-detail-panel"
        className="relative overflow-hidden rounded-2xl border border-ink/10 bg-paper lg:sticky lg:top-28"
      >
        <div className="relative h-52 overflow-hidden bg-cloud sm:h-60">
          <Image
            key={image.src}
            src={image.src}
            alt={image.alt}
            fill
            sizes="(min-width: 1024px) 620px, (min-width: 640px) 640px, 100vw"
            className="object-cover object-center"
          />
          <span className="absolute left-5 top-5 rounded-md bg-brand-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white">
            {activeService.category === 'specialty'
              ? 'Especialidad clínica'
              : 'Apoyo diagnóstico'}
          </span>
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-5">
            <h3 className="min-w-0 text-balance font-display text-[clamp(2rem,3.6vw,3.1rem)] font-semibold leading-[0.95] tracking-[-0.04em] text-ink">
              {activeService.name}
            </h3>
            <ServiceGlyph
              icon={activeService.icon}
              className="h-16 w-16 shrink-0 text-brand-600 sm:h-20 sm:w-20"
            />
          </div>

          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink">
            {activeService.summary}
          </p>

          <ul className="mt-6 grid gap-x-5 gap-y-2.5 border-t border-ink/10 pt-5 text-sm text-ink sm:grid-cols-2">
            {activeService.includes.slice(0, 4).map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600"
                />
                {item}
              </li>
            ))}
          </ul>

          <div className="mt-7 flex flex-col gap-3 border-t border-ink/10 pt-6 sm:flex-row">
            <Link
              href={`/servicios/${activeService.slug}`}
              className="inline-flex items-center justify-center gap-2 rounded-[10px] border border-ink/15 bg-paper px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
            >
              Ver detalle
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            {activeService.specialtyCode ? (
              <Link
                href={`/citas?especialidad=${encodeURIComponent(activeService.specialtyCode)}`}
                className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter,transform] duration-200 hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transform-none motion-reduce:transition-none"
              >
                Solicitar cita
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                href="/contacto"
                className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110"
              >
                Consultar estudio
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

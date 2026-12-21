import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { siteConfig, whatsappUrl } from '@/content/site';
import { services } from '@/content/services';

export function Footer() {
  const year = new Date().getFullYear();
  const clinical = services.filter((service) => service.category === 'specialty');
  const diagnostics = services.filter((service) => service.category === 'diagnostic');

  return (
    <footer className="overflow-hidden border-t border-ink/10 bg-mist text-ink">
      <div className="border-b border-ink/10 bg-paper">
        <div className="mx-auto w-full max-w-[1400px] px-4 py-16 sm:px-6 sm:py-20 lg:px-10 lg:py-24">
          <div className="grid gap-10 lg:grid-cols-[1.25fr_0.75fr] lg:items-end">
            <div>
              <p className="text-sm font-semibold text-ink">
                Atención médica integral · Laboratorio · Imagenología
              </p>
              <h2 className="mt-4 max-w-3xl text-balance font-display text-[clamp(2.7rem,6vw,5.4rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink">
                Tu salud merece
                <span className="block text-brand-600">atención de verdad.</span>
              </h2>
            </div>
            <div className="lg:pb-1">
              <p className="max-w-md text-base leading-relaxed text-ink">
                Solicita tu cita en línea. Recepción revisará el horario y te
                confirmará por correo o WhatsApp.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <Link
                  href="/citas"
                  className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-6 py-3.5 text-sm font-bold text-white transition-[transform,filter] duration-200 hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transform-none motion-reduce:transition-none"
                >
                  Reservar cita
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href={whatsappUrl('Hola, me gustaría recibir información del Policonsultorio UNIOR.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-[10px] border border-ink/20 px-6 py-3.5 text-sm font-semibold text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
                >
                  Escribir por WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-[1400px] gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_1fr_1fr] lg:px-10">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink">
            Contacto
          </p>
          <ul className="mt-5 space-y-3.5 text-sm">
            <li className="flex gap-3">
              <span className="w-20 shrink-0 text-ink-500">Teléfono</span>
              <a
                href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                className="font-semibold text-ink transition-colors hover:text-brand-700"
              >
                {siteConfig.phoneDisplay}
              </a>
            </li>
            <li className="flex gap-3">
              <span className="w-20 shrink-0 text-ink-500">WhatsApp</span>
              <a
                href={whatsappUrl('Hola, me gustaría recibir información del Policonsultorio UNIOR.')}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ink transition-colors hover:text-brand-700"
              >
                {siteConfig.whatsappDisplay}
              </a>
            </li>
            <li className="flex gap-3">
              <span className="w-20 shrink-0 text-ink-500">Correo</span>
              <a
                href={`mailto:${siteConfig.email}`}
                className="break-all font-semibold text-ink transition-colors hover:text-brand-700"
              >
                {siteConfig.email}
              </a>
            </li>
            <li className="flex gap-3">
              <span className="w-20 shrink-0 text-ink-500">Dirección</span>
              <span className="text-ink">{siteConfig.address}</span>
            </li>
            <li className="flex gap-3">
              <span className="w-20 shrink-0 text-ink-500">Horario</span>
              <span className="text-ink">{siteConfig.hours}</span>
            </li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-ink-500">
            <a
              href={siteConfig.socials.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-brand-700"
            >
              Facebook
            </a>
            <a
              href={siteConfig.socials.tiktok}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-brand-700"
            >
              TikTok
            </a>
            <a
              href={siteConfig.socials.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-brand-700"
            >
              WhatsApp
            </a>
          </div>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink">
            Especialidades
          </p>
          <ul className="mt-5 grid gap-2.5 text-sm text-ink">
            {clinical.map((service) => (
              <li key={service.slug}>
                <Link
                  href={`/servicios/${service.slug}`}
                  className="transition-colors hover:text-brand-700"
                >
                  {service.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink">
            Diagnóstico y sitio
          </p>
          <ul className="mt-5 grid gap-2.5 text-sm text-ink">
            {diagnostics.map((service) => (
              <li key={service.slug}>
                <Link
                  href={`/servicios/${service.slug}`}
                  className="transition-colors hover:text-brand-700"
                >
                  {service.name}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="mt-6 grid gap-2.5 border-t border-ink/10 pt-5 text-sm font-semibold text-ink">
            <li>
              <Link href="/noticias" className="transition-colors hover:text-brand-700">
                Noticias
              </Link>
            </li>
            <li>
              <Link href="/promociones" className="transition-colors hover:text-brand-700">
                Promociones
              </Link>
            </li>
            <li>
              <Link href="/privacidad" className="transition-colors hover:text-brand-700">
                Privacidad
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-ink/10">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 px-4 py-5 text-xs text-ink sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10">
          <p>
            © {year} {siteConfig.name}. Todos los derechos reservados.
          </p>
          <a
            href={`${siteConfig.erpUrl}/login`}
            className="font-semibold text-ink-500 transition-colors hover:text-brand-700"
          >
            Acceso para personal
          </a>
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 170"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none block h-[14vw] max-h-[190px] min-h-[90px] w-full select-none"
        >
          <text
            x="720"
            y="150"
            textAnchor="middle"
            fill="rgba(88,89,91,0.07)"
            fontFamily="var(--font-display), sans-serif"
            fontWeight="600"
            fontSize="250"
            letterSpacing="-16"
          >
            UNIOR
          </text>
        </svg>
      </div>
    </footer>
  );
}

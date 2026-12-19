import Image from 'next/image';
import Link from 'next/link';
import { Facebook, Mail, MapPin, Phone } from 'lucide-react';
import { siteConfig, whatsappUrl } from '@/content/site';
import { services } from '@/content/services';

function WhatsAppIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M20.513 3.487A11.786 11.786 0 0 0 12.103 0C5.55 0 .216 5.333.214 11.888c-.003 2.086.545 4.136 1.587 5.944L.114 23.993l6.303-1.653a11.93 11.93 0 0 0 5.681 1.447h.005c6.552 0 11.886-5.333 11.889-11.888a11.814 11.814 0 0 0-3.479-8.412ZM12.103 21.777h-.004a9.88 9.88 0 0 1-5.03-1.376l-.361-.214-3.74.981 1-3.648-.235-.374a9.86 9.86 0 0 1-1.509-5.258c0-5.447 4.433-9.881 9.884-9.881a9.82 9.82 0 0 1 6.987 2.899 9.82 9.82 0 0 1 2.891 6.99c-.002 5.449-4.435 9.881-9.883 9.881Zm5.42-7.402c-.297-.149-1.757-.867-2.03-.969-.272-.102-.47-.149-.668.149-.198.297-.767.966-.94 1.164-.173.198-.347.223-.644.074-.297-.149-1.254-.462-2.389-1.474-.883-.788-1.482-1.76-1.653-2.058-.171-.298-.018-.456.131-.607.133-.133.297-.347.445-.52.149-.174.199-.297.297-.495.099-.198.05-.371-.025-.52-.074-.149-.668-1.611-.916-2.205-.241-.579-.486-.501-.668-.51-.173-.008-.373-.01-.572-.01-.198 0-.52.074-.792.372-.272.297-1.039 1.016-1.039 2.478 0 1.462 1.064 2.875 1.212 3.073.149.198 2.095 3.198 5.074 4.486.553.239 1.119.448 1.694.627.711.228 1.359.195 1.871.118.57-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.172-1.413-.075-.124-.272-.198-.57-.347Z" />
    </svg>
  );
}

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-ink-900 text-ink-200">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.3fr_1fr_1.1fr] lg:px-8">
        <div>
          <Image
            src="/brand/logo-blanco.webp"
            alt={siteConfig.name}
            width={280}
            height={120}
            className="h-14 w-auto"
          />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-ink-300">
            Atención médica integral, laboratorio clínico e imagenología para el
            cuidado de tu salud y la de tu familia.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <a
              href={siteConfig.socials.facebook}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook del Policonsultorio UNIOR"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-ink-300 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              <Facebook className="h-4 w-4" />
            </a>
            <a
              href={siteConfig.socials.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp del Policonsultorio UNIOR"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-ink-300 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              <WhatsAppIcon className="h-5 w-5" />
            </a>
            <a
              href={siteConfig.socials.tiktok}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TikTok del Policonsultorio UNIOR"
              className="flex h-10 items-center justify-center rounded-full border border-white/10 px-4 text-xs font-medium text-ink-300 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              TikTok
            </a>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-white">
            Servicios
          </h2>
          <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
            {services.map((service) => (
              <li key={service.slug}>
                <Link
                  href={`/servicios/${service.slug}`}
                  className="text-ink-300 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                >
                  {service.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-white">
            Contacto
          </h2>
          <ul className="mt-5 space-y-4 text-sm text-ink-300">
            <li className="flex items-start gap-3">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" />
              <a
                href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                className="hover:text-white"
              >
                Teléfono: {siteConfig.phoneDisplay}
              </a>
            </li>
            <li className="flex items-start gap-3">
              <WhatsAppIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" />
              <a
                href={whatsappUrl(`Hola, me gustaría recibir información de ${siteConfig.name}.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white"
              >
                WhatsApp: {siteConfig.whatsappDisplay}
              </a>
            </li>
            <li className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" />
              <a href={`mailto:${siteConfig.email}`} className="break-all hover:text-white">
                {siteConfig.email}
              </a>
            </li>
            <li className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" />
              <span>
                {siteConfig.address}
                <span className="mt-1 block text-ink-400">{siteConfig.hours}</span>
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-5 text-xs text-ink-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            © {year} {siteConfig.name}. Todos los derechos reservados.
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/privacidad" className="hover:text-white">
              Privacidad
            </Link>
            <Link href="/citas" className="hover:text-white">
              Agendar cita
            </Link>
            <a href={siteConfig.erpUrl + '/login'} className="hover:text-white">
              Acceso para personal
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig } from '@/content/site';

export const metadata: Metadata = {
  title: 'Política de privacidad',
  description:
    'Política de privacidad y tratamiento de datos personales del sitio web del Policonsultorio UNIOR.',
  alternates: { canonical: '/privacidad' },
  robots: { index: true, follow: true },
};

const sections = [
  {
    title: '1. Responsable del tratamiento',
    body: [
      `${siteConfig.name} es responsable de los datos personales que se recopilan a través de este sitio web. Para consultas sobre privacidad puedes escribir a ${siteConfig.email} o comunicarte al ${siteConfig.phoneDisplay}.`,
      `Domicilio de atención: ${siteConfig.address}.`,
    ],
  },
  {
    title: '2. Datos que recopilamos',
    body: [
      'A través del formulario de solicitud de cita recopilamos tu documento de identidad, nombres, apellidos, fecha de nacimiento, género, teléfono, correo electrónico y el motivo de consulta que decidas ingresar.',
      'También podemos recopilar datos técnicos básicos de navegación necesarios para el funcionamiento y la seguridad del sitio, como dirección IP, tipo de navegador y registros de acceso.',
    ],
  },
  {
    title: '3. Finalidad del tratamiento',
    body: [
      'Los datos proporcionados en la solicitud se utilizan para registrar y gestionar tu solicitud de cita médica, identificar tu historial de atención en el policonsultorio cuando ya eres paciente, contactarte para confirmar la disponibilidad y la cita, enviarte notificaciones relacionadas y coordinar tu atención.',
      'Si ya contabas con un registro como paciente, los datos que ingreses en la solicitud en línea no reemplazan ni modifican los datos de tu ficha existente.',
    ],
  },
  {
    title: '4. Base de legitimación y consentimiento',
    body: [
      'Al completar y enviar el formulario de solicitud, otorgas tu consentimiento para el tratamiento de tus datos con las finalidades descritas. Puedes solicitar la actualización o eliminación de tus datos escribiendo a nuestros canales de contacto.',
    ],
  },
  {
    title: '5. Conservación y seguridad',
    body: [
      'Los datos se almacenan en bases de datos con acceso restringido al personal autorizado del policonsultorio. Aplicamos medidas técnicas y organizativas razonables para proteger la información frente a accesos no autorizados, pérdida o alteración.',
      'La información clínica y los resultados de estudios se gestionan con especial confidencialidad y no deben enviarse a través de formularios públicos ni por redes sociales.',
    ],
  },
  {
    title: '6. Comunicación a terceros',
    body: [
      'No vendemos ni cedemos tus datos personales a terceros con fines comerciales. Podemos utilizar proveedores tecnológicos que actúan como encargados del tratamiento, como servicios de alojamiento, correo electrónico o mensajería, únicamente para prestar el servicio.',
    ],
  },
  {
    title: '7. Tus derechos',
    body: [
      'Puedes solicitar el acceso, rectificación, actualización o eliminación de tus datos personales, así como retirar tu consentimiento, escribiendo a nuestro correo electrónico o acudiendo a recepción con tu documento de identidad.',
      'Si consideras que tus datos no han sido tratados adecuadamente, puedes presentar una consulta o reclamo ante la autoridad competente en materia de protección de datos personales.',
    ],
  },
  {
    title: '8. Enlaces y servicios de terceros',
    body: [
      'Este sitio puede incluir enlaces a plataformas externas como WhatsApp, Facebook, TikTok o mapas. El uso de esas plataformas se rige por las políticas de privacidad de sus respectivos proveedores.',
    ],
  },
  {
    title: '9. Actualizaciones de esta política',
    body: [
      'Podemos actualizar esta política para reflejar cambios en nuestros servicios o en la normativa aplicable. La versión vigente estará siempre publicada en esta página.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: `Política de privacidad | ${siteConfig.name}`,
          url: `${siteConfig.url}/privacidad`,
        }}
      />

      <PageHero
        title={
          <>
            Política de <span className="text-brand-600">privacidad.</span>
          </>
        }
        description="Cómo cuidamos y tratamos los datos personales que compartes al usar nuestro sitio web y enviar una solicitud de cita."
      >
        <Breadcrumbs items={[{ label: 'Privacidad' }]} />
      </PageHero>

      <section className="bg-paper py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-[1400px] gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_320px] lg:gap-16 lg:px-10">
          <article className="reveal max-w-3xl">
            <div className="rounded-2xl border border-brand-100 bg-brand-50 p-6 sm:p-7">
              <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-brand-800">
                Tu privacidad es importante para nosotros.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink">
                Esta política explica qué datos recopilamos, con qué finalidad y
                cómo puedes ejercer tus derechos.
              </p>
            </div>

            <div className="mt-10 space-y-10">
              {sections.map((section) => (
                <section key={section.title}>
                  <h2 className="font-display text-xl font-semibold leading-snug tracking-[-0.025em] text-ink sm:text-2xl">
                    {section.title}
                  </h2>
                  <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink-600 sm:text-base">
                    {section.body.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </article>

          <aside className="reveal self-start lg:sticky lg:top-28">
            <div className="rounded-2xl border border-ink/10 bg-mist p-6">
              <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
                Contacto de privacidad
              </h2>
              <p className="mt-4 text-xs font-bold uppercase tracking-[0.14em] text-ink-600">
                Correo
              </p>
              <a
                href={`mailto:${siteConfig.email}`}
                className="mt-1 block break-all text-sm font-semibold text-ink hover:text-brand-700"
                >
                  {siteConfig.email}
                </a>
                <p className="mt-5 text-xs font-bold uppercase tracking-[0.14em] text-ink">
                  Teléfono
                </p>
                <a
                  href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                  className="mt-1 block text-sm font-semibold text-ink hover:text-brand-700"
                >
                  {siteConfig.phoneDisplay}
                </a>
                <Link
                  href="/contacto"
                  className="link-underline mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-ink hover:text-brand-700"
                >
                  Ir a contacto
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="on-brand mt-5 rounded-2xl bg-gradient-to-br from-brand-800 to-brand-600 p-6 text-white">
                <h2 className="font-display text-lg font-semibold tracking-[-0.02em]">
                  Datos clínicos
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-white">
                  No compartas resultados médicos, diagnósticos ni información
                  clínica sensible mediante formularios web o redes sociales.
                </p>
              </div>
          </aside>
        </div>
      </section>
    </>
  );
}

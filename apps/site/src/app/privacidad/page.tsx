import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock, Mail, Phone, ShieldCheck } from 'lucide-react';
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
      'A través del formulario de reserva de citas recopilamos tu documento de identidad, nombres, apellidos, fecha de nacimiento, género, teléfono, correo electrónico y el motivo de consulta que decidas ingresar.',
      'También podemos recopilar datos técnicos básicos de navegación necesarios para el funcionamiento y la seguridad del sitio, como dirección IP, tipo de navegador y registros de acceso.',
    ],
  },
  {
    title: '3. Finalidad del tratamiento',
    body: [
      'Los datos proporcionados en la reserva se utilizan para registrar y gestionar tu cita médica, identificar tu historia de atención en el policonsultorio cuando ya eres paciente, enviarte la confirmación y recordatorios de la cita, y contactarte por teléfono o WhatsApp si es necesario coordinar tu atención.',
      'Si ya contabas con un registro como paciente, los datos que ingreses en la reserva en línea no reemplazan ni modifican los datos de tu ficha existente.',
    ],
  },
  {
    title: '4. Base de legitimación y consentimiento',
    body: [
      'Al completar y enviar el formulario de reserva, otorgas tu consentimiento para el tratamiento de tus datos con las finalidades descritas. Puedes solicitar la actualización o eliminación de tus datos escribiendo a nuestros canales de contacto.',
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
      <PageHero
        eyebrow="Privacidad"
        title="Política de privacidad"
        description="Cómo cuidamos y tratamos los datos personales que compartes al usar nuestro sitio web y reservar una cita."
      >
        <Breadcrumbs items={[{ label: 'Privacidad' }]} />
      </PageHero>

      <section className="py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-[1fr_300px] lg:px-8">
          <article className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm sm:p-9">
            <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/60 p-4 text-sm leading-relaxed text-ink-700">
              <ShieldCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-brand-700"
                aria-hidden="true"
              />
              <p>
                Tu privacidad es importante para nosotros. Esta política explica
                qué datos recopilamos, con qué finalidad y cómo puedes ejercer tus
                derechos.
              </p>
            </div>

            <div className="mt-8 space-y-8">
              {sections.map((section) => (
                <section key={section.title}>
                  <h2 className="font-display text-xl font-semibold text-ink-900">
                    {section.title}
                  </h2>
                  <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink-600 sm:text-[15px]">
                    {section.body.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </article>

          <aside className="space-y-5">
            <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-semibold text-ink-900">
                Contacto de privacidad
              </h2>
              <ul className="mt-4 space-y-3.5 text-sm text-ink-600">
                <li className="flex items-start gap-2.5">
                  <Mail
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                    aria-hidden="true"
                  />
                  <a
                    href={`mailto:${siteConfig.email}`}
                    className="break-all hover:text-brand-700"
                  >
                    {siteConfig.email}
                  </a>
                </li>
                <li className="flex items-start gap-2.5">
                  <Phone
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                    aria-hidden="true"
                  />
                  <a
                    href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                    className="hover:text-brand-700"
                  >
                    {siteConfig.phoneDisplay}
                  </a>
                </li>
              </ul>
              <Link
                href="/contacto"
                className="mt-5 inline-flex text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                Ir a contacto
              </Link>
            </div>

            <div className="rounded-2xl bg-ink-900 p-6 text-white">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-200">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Datos clínicos
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-300">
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

import type { Metadata, Viewport } from 'next';
import { Archivo, Bricolage_Grotesque } from 'next/font/google';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { JsonLd } from '@/components/JsonLd';
import { MotionController } from '@/components/MotionController';
import { siteConfig } from '@/content/site';
import { services } from '@/content/services';
import './globals.css';

const bodyFont = Archivo({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
});

const displayFont = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} | Innovación en salud y servicio`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  icons: {
    icon: '/brand/icon.webp',
    shortcut: '/brand/icon.webp',
    apple: '/brand/icon.webp',
  },
  openGraph: {
    type: 'website',
    locale: 'es_BO',
    url: siteConfig.url,
    siteName: siteConfig.name,
    title: `${siteConfig.name} | Innovación en salud y servicio`,
    description: siteConfig.description,
    images: [
      {
        url: '/images/hero-consulta.jpg',
        width: 1400,
        height: 933,
        alt: 'Atención médica cercana en el Policonsultorio UNIOR',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: siteConfig.name,
    description: siteConfig.description,
    images: ['/images/hero-consulta.jpg'],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
  width: 'device-width',
  initialScale: 1,
};

const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'MedicalClinic',
  '@id': `${siteConfig.url}/#organization`,
  name: siteConfig.name,
  url: siteConfig.url,
  logo: `${siteConfig.url}/brand/logo.webp`,
  image: `${siteConfig.url}/brand/logo-vertical.webp`,
  description: siteConfig.description,
  telephone: `+591${siteConfig.phone}`,
  email: siteConfig.email,
  address: {
    '@type': 'PostalAddress',
    streetAddress: siteConfig.address,
    addressCountry: 'BO',
  },
  openingHoursSpecification: [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      opens: '08:00',
      closes: '19:00',
    },
  ],
  sameAs: [siteConfig.socials.facebook, siteConfig.socials.tiktok],
  medicalSpecialty: services
    .filter((service) => service.category === 'specialty')
    .map((service) => service.name),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es-BO"
      className={`${bodyFont.variable} ${displayFont.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-paper font-sans text-ink">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-lg focus:bg-paper focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-ink focus:outline focus:outline-2 focus:outline-brand-600"
        >
          Saltar al contenido principal
        </a>
        <JsonLd data={organizationJsonLd} />
        <MotionController />
        <Header />
        <main id="contenido" className="flex-1">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}

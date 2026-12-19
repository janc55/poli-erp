import type { MetadataRoute } from 'next';
import { siteConfig } from '@/content/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${siteConfig.name} — Innovación en salud y servicio`,
    short_name: siteConfig.shortName,
    description: siteConfig.description,
    start_url: '/',
    display: 'standalone',
    background_color: '#FBF8F5',
    theme_color: '#C82022',
    lang: 'es-BO',
    icons: [
      {
        src: '/brand/icon.webp',
        sizes: '192x192',
        type: 'image/webp',
      },
      {
        src: '/brand/icon.webp',
        sizes: '512x512',
        type: 'image/webp',
      },
    ],
  };
}

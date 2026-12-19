/**
 * Registro de imágenes públicas del sitio.
 *
 * Reemplaza los archivos en `public/images/` manteniendo los mismos nombres y
 * rutas. Las especificaciones, procedencia y fotos sugeridas están en
 * `apps/site/IMAGES.md`.
 */
export interface SiteImage {
  src: string;
  alt: string;
}

export const siteImages = {
  hero: {
    src: '/images/hero-consulta.jpg',
    alt: 'Profesional de salud conversando con un paciente en consulta',
  },
  about: {
    src: '/images/equipo/consulta-cercana.jpg',
    alt: 'Acompañamiento cercano durante una consulta médica',
  },
  tomography: {
    src: '/images/tomografo.jpeg',
    alt: 'Equipo de tomografía del Policonsultorio UNIOR',
  },
  contact: {
    src: '/images/hero-consulta.jpg',
    alt: 'Atención y orientación al paciente en consulta',
  },
} as const satisfies Record<string, SiteImage>;

export const serviceImageList: Record<string, SiteImage> = {
  pediatria: {
    src: '/images/especialidades/pediatria.jpg',
    alt: 'Consulta pediátrica con acompañamiento familiar',
  },
  'ginecologia-obstetricia': {
    src: '/images/especialidades/ginecologia.jpg',
    alt: 'Seguimiento ginecológico y obstétrico con ecografía',
  },
  'medicina-interna': {
    src: '/images/especialidades/medicina-interna.jpg',
    alt: 'Consulta médica con paciente adulto',
  },
  'medicina-preventiva': {
    src: '/images/especialidades/medicina-preventiva.jpg',
    alt: 'Profesional de salud conversando con un paciente',
  },
  cardiologia: {
    src: '/images/especialidades/cardiologia.jpg',
    alt: 'Auscultación cardiológica durante una consulta médica',
  },
  dermatologia: {
    src: '/images/especialidades/dermatologia.jpg',
    alt: 'Evaluación dermatológica de la piel',
  },
  traumatologia: {
    src: '/images/especialidades/traumatologia.jpg',
    alt: 'Cuidado y rehabilitación de una lesión de rodilla',
  },
  'laboratorio-clinico': {
    src: '/images/diagnostico/laboratorio.jpg',
    alt: 'Profesional de laboratorio clínico frente al microscopio',
  },
  ecografia: {
    src: '/images/diagnostico/ecografia.jpg',
    alt: 'Equipo de ecografía en consultorio',
  },
  tomografia: {
    src: '/images/tomografo.jpeg',
    alt: 'Equipo de tomografía del Policonsultorio UNIOR',
  },
  'rayos-x': {
    src: '/images/diagnostico/rayos-x.jpg',
    alt: 'Revisión de una radiografía en consultorio',
  },
};

export function getServiceImage(slug: string): SiteImage {
  return serviceImageList[slug] ?? siteImages.hero;
}

interface NewsImageSource {
  title?: string | null;
  excerpt?: string | null;
  coverImageUrl?: string | null;
}

/**
 * Devuelve la portada de una noticia. Si el ERP aún no cargó una imagen,
 * elige una foto coherente con el tema del título antes de usar una genérica.
 */
export function getNewsImage(article: NewsImageSource, index = 0): string {
  if (article.coverImageUrl) return article.coverImageUrl;
  const text = `${article.title ?? ''} ${article.excerpt ?? ''}`.toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [/tomograf/, siteImages.tomography.src],
    [/laboratorio|análisis|analisis/, getServiceImage('laboratorio-clinico').src],
    [/ecograf/, getServiceImage('ecografia').src],
    [/rayos|radiograf/, getServiceImage('rayos-x').src],
    [/pediatr/, getServiceImage('pediatria').src],
    [/cardiolog/, getServiceImage('cardiologia').src],
    [/dermatolog/, getServiceImage('dermatologia').src],
    [/traumatolog|rodilla|lesión|lesion/, getServiceImage('traumatologia').src],
    [/ginecolog|obstetric|embarazo/, getServiceImage('ginecologia-obstetricia').src],
    [/preventiv|chequeo|control/, getServiceImage('medicina-preventiva').src],
  ];
  for (const [pattern, src] of rules) {
    if (pattern.test(text)) return src;
  }
  const fallbacks = [siteImages.about.src, siteImages.hero.src, siteImages.tomography.src];
  return fallbacks[index % fallbacks.length];
}

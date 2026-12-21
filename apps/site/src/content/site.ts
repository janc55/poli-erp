export const siteConfig = {
  name: 'Policonsultorio UNIOR',
  shortName: 'Policonsultorio UNIOR',
  tagline: 'Innovación en salud y servicio',
  description:
    'Atención médica integral, especialidades clínicas, laboratorio clínico e imagenología en el Policonsultorio UNIOR.',
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://policonsultorio.unior.edu.bo').replace(
    /\/$/,
    '',
  ),
  erpUrl: (process.env.NEXT_PUBLIC_ERP_URL ?? 'https://erp.nettidev.com').replace(
    /\/$/,
    '',
  ),
  phone: '25271110',
  phoneDisplay: '252-71110',
  whatsapp: '59171847037',
  whatsappDisplay: '71847037',
  email: 'policonsultoriounior@gmail.com',
  address: 'Calle Potosí entre Bolívar y Sucre',
  city: 'Bolivia',
  hours: 'Lunes a viernes · 8:00 a 19:00',
  hoursShort: 'Lun a Vie · 8:00 a 19:00',
  socials: {
    facebook: 'https://www.facebook.com/profile.php?id=61571880335493',
    tiktok: 'https://www.tiktok.com/@policonsultorio_unior',
    whatsapp: 'https://wa.me/59171847037',
  },
};

export function whatsappUrl(message?: string) {
  const base = `https://wa.me/${siteConfig.whatsapp}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function phoneUrl() {
  return `tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`;
}

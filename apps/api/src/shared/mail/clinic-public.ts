export const CLINIC_PUBLIC = {
  name: process.env.CLINIC_PUBLIC_NAME?.trim() || 'Policonsultorio UNIOR',
  address:
    process.env.CLINIC_PUBLIC_ADDRESS?.trim() ||
    'Potosí entre Bolívar y Sucre',
  phone: process.env.CLINIC_PUBLIC_PHONE?.trim() || '2 5281110',
  whatsapp: process.env.CLINIC_PUBLIC_WHATSAPP?.trim() || '71847037',
  website:
    process.env.CLINIC_PUBLIC_WEBSITE?.trim() ||
    'https://policonsultorio.unior.edu.bo',
};

export const EMAIL_FROM =
  process.env.RESEND_FROM_EMAIL?.trim() ||
  'citas@policonsultorio.unior.edu.bo';

export const EMAIL_FROM_NAME =
  process.env.RESEND_FROM_NAME?.trim() || 'Policonsultorio UNIOR';

/** Construye un enlace wa.me con prefijo Bolivia (591) si el número es local. */
export function clinicWhatsappUrl(message?: string) {
  const digits = CLINIC_PUBLIC.whatsapp.replace(/\D/g, '');
  const international = digits.length > 8 ? digits : `591${digits}`;
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${international}${query}`;
}

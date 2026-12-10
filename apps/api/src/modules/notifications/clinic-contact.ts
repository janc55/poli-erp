export const CLINIC_PUBLIC = {
  name: process.env.CLINIC_PUBLIC_NAME?.trim() || 'Policonsultorio UNIOR',
  address:
    process.env.CLINIC_PUBLIC_ADDRESS?.trim() || 'Potosí entre Bolívar y Sucre',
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

export const CLINIC_WHATSAPP = '71847037';
export const CLINIC_PHONE = '2 5281110';
export const CLINIC_ADDRESS = 'Potosí entre Bolívar y Sucre';
export const CLINIC_WEBSITE = 'https://policonsultorio.unior.edu.bo';
export const CLINIC_NAME = 'Policonsultorio UNIOR';

export function normalizeBoliviaPhone(input?: string | null): string | null {
  if (!input) return null;
  const digits = input.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('591') && digits.length >= 11) return digits;
  if (digits.length === 8) return `591${digits}`;
  if (digits.startsWith('0') && digits.length === 9) return `591${digits.slice(1)}`;
  return digits;
}

export function buildAppointmentWhatsAppUrl(input: {
  phone?: string | null;
  patientName?: string;
  doctorName?: string;
  specialty?: string;
  dateTime?: string;
}): string | null {
  const phone = normalizeBoliviaPhone(input.phone);
  if (!phone) return null;

  const date = input.dateTime
    ? new Intl.DateTimeFormat('es-BO', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'America/La_Paz',
      }).format(new Date(input.dateTime))
    : '';
  const time = input.dateTime
    ? new Intl.DateTimeFormat('es-BO', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'America/La_Paz',
      }).format(new Date(input.dateTime))
    : '';

  const message = [
    `Hola ${input.patientName ?? ''}, te saludamos de ${CLINIC_NAME}.`,
    '',
    `Tu cita con ${input.doctorName ?? 'nuestro equipo'}${input.specialty ? ` (${input.specialty})` : ''} es el ${date} a las ${time}.`,
    '',
    `Dirección: ${CLINIC_ADDRESS}`,
    `Teléfono: ${CLINIC_PHONE}`,
    `WhatsApp: ${CLINIC_WHATSAPP}`,
    `Web: ${CLINIC_WEBSITE}`,
    '',
    'Para confirmar o reprogramar, responde a este mensaje o escríbenos al WhatsApp ' + CLINIC_WHATSAPP + '.',
  ].join('\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

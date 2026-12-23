import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { CLINIC_PUBLIC, clinicWhatsappUrl } from './clinic-public';

export const EMAIL_LOGO_CID = 'unior-logo';

let cachedLogo: Buffer | null | undefined;

export function getEmailLogoBuffer(): Buffer | null {
  if (cachedLogo === undefined) {
    const file = join(__dirname, '../../assets/brand/logo.png');
    cachedLogo = existsSync(file) ? readFileSync(file) : null;
  }
  return cachedLogo;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface BrandEmailCta {
  label: string;
  url: string;
}

export interface BrandEmailOptions {
  title: string;
  preheader?: string;
  badge?: string;
  body: string;
  cta?: BrandEmailCta;
  note?: string;
}

/**
 * Plantilla HTML de correo con la identidad de Policonsultorio UNIOR.
 * Usa tablas y estilos inline para compatibilidad con Gmail, Outlook y Apple Mail.
 */
export function renderBrandEmail({
  title,
  preheader,
  badge,
  body,
  cta,
  note,
}: BrandEmailOptions): string {
  const clinic = CLINIC_PUBLIC;
  const websiteLabel = clinic.website.replace(/^https?:\/\//, '');
  const logo = getEmailLogoBuffer();
  const logoHtml = logo
    ? `<img src="cid:${EMAIL_LOGO_CID}" alt="${escapeHtml(clinic.name)}" width="150" height="75" style="display:block;width:150px;height:auto;max-width:150px;border:0;outline:none;text-decoration:none;" />`
    : `<span style="display:block;padding:8px 12px;color:#911A1C;font-size:15px;font-weight:800;white-space:nowrap;">${escapeHtml(clinic.name)}</span>`;

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light only" />
    <meta name="supported-color-schemes" content="light only" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F5F5F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F2937;-webkit-text-size-adjust:100%;">
    ${
      preheader
        ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${escapeHtml(preheader)}</div>`
        : ''
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#F5F5F5;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:620px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E5E7EB;box-shadow:0 12px 32px rgba(21,21,24,0.08);">
            <tr>
              <td align="center" bgcolor="#C82022" style="background-color:#C82022;background-image:linear-gradient(135deg,#911A1C 0%,#C82022 52%,#EE312E 100%);padding:26px 24px 22px;">
                <div style="display:inline-block;background-color:#FFFFFF;border-radius:12px;padding:8px 16px;margin-bottom:12px;">
                  ${logoHtml}
                </div>
                <div style="color:#FFFFFF;font-size:20px;line-height:1.25;font-weight:700;letter-spacing:-0.01em;">
                  ${escapeHtml(clinic.name)}
                </div>
                <div style="color:#FFE4E4;font-size:12px;line-height:1.45;margin-top:4px;">
                  ${escapeHtml(clinic.address)}
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 28px 6px;">
                ${
                  badge
                    ? `<div style="display:inline-block;margin-bottom:10px;padding:4px 10px;border-radius:999px;background-color:#FDECEC;color:#911A1C;font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">${escapeHtml(badge)}</div>`
                    : ''
                }
                <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#911A1C;font-weight:700;">${escapeHtml(title)}</h1>
                <div style="font-size:15px;line-height:1.65;color:#374151;">
                  ${body}
                </div>
                ${
                  cta
                    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px;">
                        <tr>
                          <td bgcolor="#C82022" style="border-radius:10px;background-color:#C82022;background-image:linear-gradient(135deg,#911A1C,#EE312E);">
                            <a href="${escapeHtml(cta.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-size:14px;line-height:1.2;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                              ${escapeHtml(cta.label)}
                            </a>
                          </td>
                        </tr>
                      </table>`
                    : ''
                }
                ${
                  note
                    ? `<div style="margin:18px 0 4px;padding:12px 14px;border-radius:10px;background-color:#F8FAFC;border-left:4px solid #C82022;color:#58595B;font-size:13px;line-height:1.55;">
                        ${note}
                      </div>`
                    : ''
                }
              </td>
            </tr>
            <tr>
              <td style="padding:8px 28px 26px;">
                <div style="border-top:1px solid #E5E7EB;padding-top:16px;color:#6B7280;font-size:12px;line-height:1.6;">
                  <p style="margin:0 0 4px;">
                    ${escapeHtml(clinic.name)} · ${escapeHtml(clinic.address)}
                  </p>
                  <p style="margin:0;">
                    Tel. ${escapeHtml(clinic.phone)} · WhatsApp ${escapeHtml(clinic.whatsapp)} ·
                    <a href="${escapeHtml(clinic.website)}" target="_blank" rel="noopener noreferrer" style="color:#C82022;text-decoration:none;font-weight:600;">${escapeHtml(websiteLabel)}</a>
                  </p>
                  <p style="margin:10px 0 0;color:#9CA3AF;">
                    Correo automático. Por seguridad, no envíes datos clínicos sensibles respondiendo a este mensaje.
                  </p>
                </div>
              </td>
            </tr>
          </table>
          <div style="max-width:620px;margin:12px auto 0;color:#9CA3AF;font-size:11px;line-height:1.5;text-align:center;">
            Recibes este correo porque tienes una cita o una cuenta asociada a ${escapeHtml(clinic.name)}.
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildPasswordResetEmail(input: {
  firstName: string;
  resetUrl: string;
  expiresMinutes: number;
}) {
  const name = input.firstName.trim() || 'usuario';
  const subject = 'Restablecer contraseña · Policonsultorio UNIOR';
  const html = renderBrandEmail({
    title: 'Restablece tu contraseña',
    preheader:
      'Recibimos una solicitud para restablecer tu contraseña en Poli-ERP.',
    badge: 'Seguridad de la cuenta',
    body: `
      <p style="margin:0 0 14px;">Hola <strong>${escapeHtml(name)}</strong>:</p>
      <p style="margin:0 0 14px;">
        Recibimos una solicitud para restablecer la contraseña de tu cuenta en
        <strong>${escapeHtml(CLINIC_PUBLIC.name)}</strong>.
      </p>
      <p style="margin:0 0 14px;">
        Pulsa el botón para crear una contraseña nueva. El enlace vence en
        <strong>${input.expiresMinutes} minutos</strong> y solo puede usarse una vez.
      </p>
      <p style="margin:0;font-size:13px;color:#58595B;word-break:break-all;">
        Si el botón no funciona, copia y abre este enlace:<br />
        <a href="${escapeHtml(input.resetUrl)}" target="_blank" rel="noopener noreferrer" style="color:#C82022;text-decoration:underline;">${escapeHtml(input.resetUrl)}</a>
      </p>
    `,
    cta: { label: 'Restablecer contraseña', url: input.resetUrl },
    note:
      'Si no solicitaste este cambio, puedes ignorar este correo: tu contraseña actual seguirá funcionando.',
  });
  const text = [
    `Hola ${name}:`,
    '',
    `Recibimos una solicitud para restablecer la contraseña de tu cuenta en ${CLINIC_PUBLIC.name}.`,
    `Abre este enlace para crear una contraseña nueva (vence en ${input.expiresMinutes} minutos y solo puede usarse una vez):`,
    input.resetUrl,
    '',
    'Si no solicitaste este cambio, ignora este correo: tu contraseña actual seguirá funcionando.',
    '',
    `${CLINIC_PUBLIC.name}`,
    CLINIC_PUBLIC.website,
  ].join('\n');
  return { subject, html, text };
}

export function buildPasswordResetCtaUrl(webUrl: string, token: string) {
  const base = webUrl.replace(/\/+$/, '');
  return `${base}/reset-password?token=${encodeURIComponent(token)}`;
}

export function buildWelcomeEmail(input: {
  firstName: string;
  email: string;
  temporaryPassword: string;
  loginUrl: string;
}) {
  const name = input.firstName.trim() || 'usuario';
  const subject = 'Bienvenido a Poli-ERP · Acceso temporal';
  const html = renderBrandEmail({
    title: 'Bienvenido a Poli-ERP',
    preheader: `Tu cuenta de acceso a ${CLINIC_PUBLIC.name} está lista.`,
    badge: 'Acceso al sistema',
    body: `
      <p style="margin:0 0 14px;">Hola <strong>${escapeHtml(name)}</strong>:</p>
      <p style="margin:0 0 14px;">
        Se creó tu cuenta de acceso al sistema de gestión de
        <strong>${escapeHtml(CLINIC_PUBLIC.name)}</strong>. Estos son tus datos de ingreso:
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:16px 0 18px;background-color:#F8FAFC;border:1px solid #E5E7EB;border-radius:10px;">
        <tr>
          <td style="padding:12px 14px;border-bottom:1px solid #EEF0F3;color:#58595B;font-size:13px;width:42%;">Usuario</td>
          <td style="padding:12px 14px;border-bottom:1px solid #EEF0F3;color:#111827;font-size:14px;font-weight:600;word-break:break-all;">${escapeHtml(input.email)}</td>
        </tr>
        <tr>
          <td style="padding:12px 14px;color:#58595B;font-size:13px;">Contraseña temporal</td>
          <td style="padding:12px 14px;color:#111827;font-size:15px;font-weight:700;font-family:Consolas,Menlo,Monaco,monospace;word-break:break-all;">${escapeHtml(input.temporaryPassword)}</td>
        </tr>
      </table>
      <p style="margin:0 0 14px;">
        Al iniciar sesión por primera vez, el sistema te pedirá cambiar esta contraseña temporal
        antes de continuar.
      </p>
    `,
    cta: { label: 'Iniciar sesión', url: input.loginUrl },
    note:
      '<strong>Seguridad:</strong> no compartas esta contraseña temporal. Si no esperabas este correo, comunícate con la administración del sistema.',
  });
  const text = [
    `Hola ${name}:`,
    '',
    `Se creó tu cuenta de acceso a ${CLINIC_PUBLIC.name}.`,
    '',
    `Usuario: ${input.email}`,
    `Contraseña temporal: ${input.temporaryPassword}`,
    '',
    `Al iniciar sesión por primera vez, el sistema te pedirá cambiar esta contraseña temporal antes de continuar.`,
    '',
    `Ingresa en: ${input.loginUrl}`,
    '',
    'Seguridad: no compartas esta contraseña temporal.',
    '',
    `${CLINIC_PUBLIC.name}`,
    CLINIC_PUBLIC.website,
  ].join('\n');
  return { subject, html, text };
}

export function clinicContactText() {
  return `${CLINIC_PUBLIC.phone} · WhatsApp ${CLINIC_PUBLIC.whatsapp} · ${clinicWhatsappUrl()}`;
}

export function buildLabReadyEmail(input: {
  doctorFirstName: string;
  orderNumber: string;
  patientName: string;
  clinicName: string;
  link: string;
}) {
  const subject = `Resultados de laboratorio disponibles · ${input.orderNumber}`;
  const text = [
    `Hola ${input.doctorFirstName},`,
    '',
    `Los resultados de la orden ${input.orderNumber} del paciente ${input.patientName} ya están validados y disponibles en ${input.clinicName}.`,
    '',
    `Puedes revisarlos en: ${input.link}`,
    '',
    'Por seguridad, este correo no incluye valores clínicos. Ingresa al sistema para ver el detalle.',
  ].join('\n');
  const html = renderBrandEmail({
    title: 'Resultados de laboratorio disponibles',
    badge: 'Laboratorio',
    preheader: `Orden ${input.orderNumber} validada para ${input.patientName}.`,
    body: `
      <p style="margin:0 0 14px;">Hola <strong>${escapeHtml(input.doctorFirstName)}</strong>:</p>
      <p style="margin:0 0 14px;">
        Los resultados de la orden <strong>${escapeHtml(input.orderNumber)}</strong>
        del paciente <strong>${escapeHtml(input.patientName)}</strong> ya están validados
        y disponibles en ${escapeHtml(input.clinicName)}.
      </p>
      <p style="margin:0 0 14px;">Ingresa al sistema para revisar el detalle.</p>
    `,
    cta: { label: 'Ver resultados en el sistema', url: input.link },
    note: '<strong>Privacidad:</strong> por seguridad, este correo no incluye valores clínicos. Ingresa al sistema para ver el detalle.',
  });
  return { subject, html, text };
}

export function buildImagingReadyEmail(input: {
  doctorFirstName: string;
  orderNumber: string;
  patientName: string;
  clinicName: string;
  link: string;
}) {
  const subject = `Informe de imagenología disponible · ${input.orderNumber}`;
  const text = [
    `Hola ${input.doctorFirstName},`,
    '',
    `El informe de la orden de imagenología ${input.orderNumber} del paciente ${input.patientName} ya está validado y disponible en ${input.clinicName}.`,
    '',
    `Puedes revisarlo en: ${input.link}`,
    '',
    'Por seguridad, este correo no incluye hallazgos clínicos. Ingresa al sistema para ver el detalle.',
  ].join('\n');
  const html = renderBrandEmail({
    title: 'Informe de imagenología disponible',
    badge: 'Imagenología',
    preheader: `Orden ${input.orderNumber} validada para ${input.patientName}.`,
    body: `
      <p style="margin:0 0 14px;">Hola <strong>${escapeHtml(input.doctorFirstName)}</strong>:</p>
      <p style="margin:0 0 14px;">
        El informe de la orden de imagenología <strong>${escapeHtml(input.orderNumber)}</strong>
        del paciente <strong>${escapeHtml(input.patientName)}</strong> ya está validado
        y disponible en ${escapeHtml(input.clinicName)}.
      </p>
      <p style="margin:0 0 14px;">Ingresa al sistema para revisar el detalle.</p>
    `,
    cta: { label: 'Ver informe en el sistema', url: input.link },
    note: '<strong>Privacidad:</strong> por seguridad, este correo no incluye hallazgos clínicos. Ingresa al sistema para ver el detalle.',
  });
  return { subject, html, text };
}

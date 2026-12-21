import { Logger } from '@nestjs/common';
import { EMAIL_FROM, EMAIL_FROM_NAME } from './clinic-public';
import { EMAIL_LOGO_CID, getEmailLogoBuffer } from './email-layout';

export interface TransactionalEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailSendResult {
  provider: string;
  providerMessageId: string | null;
}

const logger = new Logger('Mail');

function maskEmail(value: string) {
  const [user, domain] = value.split('@');
  if (!domain) return value;
  return `${user.slice(0, 2)}***@${domain}`;
}

/**
 * Envía un correo transaccional por Resend con el logo embebido (CID).
 * En desarrollo, sin API key o con NOTIFICATIONS_DRY_RUN=true, solo registra log.
 */
export async function sendTransactionalEmail(
  message: TransactionalEmail,
): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (
    (process.env.NOTIFICATIONS_DRY_RUN ?? 'false') === 'true' ||
    !apiKey
  ) {
    logger.log(
      `[DRY RUN] ${message.subject} -> ${maskEmail(message.to)}`,
    );
    return { provider: 'dry-run', providerMessageId: 'dry-run' };
  }

  const logo = getEmailLogoBuffer();
  const attachments = logo
    ? [
        {
          filename: 'logo.png',
          content: logo.toString('base64'),
          content_id: EMAIL_LOGO_CID,
          content_type: 'image/png',
        },
      ]
    : undefined;

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `${EMAIL_FROM_NAME} <${EMAIL_FROM}>`,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
      ...(attachments && { attachments }),
      ...(process.env.RESEND_REPLY_TO && {
        reply_to: process.env.RESEND_REPLY_TO,
      }),
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Resend ${response.status}: ${body.slice(0, 300)}`);
  }

  const data = (await response.json()) as { id?: string };
  return { provider: 'resend', providerMessageId: data.id ?? null };
}

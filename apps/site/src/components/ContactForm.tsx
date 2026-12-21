'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Barcode } from '@/components/Barcode';
import { clientApiBase } from '@/lib/public-api';
import { siteConfig, whatsappUrl } from '@/content/site';
import { services } from '@/content/services';

export function ContactForm() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [service, setService] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentUrl, setSentUrl] = useState('');

  function whatsAppText() {
    return [
      'Hola, me gustaría solicitar información.',
      '',
      `Nombre: ${name.trim()}`,
      `Teléfono: ${phone.trim()}`,
      ...(email.trim() ? [`Correo: ${email.trim()}`] : []),
      `Servicio de interés: ${service}`,
      ...(message.trim() ? [`Mensaje: ${message.trim()}`] : []),
    ].join('\n');
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSentUrl('');
    if (!name.trim() || !phone.trim() || !service) {
      setError('Completa tu nombre, teléfono y el servicio de interés.');
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`${clientApiBase()}/api/public/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          ...(email.trim() ? { email: email.trim() } : {}),
          service,
          ...(message.trim() ? { message: message.trim() } : {}),
          ...(website ? { website } : {}),
        }),
      });
      if (!response.ok) {
        let detail = 'No pudimos registrar tu consulta.';
        try {
          const body = (await response.json()) as { message?: string | string[] };
          if (typeof body.message === 'string') detail = body.message;
          else if (Array.isArray(body.message)) detail = body.message.join(' ');
        } catch {
          // Respuesta sin JSON: conservar mensaje genérico.
        }
        throw new Error(detail);
      }
      setSentUrl(whatsappUrl(whatsAppText()));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No pudimos registrar tu consulta. Intenta nuevamente.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const formLocked = Boolean(sentUrl);

  return (
    <form
      onSubmit={submit}
      className="relative overflow-hidden rounded-2xl border border-ink/10 bg-paper"
      noValidate
    >
      <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="contact-website">No completar</label>
        <input
          id="contact-website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>

      <div className="flex items-center justify-between gap-4 border-b border-ink/10 bg-mist px-5 py-4 text-ink sm:px-8">
        <div>
          <p className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
            Solicitar información
          </p>
          <p className="mt-0.5 text-xs text-ink">
            Registraremos tu consulta para recepción y podrás continuar por WhatsApp.
          </p>
        </div>
        <Barcode className="hidden h-5 w-20 shrink-0 sm:block" />
      </div>

      <div className="p-6 sm:p-8">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="contact-name" className="mb-1.5 block text-sm font-bold text-ink-800">
              Nombre completo *
            </label>
            <input
              id="contact-name"
              name="name"
              autoComplete="name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={formLocked}
              className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand-600 disabled:opacity-70"
              placeholder="Tu nombre…"
            />
          </div>
          <div>
            <label htmlFor="contact-phone" className="mb-1.5 block text-sm font-bold text-ink-800">
              Teléfono / WhatsApp *
            </label>
            <input
              id="contact-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              disabled={formLocked}
              className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand-600 disabled:opacity-70"
              placeholder="Ej. 71234567…"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="contact-email" className="mb-1.5 block text-sm font-bold text-ink-800">
              Correo electrónico
            </label>
            <input
              id="contact-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={formLocked}
              className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand-600 disabled:opacity-70"
              placeholder="Opcional, si prefieres que te respondamos por correo…"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="contact-service" className="mb-1.5 block text-sm font-bold text-ink-800">
              Servicio de interés *
            </label>
            <select
              id="contact-service"
              name="service"
              required
              value={service}
              onChange={(event) => setService(event.target.value)}
              disabled={formLocked}
              className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand-600 disabled:opacity-70"
            >
              <option value="">Selecciona un servicio</option>
              {services.map((item) => (
                <option key={item.slug} value={item.name}>
                  {item.name}
                </option>
              ))}
              <option value="Agendar cita">Agendar cita / otra consulta</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="contact-message" className="mb-1.5 block text-sm font-bold text-ink-800">
              Mensaje
            </label>
            <textarea
              id="contact-message"
              name="message"
              rows={4}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              disabled={formLocked}
              className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand-600 disabled:opacity-70"
              placeholder="Cuéntanos brevemente cómo podemos ayudarte…"
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="mt-5 rounded-lg bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
            {error}{' '}
            <a
              href={whatsappUrl(whatsAppText())}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold underline"
            >
              Escríbenos por WhatsApp
            </a>
            .
          </p>
        ) : null}

        {sentUrl ? (
          <div role="status" className="mt-5 rounded-lg border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-ink">
            <p className="font-bold">
              Tu consulta quedó registrada. Recepción se pondrá en contacto contigo.
            </p>
            <p className="mt-1">
              Si quieres adelantar la conversación,{' '}
              <a
                href={sentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-brand-700 underline"
              >
                continúa por WhatsApp
              </a>
              .
            </p>
          </div>
        ) : null}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <button
            type="submit"
            disabled={submitting || formLocked}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3.5 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {formLocked ? 'Consulta enviada' : submitting ? 'Enviando…' : 'Enviar consulta'}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <a
            href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
            className="inline-flex items-center justify-center rounded-[10px] border border-ink/15 px-5 py-3.5 text-sm font-bold text-ink transition-colors hover:bg-mist"
          >
            Llamar al {siteConfig.phoneDisplay}
          </a>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-ink-600">
          Usaremos tus datos únicamente para responder tu consulta. No envíes
          información clínica sensible por este formulario. Para resultados
          médicos, comunícate con recepción.
        </p>
      </div>
    </form>
  );
}

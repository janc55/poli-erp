'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Barcode } from '@/components/Barcode';
import { siteConfig, whatsappUrl } from '@/content/site';
import { services } from '@/content/services';

export function ContactForm() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [service, setService] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sentUrl, setSentUrl] = useState('');

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (!name.trim() || !phone.trim() || !service) {
      setError('Completa tu nombre, teléfono y el servicio de interés.');
      return;
    }
    const text = [
      'Hola, me gustaría solicitar información.',
      '',
      `Nombre: ${name.trim()}`,
      `Teléfono: ${phone.trim()}`,
      `Servicio de interés: ${service}`,
      ...(message.trim() ? [`Mensaje: ${message.trim()}`] : []),
    ].join('\n');
    const url = whatsappUrl(text);
    setSentUrl(url);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <form
      onSubmit={submit}
      className="overflow-hidden rounded-2xl border border-ink/10 bg-paper"
      noValidate
    >
      <div className="flex items-center justify-between gap-4 border-b border-ink/10 bg-mist px-5 py-4 text-ink sm:px-8">
        <div>
          <p className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
            Solicitar información
          </p>
          <p className="mt-0.5 text-xs text-ink">
            Se abrirá WhatsApp con tu mensaje listo para enviar.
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
              className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand-600"
              placeholder="Tu nombre…"
            />
          </div>
          <div>
            <label htmlFor="contact-phone" className="mb-1.5 block text-sm font-bold text-ink-800">
              Teléfono *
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
              className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand-600"
              placeholder="Ej. 71234567…"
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
              className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand-600"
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
              className="w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand-600"
              placeholder="Cuéntanos brevemente cómo podemos ayudarte…"
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="mt-5 rounded-lg bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
            {error}
          </p>
        ) : null}

        {sentUrl ? (
          <p role="status" className="mt-5 rounded-lg border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-ink">
            Abrimos WhatsApp en una nueva pestaña. Si no se abrió,{' '}
            <a href={sentUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-brand-700 underline">
              toca aquí para continuar
            </a>
            .
          </p>
        ) : null}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <button
            type="submit"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3.5 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110"
          >
            Enviar por WhatsApp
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
          No envíes información clínica sensible por este formulario. Para
          resultados médicos, comunícate con recepción.
        </p>
      </div>
    </form>
  );
}

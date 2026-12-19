'use client';

import { useState } from 'react';
import { MessageCircle, Phone, Send } from 'lucide-react';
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
      `Hola, me gustaría solicitar información.`,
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
      className="rounded-2xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8"
      noValidate
    >
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-xl font-semibold text-ink-900">
            Solicitar información
          </h2>
          <p className="text-sm text-ink-500">
            Se abrirá WhatsApp con tu mensaje listo para enviar.
          </p>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        <div>
          <label htmlFor="contact-name" className="mb-1.5 block text-sm font-medium text-ink-800">
            Nombre completo *
          </label>
          <input
            id="contact-name"
            name="name"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            placeholder="Tu nombre"
          />
        </div>
        <div>
          <label htmlFor="contact-phone" className="mb-1.5 block text-sm font-medium text-ink-800">
            Teléfono *
          </label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            placeholder="Ej. 71234567"
          />
        </div>
        <div>
          <label htmlFor="contact-service" className="mb-1.5 block text-sm font-medium text-ink-800">
            Servicio de interés *
          </label>
          <select
            id="contact-service"
            name="service"
            required
            value={service}
            onChange={(event) => setService(event.target.value)}
            className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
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
        <div>
          <label htmlFor="contact-message" className="mb-1.5 block text-sm font-medium text-ink-800">
            Mensaje
          </label>
          <textarea
            id="contact-message"
            name="message"
            rows={3}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            className="w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            placeholder="Cuéntanos brevemente cómo podemos ayudarte"
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {sentUrl ? (
        <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          Abrimos WhatsApp en una nueva pestaña. Si no se abrió,{' '}
          <a href={sentUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
            toca aquí para continuar
          </a>
          .
        </p>
      ) : null}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button
          type="submit"
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 motion-reduce:transform-none"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          Enviar por WhatsApp
        </button>
        <a
          href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-800 hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          Llamar
        </a>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-400">
        No envíes información clínica sensible por este formulario. Para
        resultados médicos, comunícate con recepción.
      </p>
    </form>
  );
}

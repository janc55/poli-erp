import {
  EMAIL_LOGO_CID,
  buildImagingReadyEmail,
  buildLabReadyEmail,
  buildPasswordResetEmail,
  renderBrandEmail,
} from './email-layout';

describe('Email layout de marca', () => {
  it('usa el degradado rojo, logo CID y botón con degradado', () => {
    const html = renderBrandEmail({
      title: 'Cita confirmada',
      preheader: 'Tu cita quedó confirmada',
      badge: 'Cita confirmada',
      body: '<p>Hola Ana</p>',
      cta: { label: 'Consultar por WhatsApp', url: 'https://wa.me/59171847037' },
      note: 'Llega 10 minutos antes.',
    });

    expect(html).toContain('linear-gradient(135deg,#911A1C 0%,#C82022 52%,#EE312E 100%)');
    expect(html).toContain(`cid:${EMAIL_LOGO_CID}`);
    expect(html).toContain('Cita confirmada');
    expect(html).toContain('https://wa.me/59171847037');
    expect(html).toContain('Policonsultorio UNIOR');
  });

  it('genera el correo de restablecimiento con enlace y expiración', () => {
    const resetUrl = 'https://erp.unior.test/reset-password?token=abc123';
    const email = buildPasswordResetEmail({
      firstName: 'Ana',
      resetUrl,
      expiresMinutes: 60,
    });

    expect(email.subject).toContain('Restablecer contraseña');
    expect(email.html).toContain(resetUrl);
    expect(email.html).toContain('60 minutos');
    expect(email.html).toContain('Restablecer contraseña');
    expect(email.text).toContain(resetUrl);
    expect(email.text).toContain('60 minutos');
  });

  it('genera avisos de laboratorio e imagenología con enlace al sistema', () => {
    const lab = buildLabReadyEmail({
      doctorFirstName: 'Juan',
      orderNumber: 'LAB-2026-000001',
      patientName: 'Ana Pérez',
      clinicName: 'Policonsultorio UNIOR',
      link: 'https://erp.unior.test/lab-orders/1',
    });
    expect(lab.subject).toContain('Resultados de laboratorio disponibles');
    expect(lab.html).toContain('https://erp.unior.test/lab-orders/1');
    expect(lab.html).toContain('cid:unior-logo');

    const imaging = buildImagingReadyEmail({
      doctorFirstName: 'Juan',
      orderNumber: 'IMG-2026-000001',
      patientName: 'Ana Pérez',
      clinicName: 'Policonsultorio UNIOR',
      link: 'https://erp.unior.test/imaging-orders/1',
    });
    expect(imaging.subject).toContain('Informe de imagenología disponible');
    expect(imaging.html).toContain('https://erp.unior.test/imaging-orders/1');
    expect(imaging.html).toContain('cid:unior-logo');
  });
});

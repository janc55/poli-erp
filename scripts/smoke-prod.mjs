#!/usr/bin/env node
/**
 * Smoke de producción para Poli-ERP.
 *
 * Uso:
 *   API_URL=https://api.tudominio.com \
 *   WEB_URL=https://erp.tudominio.com \
 *   SMOKE_EMAIL=admin@tudominio.com \
 *   SMOKE_PASSWORD=... \
 *   node scripts/smoke-prod.mjs
 *
 * Opcionales:
 *   RECEIPT_ID=<uuid>          verifica descarga PDF de un recibo
 *   SMOKE_PATIENT_ID=<uuid>    sube y descarga un documento de prueba
 *   EXPECT_SWAGGER=false       exige /api/docs oculto (producción)
 */

const API_URL = (process.env.API_URL ?? 'http://localhost:3001').replace(/\/$/, '');
const WEB_URL = (process.env.WEB_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const EMAIL = process.env.SMOKE_EMAIL;
const PASSWORD = process.env.SMOKE_PASSWORD;
const EXPECT_SWAGGER = process.env.EXPECT_SWAGGER;

const results = [];
let token = '';

function ok(name, detail = '') {
  results.push({ name, status: 'OK', detail });
  console.log(`✅ ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, error) {
  results.push({ name, status: 'FAIL', detail: error });
  console.error(`❌ ${name} — ${error}`);
}

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  return response;
}

async function main() {
  console.log(`Smoke API: ${API_URL}`);
  console.log(`Smoke Web: ${WEB_URL}`);

  const health = await request('/api/health');
  const healthBody = await health.json().catch(() => ({}));
  if (health.status === 200 && healthBody.database === 'up') {
    ok('health', `${health.status} database=${healthBody.database}`);
  } else {
    fail('health', `${health.status} ${JSON.stringify(healthBody)}`);
  }

  const web = await fetch(`${WEB_URL}/login`);
  if (web.status === 200) ok('web /login', String(web.status));
  else fail('web /login', String(web.status));

  if (EXPECT_SWAGGER === 'false') {
    const swagger = await request('/api/docs');
    if (swagger.status === 404) ok('swagger oculto', '404');
    else fail('swagger oculto', `se esperaba 404, llegó ${swagger.status}`);
  }

  const socket = await fetch(
    `${API_URL}/socket.io/?EIO=4&transport=polling`,
  );
  const socketBody = await socket.text();
  if (socket.status === 200 && socketBody.startsWith('0{')) {
    ok('socket.io handshake', 'polling 200');
  } else {
    fail('socket.io handshake', `${socket.status} ${socketBody.slice(0, 80)}`);
  }

  if (!EMAIL || !PASSWORD) {
    fail('login', 'faltan SMOKE_EMAIL / SMOKE_PASSWORD');
  } else {
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    });
    const loginBody = await login.json().catch(() => ({}));
    if (login.status === 201 && loginBody.accessToken) {
      token = loginBody.accessToken;
      ok('login', loginBody.user?.email ?? EMAIL);

      const me = await request('/api/auth/me');
      const meBody = await me.json().catch(() => ({}));
      if (me.status === 200 && meBody.email === EMAIL) {
        ok('auth/me', meBody.email);
      } else {
        fail('auth/me', `${me.status}`);
      }
    } else {
      fail('login', `${login.status} ${JSON.stringify(loginBody)}`);
    }
  }

  if (process.env.RECEIPT_ID && token) {
    const pdf = await request(
      `/api/receipts/${process.env.RECEIPT_ID}/pdf`,
    );
    const bytes = Buffer.from(await pdf.arrayBuffer());
    if (pdf.status === 200 && bytes.subarray(0, 4).toString() === '%PDF') {
      ok('recibo PDF', `${bytes.length} bytes`);
    } else {
      fail('recibo PDF', `${pdf.status} ${bytes.subarray(0, 8).toString()}`);
    }
  }

  if (process.env.SMOKE_PATIENT_ID && token) {
    try {
      const form = new FormData();
      const pdf = Buffer.from(
        '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF',
      );
      form.append(
        'file',
        new Blob([pdf], { type: 'application/pdf' }),
        'smoke-produccion.pdf',
      );
      form.append('patientId', process.env.SMOKE_PATIENT_ID);
      form.append('type', 'OTHER');

      const upload = await request('/api/documents/upload', {
        method: 'POST',
        body: form,
      });
      const uploadBody = await upload.json().catch(() => ({}));
      if (upload.status !== 201 || !uploadBody.data?.id) {
        throw new Error(`upload ${upload.status} ${JSON.stringify(uploadBody)}`);
      }
      const documentId = uploadBody.data.id;

      const download = await request(`/api/documents/${documentId}/download`);
      const downloaded = Buffer.from(await download.arrayBuffer());
      if (
        download.status !== 200 ||
        downloaded.subarray(0, 4).toString() !== '%PDF'
      ) {
        throw new Error(`download ${download.status}`);
      }
      ok('upload/download documento', `${downloaded.length} bytes`);
      await request(`/api/documents/${documentId}`, { method: 'DELETE' });
    } catch (error) {
      fail('upload/download documento', String(error));
    }
  }

  const failed = results.filter((item) => item.status === 'FAIL').length;
  console.log('');
  console.log(`Resultado: ${results.length - failed}/${results.length} OK`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error('Smoke abortado:', error);
  process.exitCode = 1;
});

// @ts-nocheck
/* eslint-disable */
// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Edge Function `avisar-opinion` v2 (avisos FIRMADOS), desplegada en producción el 3-dic-2026 (tras «Prueba aviso 2»).
// Este archivo es del 27-dic-2026: se despliega primero en forja-dev.
// Cambio frente a v1: ya no hay secreto compartido en la cabecera. El disparador manda `x-forja-hora` y `x-forja-firma`
// (HMAC-SHA256 con el secreto de Vault) y esta función pregunta a la base `aviso_verificar(hora, firma, cuerpo)`, que comprueba
// la firma, la ventana de 5 minutos y que el aviso no se haya usado antes. Esta función NO conoce el secreto: llama con la clave
// PUBLICABLE (pública por diseño), nunca con la de servicio.
// Secretos de la función (Supabase → Edge Functions → Secrets): AVISO_SMTP_USUARIO, AVISO_SMTP_CLAVE, AVISO_DESTINO (opcional).
// AVISO_SECRETO ya no hace falta y debe borrarse al pasar a v2.
import nodemailer from 'npm:nodemailer@11.4.0';

import { construirCorreo, validarAviso } from './correo.ts';

const json = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });

// Lee como mucho `max` bytes: null = demasiado grande.
const MAX_BYTES = 2048;
async function leerCuerpo(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get('content-length') ?? 0) > max) return null;
  const lector = req.body?.getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;
  while (lector) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > max) { await lector.cancel().catch(() => {}); return null; }
    trozos.push(value);
  }
  return await new Blob(trozos).text();
}

function clavePublicable(): string | null {
  try {
    const m = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
    const v = m.default ?? Object.values(m)[0];
    if (typeof v === 'string' && v.startsWith('sb_publishable_')) return v;
  } catch { /* sin claves nuevas */ }
  return Deno.env.get('SUPABASE_ANON_KEY') ?? null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json(405, { error: 'método no permitido' });
  const hora = Number(req.headers.get('x-forja-hora'));
  const firma = req.headers.get('x-forja-firma') ?? '';
  if (!Number.isSafeInteger(hora) || !/^[0-9a-f]{64}$/.test(firma)) return json(401, { error: 'no autorizado' });
  const bruto = await leerCuerpo(req, MAX_BYTES).catch(() => '');
  if (bruto === null) return json(413, { error: 'demasiado grande' });

  const base = Deno.env.get('SUPABASE_URL'); const clave = clavePublicable();
  if (!base || !clave) return json(500, { error: 'configuración incompleta' });
  let valido = false;
  try {
    const r = await fetch(`${base}/rest/v1/rpc/aviso_verificar`, {
      method: 'POST', headers: { apikey: clave, 'content-type': 'application/json' },
      body: JSON.stringify({ p_hora: hora, p_firma: firma, p_cuerpo: bruto }), signal: AbortSignal.timeout(5000),
    });
    valido = r.ok && (await r.json()) === true;
  } catch { valido = false; }
  if (!valido) return json(401, { error: 'no autorizado' });

  let aviso;
  try { aviso = validarAviso(JSON.parse(bruto)); } catch { aviso = null; }
  if (!aviso) return json(400, { error: 'aviso no válido' });
  console.log('aviso aceptado (v2, solo firmado)');

  const usuario = Deno.env.get('AVISO_SMTP_USUARIO');
  const claveSmtp = Deno.env.get('AVISO_SMTP_CLAVE');
  if (!usuario || !claveSmtp) return json(500, { error: 'faltan los datos del correo' });
  const destino = Deno.env.get('AVISO_DESTINO') || usuario;
  const ref = new URL(base).hostname.split('.')[0];
  const { asunto, texto, html } = construirCorreo(aviso, ref);
  try {
    const transporte = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: usuario, pass: claveSmtp },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000, disableFileAccess: true, disableUrlAccess: true,
    });
    await transporte.sendMail({ from: `FORJA BETA <${usuario}>`, to: destino, subject: asunto, text: texto, html });
    return json(200, { ok: true, formato: 'firmado-v2' });
  } catch (e) {
    console.error('no se pudo enviar el aviso:', e instanceof Error ? e.message : 'error');
    return json(502, { error: 'no se pudo enviar' });
  }
});

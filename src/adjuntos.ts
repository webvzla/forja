// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Capturas de pantalla opcionales de «Ayuda y opiniones».
//   · Solo JPG, PNG o WebP; 1 por opinión; hasta 2 MB (el mismo tope que el bucket privado del servidor); 10 por persona.
//   · Antes de subirla se REDUCE (lado máximo 1600 px) y se RECODIFICA en el dispositivo: eso borra los metadatos (ubicación, cámara,
//     fecha, miniaturas). Un comprobador (`tieneMetadatos`) lo verifica sobre el archivo final antes de subir.
//   · Nada de esto toca la red salvo la subida a su carpeta privada `<id>/<uuid>.<ext>` (ver supabase/migrations, migración 9).
// Las partes puras (validar, ruta, detectar metadatos, mensajes) se prueban con Node; las que usan el navegador (canvas) se prueban
// en Chrome (scripts/pruebas/e2e-adjuntos.mjs).

export const BUCKET_ADJUNTOS = 'opiniones-adjuntos';
export const ADJUNTO_MAX_BYTES = 2 * 1024 * 1024; // lo que se sube
export const ENTRADA_MAX_BYTES = 15 * 1024 * 1024; // lo máximo que se acepta elegir (después se reduce)
export const LADO_MAX = 1600;
export const MAX_CAPTURAS_POR_PERSONA = 10;
export const TIPOS_ADJUNTO = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type TipoAdjunto = (typeof TIPOS_ADJUNTO)[number];

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const extensionDe = (tipo: string): string | null => EXT[tipo] ?? null;

export function formatoBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

// Mensaje de error (o null si vale) para el archivo que se acaba de elegir, antes de procesarlo.
export function validarEntrada(tipo: string, bytes: number): string | null {
  if (!(TIPOS_ADJUNTO as readonly string[]).includes(tipo)) return 'Solo se admiten imágenes JPG, PNG o WebP.';
  if (bytes <= 0) return 'El archivo está vacío.';
  if (bytes > ENTRADA_MAX_BYTES) return `La imagen pesa demasiado (máximo ${formatoBytes(ENTRADA_MAX_BYTES)} antes de reducirla).`;
  return null;
}

const UUID_V4 = () => {
  const c = typeof crypto !== 'undefined' ? crypto : undefined;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
export const uuidNuevo = UUID_V4;

// Ruta en el almacén: `<id de la persona>/<uuid>.<ext>` (es lo único que permite la política del servidor).
export function rutaAdjunto(uid: string, uuid: string, tipo: string): string {
  const ext = extensionDe(tipo);
  if (!ext) throw new Error('tipo no admitido');
  return `${uid}/${uuid}.${ext}`;
}

// ¿Lleva metadatos el archivo? (EXIF, XMP, IPTC, comentarios, textos de PNG, fecha). Mira solo la estructura, no pinta nada.
export function tieneMetadatos(b: Uint8Array): boolean {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  // JPEG
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 4 <= b.length) {
      if (b[i] !== 0xff) return false;
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xda || m === 0xd9) return false; // empieza la imagen
      const len = (b[i + 2] << 8) | b[i + 3];
      if (m === 0xe1 && (ascii(i + 4, 4) === 'Exif' || ascii(i + 4, 28).startsWith('http://ns.adobe.com/xap'))) return true;
      if (m === 0xed || m === 0xfe) return true; // APP13 (IPTC/Photoshop) y comentarios
      if (m >= 0xe3 && m <= 0xef && m !== 0xee) return true; // otros APPn con datos de aplicaciones
      i += 2 + len;
    }
    return false;
  }
  // PNG
  if (b[0] === 0x89 && ascii(1, 3) === 'PNG') {
    let i = 8;
    while (i + 8 <= b.length) {
      const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
      const tipo = ascii(i + 4, 4);
      if (['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(tipo)) return true;
      if (tipo === 'IEND') return false;
      i += 12 + len;
    }
    return false;
  }
  // WebP (RIFF)
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    let i = 12;
    while (i + 8 <= b.length) {
      const tipo = ascii(i, 4);
      const len = b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24);
      if (tipo === 'EXIF' || tipo === 'XMP ') return true;
      i += 8 + len + (len & 1);
    }
    return false;
  }
  return false;
}

// Quita del archivo YA recodificado los bloques de metadatos que pueda añadir el propio codificador del navegador (Safari en iPhone
// y Mac codifica el lienzo con ImageIO, que puede escribir un bloque EXIF/XMP con datos técnicos del lienzo). Es estructural: copia
// los bloques de imagen tal cual y descarta exactamente los que `tieneMetadatos` considera metadatos. Si el archivo no se entiende,
// lo devuelve igual (y el comprobador decidirá). No toca los píxeles.
export function quitarMetadatos(b: Uint8Array): Uint8Array {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  // JPEG: se conservan SOI, APP0 (JFIF), APP2 (perfil de color), APP14 (Adobe) y todo lo demás; se quitan APP1 (EXIF/XMP),
  // APP3-APP13 y APP15 (datos de aplicaciones) y COM (comentarios). Desde SOS se copia el resto entero.
  if (b[0] === 0xff && b[1] === 0xd8) {
    const partes: Uint8Array[] = [b.subarray(0, 2)];
    let i = 2;
    while (i + 4 <= b.length) {
      if (b[i] !== 0xff) return b;
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xda || m === 0xd9) { partes.push(b.subarray(i)); return unir(partes); }
      const len = (b[i + 2] << 8) | b[i + 3];
      if (len < 2 || i + 2 + len > b.length) return b;
      const fuera = m === 0xe1 || m === 0xfe || (m >= 0xe3 && m <= 0xef && m !== 0xee);
      if (!fuera) partes.push(b.subarray(i, i + 2 + len));
      i += 2 + len;
    }
    return b;
  }
  // PNG: se quitan los trozos eXIf, tEXt, zTXt, iTXt y tIME (cada trozo lleva su propio CRC, así que quitar uno no rompe los demás).
  if (b[0] === 0x89 && ascii(1, 3) === 'PNG') {
    const partes: Uint8Array[] = [b.subarray(0, 8)];
    let i = 8;
    while (i + 12 <= b.length) {
      const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
      const tipo = ascii(i + 4, 4);
      const fin = i + 12 + len;
      if (fin > b.length) return b;
      if (!['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(tipo)) partes.push(b.subarray(i, fin));
      i = fin;
      if (tipo === 'IEND') return unir(partes);
    }
    return b;
  }
  // WebP: se quitan los trozos EXIF y XMP, se apagan sus avisos en VP8X y se corrige el tamaño de RIFF.
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const partes: Uint8Array[] = [];
    let i = 12;
    while (i + 8 <= b.length) {
      const tipo = ascii(i, 4);
      const len = (b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24)) >>> 0;
      const fin = i + 8 + len + (len & 1);
      if (fin > b.length + (len & 1)) return b;
      if (tipo !== 'EXIF' && tipo !== 'XMP ') {
        const t = b.slice(i, Math.min(fin, b.length));
        if (tipo === 'VP8X' && t.length > 8) t[8] &= ~0x0c; // bits de EXIF (0x08) y XMP (0x04)
        partes.push(t);
      }
      i = fin;
    }
    const cuerpo = unir(partes);
    const total = 4 + cuerpo.length;
    return unir([Uint8Array.from([0x52, 0x49, 0x46, 0x46, total & 255, (total >> 8) & 255, (total >> 16) & 255, (total >>> 24) & 255, 0x57, 0x45, 0x42, 0x50]), cuerpo]);
  }
  return b;
}

function unir(partes: Uint8Array[]): Uint8Array {
  const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of partes) { r.set(p, o); o += p.length; }
  return r;
}

// Mensaje claro para los errores del almacén (no se enseñan textos técnicos).
export function mensajeErrorSubida(msg: string): string {
  const m = (msg ?? '').toLowerCase();
  if (/row-level security|unauthorized|403/.test(m)) return `No se pudo subir la captura: has llegado al máximo de ${MAX_CAPTURAS_POR_PERSONA} capturas de la beta. Envía la opinión sin captura o escríbenos por correo.`;
  if (/exceeded|too large|413|size/.test(m)) return 'La captura pesa demasiado. Prueba con otra más pequeña.';
  if (/mime|not supported|415|invalid/.test(m)) return 'Ese tipo de archivo no está admitido. Usa JPG, PNG o WebP.';
  if (/duplicate|exists|409/.test(m)) return 'Esa captura ya estaba subida. Vuelve a intentarlo.';
  return 'No se pudo subir la captura. Revisa tu conexión o quítala y envía la opinión sin ella.';
}

// ---- Solo navegador: reducir y recodificar (borra los metadatos) ----
// Error con un código corto y sin datos personales: se enseña a la persona para que lo pueda copiar en su opinión o correo.
export class ErrorCaptura extends Error {
  constructor(public codigo: string, public pistas: string[] = []) { super(codigo); }
  get referencia(): string { return [this.codigo, ...new Set(this.pistas)].join('·'); }
}

export type ImagenLimpia = { blob: Blob; tipo: TipoAdjunto; ancho: number; alto: number; reducida: boolean };

async function cargar(entrada: Blob, pistas: string[]): Promise<{ dibujable: CanvasImageSource; ancho: number; alto: number; cerrar: () => void }> {
  if (typeof createImageBitmap === 'function') {
    // Con la opción de orientación primero; algunos navegadores no la aceptan y se prueba sin ella; si tampoco, con <img>.
    for (const opciones of [{ imageOrientation: 'from-image' } as ImageBitmapOptions, undefined]) {
      try {
        const bmp = await (opciones ? createImageBitmap(entrada, opciones) : createImageBitmap(entrada));
        if (bmp.width > 0 && bmp.height > 0) return { dibujable: bmp, ancho: bmp.width, alto: bmp.height, cerrar: () => bmp.close() };
        bmp.close();
      } catch {
        /* siguiente forma */
      }
    }
    pistas.push('bitmap');
  }
  const url = URL.createObjectURL(entrada);
  try {
    const img = new Image();
    await new Promise<void>((ok, mal) => { img.onload = () => ok(); img.onerror = () => { pistas.push('img'); mal(new ErrorCaptura('no-se-lee', pistas)); }; img.src = url; });
    return { dibujable: img, ancho: img.naturalWidth, alto: img.naturalHeight, cerrar: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Safari en iPhone limita la memoria total de los lienzos: se devuelven a tamaño 0 en cuanto dejan de hacer falta.
const liberar = (c: HTMLCanvasElement) => { c.width = 0; c.height = 0; };
const aBlob = (c: HTMLCanvasElement, tipo: string, calidad?: number) => new Promise<Blob | null>((r) => c.toBlob(r, tipo, calidad));

export async function limpiarImagen(entrada: Blob): Promise<ImagenLimpia> {
  const pistas: string[] = [];
  const original = await cargar(entrada, pistas);
  if (!(original.ancho > 0 && original.alto > 0)) throw new ErrorCaptura('sin-tamano', pistas);
  try {
    const mayor = Math.max(original.ancho, original.alto);
    let escala = Math.min(1, LADO_MAX / mayor);
    // Se prueba primero con el mismo formato (una captura PNG se queda PNG); si pesa demasiado, JPEG con menos calidad y más pequeña.
    const preferido = (TIPOS_ADJUNTO as readonly string[]).includes(entrada.type) ? entrada.type : 'image/jpeg';
    const intentos: [string, number | undefined][] = preferido === 'image/png' ? [['image/png', undefined], ['image/jpeg', 0.88], ['image/jpeg', 0.75], ['image/jpeg', 0.6]]
      : preferido === 'image/webp' ? [['image/webp', 0.9], ['image/webp', 0.75], ['image/jpeg', 0.75], ['image/png', undefined]] : [['image/jpeg', 0.9], ['image/jpeg', 0.8], ['image/jpeg', 0.65], ['image/png', undefined]]; // PNG al final: hay Safari que no consigue escribir un JPEG
    for (let paso = 0; paso < 5; paso++) {
      const ancho = Math.max(1, Math.round(original.ancho * escala));
      const alto = Math.max(1, Math.round(original.alto * escala));
      const lienzo = document.createElement('canvas');
      lienzo.width = ancho;
      lienzo.height = alto;
      const ctx = lienzo.getContext('2d');
      if (!ctx) throw new ErrorCaptura('sin-lienzo', pistas);
      for (const [tipo, calidad] of intentos) {
        ctx.clearRect(0, 0, ancho, alto);
        if (tipo === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, ancho, alto); }
        ctx.drawImage(original.dibujable, 0, 0, ancho, alto);
        const codificado = await aBlob(lienzo, tipo, calidad);
        if (!codificado) { pistas.push(`nulo-${extensionDe(tipo)}`); continue; } // el navegador no pudo codificar (p. ej., sin memoria)
        if (!(TIPOS_ADJUNTO as readonly string[]).includes(codificado.type)) continue; // el navegador no sabe codificar ese formato
        // El codificador del navegador puede añadir sus propios metadatos (Safari): se quitan y se vuelve a comprobar.
        const bytes = quitarMetadatos(new Uint8Array(await codificado.arrayBuffer()));
        if (tieneMetadatos(bytes)) { pistas.push(`meta-${extensionDe(codificado.type)}`); continue; }
        if (bytes.length > ADJUNTO_MAX_BYTES) { pistas.push('grande'); continue; }
        const blob = new Blob([new Uint8Array(bytes)], { type: codificado.type });
        liberar(lienzo);
        return { blob, tipo: codificado.type as TipoAdjunto, ancho, alto, reducida: blob.size < entrada.size || escala < 1 };
      }
      liberar(lienzo);
      escala *= 0.75;
    }
    throw new ErrorCaptura('sin-salida', pistas);
  } finally {
    original.cerrar();
  }
}

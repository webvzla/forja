// Los ejercicios que FORJA propone, con la clave que usa src/voz.ts, para generar su voz. Los lee del catálogo de src/reglas.ts,
// que no los exporta a propósito: una prueba vigila que ese archivo no cambie.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { claveVoz } from '../../src/voz.ts';

export const ejercicios = [...readFileSync(new URL('../../src/reglas.ts', import.meta.url), 'utf8').matchAll(/\{ n: '([^']+)', p: '/g)].map((m) => ({ nombre: m[1], clave: claveVoz(m[1]) }));
if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(ejercicios));

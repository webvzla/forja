// Pruebas de color: las cifras y los discos se leen en todos los temas, en claro y en oscuro, y las tres metas nunca comparten color.
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/tema.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { TEMAS, contraste, paleta } from '../../src/tema.ts';

const casos = [...TEMAS.map((t) => [t.id, null]), ...['#FF0000', '#0000FF', '#FF8A3D', '#5CB8FF', '#808080', '#FF6FA3'].map((h) => ['personal', h])]
  .flatMap(([tema, personal]) => ['oscuro', 'claro'].map((modo) => ({ tema, personal, modo, texto: 1 })));

test('acento, proteína y agua se leen a 4,5:1 sobre el fondo y las tarjetas en todos los temas', () => {
  for (const a of casos) {
    const p = paleta(a);
    for (const [quien, color] of [['acento', p.oro], ['proteína', p.proteina], ['agua', p.agua]])
      for (const fondo of [p.fondo, p.tarjeta]) assert.ok(contraste(color, fondo) >= 4.5, `${a.tema} ${a.personal ?? ''} ${a.modo}: ${quien} ${color} sobre ${fondo} = ${contraste(color, fondo).toFixed(2)}`);
  }
});

test('los tres discos de la mancuerna son siempre de colores distintos', () => {
  for (const a of casos) {
    const p = paleta(a);
    assert.equal(new Set([p.oro, p.proteina, p.agua].map((x) => x.toLowerCase())).size, 3, `${a.tema} ${a.personal ?? ''} ${a.modo}`);
  }
});

test('el disco frío se distingue del fondo', () => {
  for (const modo of ['oscuro', 'claro']) {
    const p = paleta({ tema: 'verde', personal: null, modo, texto: 1 });
    assert.ok(contraste(p.acero, p.fondo) >= 1.35, `${modo}: ${contraste(p.acero, p.fondo).toFixed(2)}`);
  }
});

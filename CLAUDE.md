# FORJA · guía para trabajar en este proyecto

FORJA es una app de **gimnasio, comida y retos con amigos**: Expo + React Native publicada como web instalable, con Supabase detrás. Está en producción y la usan personas reales. No es una plataforma de agentes: aquí no hay ninguno.

**Antes de nada, lee [`docs/ESTADO.md`](docs/ESTADO.md)**: dice en qué punto está todo, qué falta y qué espera al titular. Las decisiones y sus motivos están en [`docs/DECISIONES.md`](docs/DECISIONES.md). Al terminar una sesión, deja los dos al día.

## Reglas que no se saltan

- **Se trabaja en `desarrollo`.** Un push a `main` publica al momento en https://forjagym.app. Desde el 2026-12-29 el titular quiere las mejoras publicadas ahí, sin pasar por el entorno de pruebas: se une a `main` solo con todas las pruebas en verde, y se le cuenta. Lo que cambie la base de datos, borre algo o cueste dinero se le pregunta antes. Cada publicación sube el número de versión (`src/version.ts` y `app.json`): sin eso, los móviles no se actualizan solos.
- **El repositorio es público.** Nada de claves, correos, nombres reales ni fallos de seguridad sin arreglar, tampoco en commits o documentos.
- **Nunca se prueba contra `forja-prod`.** Para enseñar algo sin publicarlo está https://pruebas.forjagym.app, con otra base de datos (`forja-dev`).
- **Migraciones**: las que están en `supabase/migrations/` ya están aplicadas (una prueba compara su huella). Un cambio en la base es siempre un archivo nuevo, y aplicarlo en producción lo decide el titular.
- **Nada simulado como si fuera real**: ni botones sin función, ni cifras inventadas. Sin datos suficientes se dice qué falta.
- **Las reglas de entreno, puntos y Arena** (`reglas.ts`, `xp.ts`, `competicion.ts`…) llevan huella en `consentimientos.test.mjs`. Si hay que corregir una, explica el motivo en `docs/DECISIONES.md`, actualiza la huella en el mismo commit y apúntalo en «Espera al titular» de `docs/ESTADO.md`: tiene que darlas por buenas antes de publicar.
- La IA (`IA_ACTIVA`) y la demostración (`DEMO`) están apagadas en `src/config.ts`. Encender la IA tiene coste: lo decide el titular.
- `AGENTS.md` es la plantilla de Expo. Aquí **no** hay Expo Router, ni `src/app/`, ni EAS: la navegación son las cinco pestañas de `App.tsx`.

## Comandos

```bash
npm ci && (cd supabase/pruebas && npm ci)   # la primera vez
npm run comprobar      # nombres, secretos, Academy, tipos y eslint
npm run pruebas        # unitarias
npm run pruebas:sql    # migraciones y permisos en un Postgres en memoria
npm run pruebas:web    # navegador real contra una nube simulada (añade «-- robustez fase3» para pasar solo esas)
npm run pruebas:actualizacion  # de la web publicada a la nueva, y vuelta atrás
npm run pruebas:publicar       # la sube a pruebas.forjagym.app (docs/ENTORNO-DE-PRUEBAS.md); no toca producción
npm run build:web      # compila en dist/
npm run lanzamiento    # lo que debe cumplirse antes de publicar
```

Antes de dar algo por hecho, pasa las cuatro primeras. `pruebas:web` deja registros y capturas en `dist-pruebas/`.

## Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `App.tsx` | Arranque, sesión, guardado, pestañas y entreno en curso |
| `src/datos.ts` | Documento `Datos`: leer, revisar (`limpiar`, `sanear`) y guardar en el dispositivo |
| `src/fusion.ts`, `subida.ts`, `nube.ts` | Unir dispositivos, subir sin pisar, sesión y reintentos |
| `src/reglas.ts`, `adaptacion.ts`, `niveles.ts` | Plan, pesos sugeridos, calorías, dificultad |
| `src/xp.ts`, `atributos.ts`, `misiones.ts`, `competicion.ts` | Nivel FORJA, misiones y puntos |
| `src/servidorArena.ts`, `ArenaNube.tsx` | Arena con el servidor (los puntos los calcula la base de datos) |
| `src/voz.ts`, `vozPiezas.ts` | Coach por voz: la del móvil o la grabada (`public/voz/`, generada con `scripts/voz/`) |
| `src/Mancuerna.tsx`, `dia.ts` | La mancuerna del día (Coach): dibujo y cálculo de las tres metas |
| `src/ui.tsx`, `Iconos.tsx`, `Avisos.tsx`, `atras.ts`, `tema.ts` | Piezas comunes: botones, `Pantalla`, `Dialogo`, `avisar(…)`, botón «atrás», colores y letra de cifras (`rotulo`) |
| `src/Coach.tsx`, `Hoy.tsx`, `Entreno.tsx`, `Rutinas.tsx`, `Comida.tsx`, `Cocina.tsx`, `Progreso.tsx` | Pantallas |
| `scripts/pwa.mjs` | Tras compilar: service worker, `version.json` y política de seguridad de la página |
| `scripts/pruebas/` | Unitarias (`*.test.mjs`) y navegador (`e2e-*.mjs`, con `navegador.mjs` para las nuevas) |

## Trampas conocidas

- react-native-web **ignora `accessibilityState` y `accessibilityValue`**: usa `elegido(…)` de `ui.tsx` o los `aria-*`.
- Los campos de texto llevan 16 px como mínimo: con menos, iPhone hace zoom al tocarlos.
- Toda pantalla o diálogo a pantalla completa pasa por `Pantalla` o `Dialogo`, que ya resuelven zona segura, «atrás», teclado y foco.
- Cambia los datos con `setDatos` (deja marcas para sincronizar); `setDatosCrudo` solo para lo que llega de otro dispositivo.
- Varios archivos usan finales de línea de Windows (CRLF). Consérvalos: si no, el diff marca el archivo entero.
- Los días se suman con `sumarDias`, no con milisegundos: con el cambio de hora un día dura 23 o 25 horas.

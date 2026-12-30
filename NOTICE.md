# FORJA · Avisos de titularidad y de terceros

© 2026 [NOMBRE COMPLETO O RAZÓN SOCIAL DEL TITULAR] (cuenta GitHub `webvzla`).
Licencia vigente: la del archivo `LICENSE`, que es el texto MIT de la plantilla de Expo publicado
con las versiones actuales. Hay una propuesta de licencia propietaria **pendiente de aprobación**:
ver `docs/propiedad/LICENSE-propuesta-v2.txt` y `docs/propiedad/aprobacion/`.
«FORJA» se usa como marca del titular; está pendiente de registro (ver `docs/propiedad/MARCA.md`).

## Componentes de terceros

| Componente | Dónde | Licencia | Obligaciones |
|---|---|---|---|
| Ilustraciones Everkinetic (Greg Priday / everkinetic.com y proyecto de datos abiertos Everkinetic) | `public/academia/*.webp` | Dibujos originales CC BY-SA 3.0; la versión vectorial usada es CC BY-SA 4.0; estas versiones convertidas se distribuyen con CC BY-SA 4.0 | Citar autoría y licencia (en la app y en `public/academia/CREDITOS.md`). Si se modifican los dibujos, compartir esas versiones con la misma licencia. |
| Letra Big Shoulders Display, © 2019 The Big Shoulders Project Authors | `public/fuentes/cifras.woff2` (cifras y titulares) | SIL Open Font License 1.1 | Distribuirla con su licencia (`public/fuentes/OFL.txt`). No se vende por separado |
| Voz grabada del coach, generada con Kokoro-82M (hexgrad), locutor `em_alex` | `public/voz/*.mp3` | Modelo Apache-2.0; las grabaciones son de FORJA | Es una voz sintética, no de una persona. El modelo no se distribuye. Cómo se genera: `scripts/voz/generar.py` |
| Plantilla inicial de Expo (650 Industries) | estructura inicial del proyecto | MIT | Conservar el aviso: `licencias/expo-plantilla-MIT.txt` |
| Expo, React, React Native, React Native Web, react-native-svg, AsyncStorage, supabase-js y otras | `node_modules` (incluidas en la web compilada) | MIT / BSD / ISC / 0BSD / CC0 | Conservar los avisos de licencia. Textos íntegros: `docs/propiedad/LICENCIAS-TERCEROS.txt` |
| Tesseract.js (lector de tickets) | se descarga de un CDN al escanear | Apache-2.0 | Sin obligación adicional por cargarlo desde su CDN |
| PGlite (solo pruebas, no se publica) | `supabase/pruebas` | Apache-2.0 / PostgreSQL | — |

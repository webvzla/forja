# Entorno de pruebas · https://pruebas.forjagym.app

Para probar una versión en un móvil de verdad antes de publicarla. **No comparte nada con producción**: ni alojamiento, ni base de datos, ni cuentas, ni datos guardados en el navegador (es otra dirección). Cuesta 0 €.

| | Producción | Pruebas |
|---|---|---|
| Dirección | forjagym.app | pruebas.forjagym.app |
| Rama | `main` | cualquiera (se publica a mano) |
| Alojamiento | GitHub Pages | Worker `forja-pruebas` de Cloudflare (plan gratuito) + KV `forja-pruebas-web` |
| Base de datos | `forja-prod` | `forja-dev` |
| Se reconoce por | etiqueta BETA | etiqueta e icono **PRUEBAS** en naranja; no sale en buscadores |

## Cómo se usa

```bash
npm run pruebas:publicar                    # compila lo que hay y lo publica en pruebas (menos de un minuto)
npm run pruebas:publicar -- --sin-subir     # solo compila, en dist-pruebas/entorno
npm run pruebas:publicar -- --volver <id>   # vuelve a una de las 4 últimas (los nombres están en la rama web-pruebas)
npm run pruebas:actualizacion               # ¿qué le pasará a quien ya usa la web publicada al actualizar? ¿y si hay que volver atrás?
```

Una cuenta en dos dispositivos contra el entorno de verdad (entrar, sincronizar, sin conexión, borrar y que otra cuenta no vea nada):

```bash
FORJA_PRUEBA_WEB=https://pruebas.forjagym.app FORJA_PRUEBA_API=https://<forja-dev>.supabase.co \
FORJA_PRUEBA_CUENTAS=<carpeta>/cuentas-de-prueba.json node scripts/pruebas/e2e-entorno.mjs <carpeta temporal>
```

## Cómo funciona

1. `scripts/entorno-pruebas/publicar.mjs` compila con `EXPO_PUBLIC_ENTORNO=pruebas` y sube el resultado a la rama `web-pruebas` (solo compilaciones; no se fusiona con nada). El archivo `ACTUAL` dice cuál se enseña.
2. `scripts/entorno-pruebas/worker.js` es el código del Worker. Lee `ACTUAL`, trae los archivos y los guarda en KV. Publicar una versión **no** exige tocar el Worker; si cambia `worker.js`, hay que volver a subirlo a Cloudflare.
3. `scripts/entorno-pruebas/base.json` lleva la dirección y la clave **publicable** de `forja-dev`. Vacío = la app funciona solo en el dispositivo, sin cuentas.

## Protecciones

- `publicar.mjs` se niega si `base.json` o la compilación apuntan a la base de producción, o si hay una clave secreta.
- `npm run lanzamiento` se niega a publicar en producción una compilación de pruebas.
- `preparar-base.mjs` escribe el SQL que deja lista la base de pruebas (migraciones y dos cuentas ya confirmadas). El propio SQL se para, sin cambiar nada, si detecta que está en producción. Sus archivos llevan claves: van fuera del repositorio.

## Qué no hacer

- No usar aquí datos de salud reales: es una base de desarrollo.
- No poner claves ni correos en esta carpeta: el repositorio es público.

# Estado del proyecto

Última actualización: **2026-12-27**. Quien trabaje aquí deja este archivo al día antes de terminar.

## En una frase

La versión publicada es la `1.0.0-beta.1` (rama `main`). La `1.0.0-beta.2` está terminada y probada en `desarrollo`, **sin publicar**: falta que el titular la pruebe y dé el visto bueno.

## Qué trae la 1.0.0-beta.2

- **Sin cobertura**: abre al momento con lo del dispositivo, no pide entrar otra vez y sube los cambios sola al volver la red.
- **Datos a salvo**: aviso si el navegador se queda sin sitio o si algo guardado está dañado (con descarga del original); dos pestañas abiertas ya no se pisan; los datos de otra cuenta se conservan hasta decidir; restaurar una copia avisa de lo que borra y se puede deshacer.
- **Cerrar sesión** funciona sin red y avisa si queda algo por guardar.
- **Interfaz**: tarjeta «Hoy», iconos propios, menú lateral en pantallas anchas, «atrás» cierra lo que esté abierto, «Deshacer» al borrar, botones de 44 px, mejor contraste, apoyo a lectores de pantalla y pantalla de rescate si algo falla.
- **Cálculos corregidos**: ver «Reglas de cálculo que cambian» en [`DECISIONES.md`](DECISIONES.md).
- **Seguridad de la página**: política de contenido, huella en el lector de tickets y permisos mínimos al publicar.
- **Cuenta y copias**: borrar la cuenta borra también las capturas de las opiniones; el enlace de «cambiar contraseña» lleva siempre a cambiarla; en un dispositivo compartido, cada copia va a nombre de su cuenta; las copias se revisan antes de restaurarlas.
- **Pruebas**: las de navegador se lanzan con un comando y se pasan solas en GitHub.

## La web publicada

Comprobada el 2026-12-26, solo leyendo: https://forjagym.app sirve la `1.0.0-beta.1` compilada el 2026-12-03, abre sin errores y se puede entrar sin cuenta. No se han creado cuentas de prueba en producción.

## Cómo publicarla

1. El titular la prueba (abajo) y da por buenas las reglas de cálculo que cambian.
2. En `desarrollo`: `npm run comprobar && npm run pruebas && npm run pruebas:sql && npm run pruebas:web`.
3. Ajustar la fecha de la 1.0.0-beta.2 en `src/version.ts` y pasar `npm run lanzamiento`.
4. Unir `desarrollo` a `main`. Se publica sola en unos minutos.
5. Abrir https://forjagym.app: debe salir «Hay una versión nueva». Comprobar entrar, un entreno, una comida y cerrar sesión.

Para volver atrás: `git revert` del cambio en `main` y push. La beta.2 no cambia el formato de los datos.

## Pruebas y medidas de la 1.0.0-beta.2

Pasadas el 2026-12-27 sobre este código, todas sin fallos (las baterías de navegador, una a una):

| Qué | Comando | Resultado |
|---|---|---|
| Nombres, secretos, Academy, tipos y eslint | `npm run comprobar` | 0 errores (3 avisos de dependencias de efectos, intencionados) |
| Unitarias | `npm run pruebas` | PENDIENTE |
| Base de datos | `npm run pruebas:sql` | 5 archivos |
| Navegador (Chromium, nube simulada) | `npm run pruebas:web` | 13 baterías, 426 comprobaciones |

También se ha comprobado que un navegador con la beta.1 instalada pasa a la beta.2 en una recarga, con los datos idénticos y funcionando sin conexión.

Primera visita con 4G lenta y un móvil modesto simulados (mediana de 5, medido dos veces):

| | beta.1 | beta.2 |
|---|---|---|
| Aparece algo en pantalla | 2,5 s | 0,4 s |
| Se puede usar | 2,65 s | 2,78 s |
| Código comprimido | 376 KB | 393 KB |
| Sesión iniciada y red que no contesta: abre | unos 25 s, y pedía entrar | menos de 6 s, con tus datos |
| Lo pendiente sube al volver la red | más de 1 min | 4-6 s |

## Espera al titular

- [ ] Probar la beta.2 en un iPhone con Safari y con la app instalada en la pantalla de inicio. Aquí solo se ha probado en Chromium.
- [ ] Dar por buenas las reglas de cálculo que cambian, incluidas las dos del 2026-12-27 (`docs/DECISIONES.md`, «Precisión de los cálculos»): semanas cerradas con entrenos de menos y ejercicios estancados.
- [ ] Leer los cambios en Privacidad (versión 3 de los textos): qué pasa con las capturas al borrar la cuenta y con las copias de un dispositivo compartido.
- [ ] Desplegar la función `avisar-opinion` actualizada: primero en `forja-dev` (enviar una opinión y ver que llega el aviso) y después en producción.
- [ ] Decidir si «Cerrar sesión» debe cerrarla en todos los dispositivos (como ahora) o solo en ese.
- [ ] Captcha: la web ya lo admite (variable `EXPO_PUBLIC_CAPTCHA_SITEKEY`), falta crear la clave. Los pasos y su orden están en el `README.md`.
- [ ] Completar el nombre del titular en `NOTICE.md` y hacer revisar los textos legales.
- [ ] Las notas privadas que se le entregaron el 2026-12-26 y el 2026-12-27 (no están aquí porque este repositorio es público).
- [ ] Copias de seguridad de la base de datos: están preparadas en un repositorio privado aparte, con el calendario desactivado.
- [ ] Traer al repositorio la documentación que solo está en su ordenador, quitando antes los datos personales.

## Sin comprobar con el servicio real

Se han probado contra una nube simulada, no contra la de producción:

- [ ] Recuperar la contraseña por correo.
- [ ] Sincronizar dos dispositivos.
- [ ] Arena con dos cuentas (amistad, ranking y reto).
- [ ] Enviar una opinión con y sin captura.

## Ideas para después

- `adaptacion.test.mjs` depende del día: 8 de sus pruebas fallan de lunes a miércoles y pasan de jueves a domingo (ya ocurría antes de los cambios del 27-dic-2026). El 28, lunes, `npm run pruebas` da 277 de 285 por eso. `semanasSeguidas`, en `reglas.ts`, cuenta tramos de 7 días hacia atrás desde hoy, no semanas de calendario. Hay que decidir si se corrige la regla o la prueba.
- Fijar las acciones de GitHub por hash de commit, comprobando cada uno en la API de GitHub.
- `react-native-svg` y `expo` arrastran avisos de `npm audit` sin arreglo en su versión actual. No van en la web compilada: revisarlo al actualizar Expo.
- La estimación de la foto del plato se pierde al cambiar de pestaña (solo con la IA encendida).
- El código llega en un solo archivo de unos 390 KB comprimidos. Separar Academy y Arena adelantaría la primera carga con mala red.
- Los entrenos guardados con fecha o duración erróneas antes de la beta.2 no se corrigen solos.

## Diario

- **2026-12-25** · Se retoma el proyecto desde el repositorio (las conversaciones anteriores no estaban disponibles). Auditoría de seguridad, datos y experiencia de uso; arreglos y rediseño en `desarrollo`; pruebas nuevas; se crean `CLAUDE.md`, este archivo y `DECISIONES.md`. `main` no se ha tocado.
- **2026-12-26** · Revisión final de entreno, rutinas y progreso; el borrador de una rutina se olvida al cerrar sesión; validación completa.
- **2026-12-27** · Precisión de los cálculos: prueba nueva con las fórmulas y fuentes publicadas (`precision.test.mjs`) y dos correcciones, en la racha con varios dispositivos y en los ejercicios estancados.
- **2026-12-27** · Revisión de seguridad: cuenta, copias, política de contenido, dependencias y `avisar-opinion`. Batería de navegador nueva: `cuenta`. `main` no se ha tocado.

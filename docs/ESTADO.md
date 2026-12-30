# Estado del proyecto

Última actualización: **2026-12-30**. Quien trabaje aquí deja este archivo al día antes de terminar.

## En una frase

FORJA está publicada en https://forjagym.app como beta (de la `1.0.0-beta.2` a la `beta.4` el 2026-12-29 y la `beta.5` y la `beta.6` el 2026-12-30), con el visto bueno del titular. Quiere que siga ahí, con su mensaje de bienvenida, y que las mejoras se publiquen en esa dirección sin pasar antes por pruebas.forjagym.app.

## Qué trae la 1.0.0-beta.2

- **Sin cobertura**: abre al momento con lo del dispositivo, no pide entrar otra vez y sube los cambios sola al volver la red.
- **Datos a salvo**: aviso si el navegador se queda sin sitio o si algo guardado está dañado (con descarga del original); dos pestañas abiertas ya no se pisan; los datos de otra cuenta se conservan hasta decidir; restaurar una copia avisa de lo que borra y se puede deshacer.
- **Cerrar sesión** funciona sin red y avisa si queda algo por guardar.
- **Interfaz**: tarjeta «Hoy», iconos propios, menú lateral en pantallas anchas, «atrás» cierra lo que esté abierto, «Deshacer» al borrar, botones de 44 px, mejor contraste, apoyo a lectores de pantalla y pantalla de rescate si algo falla.
- **Cálculos corregidos**: ver «Reglas de cálculo que cambian» en [`DECISIONES.md`](DECISIONES.md).
- **Seguridad de la página**: política de contenido, huella en el lector de tickets y permisos mínimos al publicar.
- **Cuenta y copias**: borrar la cuenta borra también las capturas de las opiniones; el enlace de «cambiar contraseña» lleva siempre a cambiarla; en un dispositivo compartido, cada copia va a nombre de su cuenta; las copias se revisan antes de restaurarlas.
- **Pruebas**: las de navegador se lanzan con un comando y se pasan solas en GitHub.

## Qué trae la 1.0.0-beta.4

Rediseño: mancuerna del día en Coach, fondo negro, letra de rótulo en cifras y titulares, colores por meta y tarjetas más limpias en todas las pantallas. No cambia ninguna regla de cálculo ni el formato de los datos. Los motivos, en [`DECISIONES.md`](DECISIONES.md). Falta verlo en un iPhone de verdad (Safari), sobre todo la letra y la animación de los discos.

## Qué trae la 1.0.0-beta.5

El coach por voz se oye también con el móvil en silencio, con una voz grabada propia que elige la persona. Confirmado por el titular en su iPhone: la voz del sistema funciona al quitar el silencio. La grabada también la ha confirmado él, con el iPhone en silencio (2026-12-30, con la beta.5 publicada).

Probada en Chromium y en WebKitGTK (el motor de Safari en Linux): suena al tocar y también sola al acabar el descanso. En el simulador de iPhone está pendiente (`[solo iphone] [ios 26] [partes grabada]`): el 2026-12-30 GitHub no tenía Macs libres y canceló dos pasadas.

## Qué trae la 1.0.0-beta.6

Pedido por el titular: al entrar en Arena, quien aún tiene el apodo automático («Atleta-1A2B») ve la pantalla «Elige tu apodo». Se puede dejar para luego y cambiarlo después desde el Top o desde Amigos. Además, el ranking ya no espera más de 4 s a que se envíe lo pendiente con mala cobertura. Pruebas: `npm run pruebas:web -- apodo` y `scripts/pruebas/arena-cola.test.mjs`. Publicada el 2026-12-30 (commit `be055a8`) y comprobada en vivo sin cuenta; con una cuenta real solo la puede confirmar el titular o alguien que aún tenga el apodo automático.

## La web publicada

Desde la beta.3 **se actualiza sola** al volver a la app, salvo en mitad de un entreno o con algo abierto o a medio escribir (`actualizarSola` en `src/version.ts`). Para volver atrás: la `1.0.0-beta.5` es el commit `90f44b3`, la `1.0.0-beta.4` es el commit `ee78833`, la `1.0.0-beta.3` es el commit `443f057`, la `1.0.0-beta.2` es el commit `cdae6ab` y la `1.0.0-beta.1`, `cefe376`. No se han creado cuentas de prueba en producción.

## Cómo publicar una mejora

1. En `desarrollo`: `npm run comprobar && npm run pruebas && npm run pruebas:sql && npm run pruebas:web && npm run pruebas:actualizacion`, y el flujo «Pruebas» de GitHub en verde.
2. **Subir el número de versión en `src/version.ts` y `app.json`**: si no cambia, los móviles no se enteran de que hay una nueva. Poner la entrada en «Qué hay de nuevo» (`src/version.ts`) y pasar `npm run lanzamiento`. Le faltan siempre tres cosas que ya faltaban en la beta.1: el nombre y el correo del titular, que solo están en las variables de GitHub, y la revisión legal de los textos.
3. Unir `desarrollo` a `main` (avance directo). Se publica sola en un par de minutos.
4. Abrir https://forjagym.app y comprobar la versión, un entreno y una comida.

Para volver atrás: `git revert` del cambio en `main` y push. La beta.2 no cambia el formato de los datos.

## Pruebas y medidas de la 1.0.0-beta.2

Pasadas el 2026-12-29 sobre este código, todas sin fallos:

| Qué | Comando | Resultado |
|---|---|---|
| Nombres, secretos, Academy, tipos y eslint | `npm run comprobar` | 0 errores (3 avisos de dependencias de efectos, intencionados) |
| Unitarias | `npm run pruebas` | 306 (318 en la beta.4) |
| Base de datos | `npm run pruebas:sql` | 5 archivos |
| Navegador (Chromium, nube simulada) | `npm run pruebas:web` | 15 baterías, 499 comprobaciones (en la beta.6) |
| De la web publicada a la nueva, de esa a la siguiente (sola) y vuelta atrás | `npm run pruebas:actualizacion` | 15 comprobaciones |

También se ha comprobado que un navegador con la beta.1 instalada pasa a la beta.2 en una recarga, con los datos idénticos y funcionando sin conexión.

### En navegadores y móviles de verdad

El flujo «Dispositivos» de GitHub usa Safari en simuladores de iPhone, Safari de Mac y Chrome en emuladores de Android. Toca la pantalla, escribe con el teclado del sistema e instala la app. Se lanza al subir la rama `pruebas-dispositivos` (en el mensaje del commit, `[solo iphone]`, `[solo android]`, `[solo safari]` y `[partes uso,cuenta]` limitan la pasada). Una pasada con fallos no marca el flujo como fallido, para no llenar de correos al titular: hay que leer el resultado de cada trabajo. A veces GitHub no tiene Macs libres y cancela los trabajos a los 15 minutos: se relanzan a mano, sin insistir.

| Dispositivo | Última pasada (2026-12-28) | Falta |
|---|---|---|
| Android 16, Chrome 134 | 205 bien, 2 mal | Los dos eran la copia sin conexión, que no se renovaba. Corregido y repetido: pasa |
| Android 13, Chrome 109 | 202 bien, 3 mal | Lo mismo (corregido, pasa), y que Chrome 109 no ofrece instalar desde la tarjeta (sí desde su menú) |
| iPhone SE, iOS 18 | 379 bien, 2 mal | Los dos miden la beta.1: dejaba 20 px vacíos abajo. La beta.2 instalada ocupa toda la pantalla (667 de 667) |
| iPhone 17, iOS 26 | 376 bien, 4 mal | Dos, lo mismo (874 de 874 con la beta.2; la beta.1 dejaba 62 px). Uno, una cifra que no llegó al escribir la edad, y otro, un «Script error» sin origen al actualizar: ninguno se repite en las demás pasadas |
| iPhone 18 Pro, iOS 27 | Se para siempre en el mismo punto | **Abierto.** Pasada pendiente de relanzar: `[solo iphone] [ios 27] [sin voz] [partes uso,conexion,beta1,cuenta,instalada,voz]`. Al tocar «Coach por voz» la página se queda parada. Se está mirando si es del simulador o de iOS 27 (parte `voz`, sin nada de FORJA). Hasta saberlo, no dar iOS 27 por bueno |
| Safari de Mac | 158 bien, 3 mal | El Mac virtual de GitHub no lee ni un dibujo de 20×20 px sin nada de FORJA: ahí no se pueden probar tickets ni capturas. Falta un Mac de verdad |

Primera visita con 4G lenta y un móvil modesto simulados (mediana de 5, medido dos veces):

| | beta.1 | beta.2 |
|---|---|---|
| Aparece algo en pantalla | 2,5 s | 0,4 s |
| Se puede usar | 2,65 s | 2,78 s |
| Código comprimido | 376 KB | 393 KB |
| Sesión iniciada y red que no contesta: abre | unos 25 s, y pedía entrar | menos de 6 s, con tus datos |
| Lo pendiente sube al volver la red | más de 1 min | 4-6 s |

## Espera al titular

- [ ] Opcional: preparar `forja-dev` con el SQL que se le ha entregado, si algún día quiere cuentas en pruebas.forjagym.app.
- [ ] Probar la beta.2 en su iPhone, en https://forjagym.app: con Safari y con la app instalada en la pantalla de inicio. Falta que diga si se actualiza sola y su versión de iOS.
- [ ] Dar por buenas las reglas de cálculo que cambian, incluidas las dos del 2026-12-27 (`docs/DECISIONES.md`, «Precisión de los cálculos»): semanas cerradas con entrenos de menos y ejercicios estancados.
- [ ] Leer los cambios en Privacidad (versión 3 de los textos): qué pasa con las capturas al borrar la cuenta y con las copias de un dispositivo compartido.
- [ ] Desplegar la función `avisar-opinion` actualizada: primero en `forja-dev` (enviar una opinión y ver que llega el aviso) y después en producción.
- [ ] Decidir si «Cerrar sesión» debe cerrarla en todos los dispositivos (como ahora) o solo en ese.
- [ ] Captcha: la web ya lo admite (variable `EXPO_PUBLIC_CAPTCHA_SITEKEY`), falta crear la clave. Los pasos y su orden están en el `README.md`.
- [ ] Completar el nombre del titular en `NOTICE.md` y hacer revisar los textos legales.
- [x] Refuerzos de seguridad de la base de datos (migración 11): aplicados en `forja-prod` el 2026-12-30 y verificados.
- [ ] Lo que queda de las notas privadas que se le entregaron (no están aquí porque este repositorio es público).
- [ ] Copias de seguridad de la base de datos: están preparadas en un repositorio privado aparte, con el calendario desactivado.
- [ ] Traer al repositorio la documentación que solo está en su ordenador, quitando antes los datos personales.

## Sin comprobar con el servicio real

Se han probado contra una nube simulada, no contra la de producción:

- [ ] Recuperar la contraseña por correo.
- [ ] Sincronizar dos dispositivos.
- [ ] Arena con dos cuentas (amistad, ranking y reto).
- [ ] Enviar una opinión con y sin captura.

## Ideas para después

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
- **2026-12-28** · Se une el trabajo de cálculos, seguridad y dispositivos. Arreglos al revisarlo: la captura de una opinión que se cierra a medio enviar, la copia sin conexión que Chrome tardaba en renovar, y los pasos para instalar en iOS 26 y 27. Las pruebas de adaptación ya no dependen del día de la semana. Prueba nueva: `entorno`, una cuenta en dos dispositivos. pruebas.forjagym.app sirve esta versión, aún sin base de datos.
- **2026-12-28** · Con una red que no contesta, la app instalada se quedaba en blanco; ahora abre la copia guardada a los 3 segundos (`scripts/pwa.mjs`, comprobado en `pruebas:actualizacion`).
- **2026-12-29** · La voz del coach, que ahora habla después de guardar la serie, pasa en iOS 26, Android 13 y Android 16 (145, 143 y 143 bien, ningún fallo). Falta repetirla en iOS 18.
- **2026-12-29** · El titular prueba la app en su iPhone y pide publicarla en forjagym.app. Dos cambios suyos: el botón del altavoz dice «Voz», explica para qué sirve y avisa si el móvil no puede hablar; y «Cómo se hace» ya no lleva créditos ni enlaces (siguen en Ajustes → Acerca de FORJA).
- **2026-12-29** · Publicada la beta.2 y comprobada en vivo. A petición del titular, FORJA se actualiza sola al volver a la app (beta.3).
- **2026-12-30** · Migración 11 (`20261227000011_refuerzos.sql`) aplicada en `forja-prod` con el permiso del titular, con el nombre `refuerzos`. Antes se comprobó que las nueve funciones que reemplaza eran las de las migraciones 1-10, y al acabar, que quedaron idénticas a las probadas; `verificacion-produccion.sql` da todo OK y no cambia el número de cuentas, datos ni opiniones. No se ha usado la app con una cuenta real después. En producción hay además cuatro migraciones del 3-dic-2026 que no están aquí: `endurecer_temp_v2`, `supresiones_automaticas`, `borrar_mis_capturas` (las mismas dos políticas de capturas que la 11) y `supresiones_en_copias`. La vuelta atrás de la 11 no debe quitar esas dos políticas.

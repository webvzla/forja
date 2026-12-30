# Decisiones

Lo que se ha decidido y por qué, de lo más reciente a lo más antiguo. Añade una entrada cuando elijas entre varias opciones o cambies una regla.

## 2026-12-30 · El apodo de Arena se pide al entrar (beta.6)

- **Cuándo se pide**: al entrar en Arena con cuenta y no al registrarse. Así llega también a las cuentas que ya existen, y el registro no se alarga para quien no use Arena.
- **A quién**: solo si el servidor sigue teniendo el apodo que él mismo pone («Atleta-» y cuatro caracteres del identificador). Quien ya lo eligió, aunque fuera en otro móvil, no ve la pregunta.
- **«Ahora no»** se respeta en ese dispositivo (`forja:arena-apodo:<cuenta>`); queda un botón «Elegir apodo» encima del ranking.
- **Se guarda directamente**, sin la cola de Arena, para poder decir en el momento si no vale. El servidor rechaza parecidos («F0RJA») que la app no detecta. Antes ese rechazo no se enseñaba.
- **Sin cobertura** no se pregunta (no se podría guardar) y no se espera más de 4 s: se pregunta la próxima vez.
- Va en `src/apodos.ts` y no en `servidorArena.ts`, que forma parte de las reglas protegidas por huella.

## 2026-12-30 · El coach se oye con el iPhone en silencio (beta.5)

El titular activó la voz y no oía nada: tenía el iPhone en silencio, y al quitarlo funcionó. Safari calla en silencio el pitido (Web Audio) y la voz del sistema, y una página no puede saber si el móvil está en silencio. Un `<audio>` normal sí suena.

- **FORJA pregunta «¿Me has oído?»** al activar la voz, y al marcar la primera serie si aún no se ha contestado. Es la única manera de saberlo. La respuesta se guarda en el dispositivo (`mi-gym:voz-modo`), no en la cuenta.
- **Si no se oye, usa una voz grabada propia** (`src/voz.ts`): une piezas en una sola grabación y la toca con un `<audio>`, con el pitido incluido. Pesa 1,5 MB, se baja solo si se elige y queda guardada para usarla sin conexión.
- **No es la de todos** porque el iPhone para la música al sonar un `<audio>`, y no la reanuda. La voz del móvil no la corta. Por eso elige la persona, y se le avisa.
- **La voz es de Kokoro-82M** (Apache 2.0, locutor `em_alex`), sin servicios de pago. Se probaron dos voces de Piper: una se entendía mal en palabras sueltas y la otra parte de un modelo con licencia menos clara. Un reconocedor de voz comprueba cada pieza al generarla (`scripts/voz/generar.py`).
- **Al añadir un ejercicio al catálogo** hay que grabar su nombre: `voz.test.mjs` falla si falta. De los que escribe la persona se dice «Siguiente ejercicio».

## 2026-12-29 · Aspecto de la beta.4: la mancuerna del día

El titular pidió que FORJA recordara a la app Fitness de Apple, con apariencia propia. Se toma la idea (el día de un vistazo, cifras grandes, fondo negro) y no sus formas: nada de anillos.

- **El progreso del día es una mancuerna** (`Mancuerna.tsx`), la del icono de FORJA. Cada pareja de discos es una meta: entreno (series de hoy), proteína y agua. Se llena solo con lo apuntado (`dia.ts`, con sus pruebas). En día de descanso el disco grande no pide nada; en día ligero o de descarga, hecho es hecho.
- **Lo que mide es metal, lo que se toca es redondo.** Barras, gráficas y discos llevan esquinas vivas; botones y chips, redondas.
- **Un color por meta en toda la app**: acento del tema para entrenar, brasa para la proteína y azul para el agua. Si el tema ya es de ese tono, se usa otro. `tema.test.mjs` comprueba que se leen y no se repiten en ningún tema.
- **Letra Big Shoulders para cifras y titulares** (`rotulo(…)` en `tema.ts`, nunca por debajo de 20 px). Pesa 15 KB, va dentro de la app y funciona sin conexión. No tiene cifras de ancho fijo: la cuenta del descanso pone cada una en su hueco.
- **Sin rótulos en mayúsculas ni emojis en los títulos.** Los emojis siguen en misiones, logros y botones.
- **El marco de foco solo sale con el teclado** (`.teclado` en `index.html`): el iPhone pintaba uno azul en el primer botón de cada aviso.

## 2026-12-27 · Precisión de los cálculos

Se ha vuelto a calcular todo a partir de las fórmulas publicadas, sin usar el código de la app (`scripts/pruebas/precision.test.mjs`). Las reglas de la beta.2 salen bien salvo dos, que se corrigen:

- **Una semana cerrada con entrenos de menos se completa** (`calcularXp` en `xp.ts`). La beta.2 abre antes de que llegue la nube, así que un dispositivo sin poner al día podía cerrar la semana pasada con lo poco que tenía, y al sincronizar la racha pasaba de 6 a 0. Si aparecen más días entrenados que al cerrarla, se vuelve a contar con el objetivo de días de entonces y se queda la cifra más alta. Solo en las 4 últimas semanas, y sin tener en cuenta la madrugada del lunes: al cambiar de país, un domingo por la noche puede pasar a ser lunes.
- **Subir repeticiones con el mismo peso no es estar estancado** (`estancado` en `reglas.ts`). La app pide llegar al tope de repeticiones antes de subir peso, pero a la tercera sesión (8, 9 y 10 repeticiones con 60 kg) daba el ejercicio por estancado y la revisión semanal lo cambiaba por otro. Ya pasaba en la beta.1.

Sin cambiar, porque no son errores sino decisiones: el escalón fijo de 2,5 kg (5 kg en pierna), las calorías que se añaden cada día de entreno y los valores del yogur y las legumbres del catálogo.

## 2026-12-27 · Cuenta, copias y dependencias (rama `desarrollo`)

- **Borrar la cuenta borra antes las capturas** de las opiniones, con la API de Storage (Supabase no admite borrarlas por SQL) y mientras la sesión sigue abierta. Sin red no se borra nada. Si alguna no se puede borrar, se dice cuántas y decide la persona.
- **Una captura, una subida**: al reintentar una opinión se usa la que ya está subida, y se borra si se quita antes de enviar.
- **El enlace de «cambiar contraseña» se anota al crear el cliente** (`vieneDelCorreo` en `nube.ts`), y la app lo consulta al abrirse: no depende de lo que tarde en montarse.
- **En un dispositivo compartido, cada copia es de quien es**: la «copia previa a la beta» queda a nombre de la cuenta con la que comparte entrenos o rutinas y se borra con ella. Los datos de otra cuenta que no se importan se descargan o se borran en Ajustes.
- **`leerCopia` revisa el archivo antes de restaurarlo**: tamaño, forma y fechas de cambio.
- **La hoja de cálculo trata los nombres como texto**, con el apóstrofo delante que usan Excel y Google Sheets.
- **La política de contenido enumera los archivos del lector de tickets**. Al cambiar de versión, `pwa.mjs` se para y pide revisar la lista. Comprobado leyendo un ticket con la librería real.
- **Dependencias**: se actualizan solo las que tienen aviso y arreglo sin cambiar de versión mayor (`cross-spawn`, `ws`, `terser`, `node-forge`). `npm audit fix` entero movía más de cien paquetes, casi toda la compilación de Expo. Lo que queda es de herramientas de compilación y no va en la web.
- **`avisar-opinion` usa nodemailer 11.4.0**, probada en Deno. La 11.4.1 salió hoy y Deno no instala por defecto nada con menos de 24 horas.
- **Sin fijar las acciones de GitHub por hash**: no se ha podido comprobar cada hash en la API de GitHub desde aquí.

## 2026-12-29 · La beta se publica en forjagym.app

- **FORJA se queda en forjagym.app como beta**, con su mensaje de bienvenida, y se mejora ahí. Lo decide el titular tras probarla en su iPhone. pruebas.forjagym.app queda para enseñar cambios delicados.
- **Los créditos de los dibujos van solo en Ajustes → Acerca de FORJA.** En cada ejercicio estorbaban. No se pueden quitar del todo: la licencia CC BY-SA 4.0 obliga a nombrar al autor y enlazar la licencia.
- **Se actualiza sola al volver a la app** (beta.3), no mientras se usa: recargar en mitad de un entreno quita la cuenta del descanso, y con algo a medio escribir se perdería. En esos casos queda el aviso con «Actualizar». Solo lo intenta una vez por versión, para no recargar sin parar si la red sirve una copia vieja.
- **La voz del coach dice qué pasa.** Safari puede quedarse callado sin dar error: si en 5 segundos no ha empezado a hablar, se avisa en pantalla. Con el iPhone en silencio la app no puede saberlo, así que lo explica al activarla.

## 2026-12-25 · Revisión general (rama `desarrollo`)

- **Se mejora lo que hay, no se rehace.** La base (pruebas, permisos de la base de datos, fusión entre dispositivos) era sólida. Se conservan el nombre, el verde, el tema oscuro, las cinco pestañas y todas las funciones.
- **La app abre con lo que hay en el dispositivo y la nube llega después.** Antes esperaba a la nube: en un gimnasio sin cobertura tardaba unos 25 segundos y pedía entrar otra vez. Mientras no se sepa qué hay en la cuenta, no se sube nada.
- **Al volver la red se sube en segundos.** supabase-js guarda durante un minuto el fallo al renovar la sesión y no lo reintenta. `olvidarFalloDeRed` (en `nube.ts`) lo borra si fue de red. Toca un campo interno de la librería: al actualizarla, la prueba `sin-cobertura` avisa si deja de funcionar.
- **Al cerrar sesión, primero se guarda.** Si no se puede, se avisa y decide la persona: al cerrar, los datos se quitan del dispositivo.
- **Cerrar sesión la cierra en todos los dispositivos**, como hasta ahora (es lo que hace Supabase por defecto). Si no hay red, se cierra al menos en este. Pendiente de que el titular confirme si lo prefiere solo en el dispositivo.
- **Lo que llega de fuera se revisa** (`limpiar` en `datos.ts`): una copia incompleta o un dato dañado se corrige o se quita campo a campo, en vez de dejar la app sin abrir. El original se aparta y se puede descargar.
- **Política de seguridad en un `<meta>`**, generada por `scripts/pwa.mjs`: GitHub Pages no permite cabeceras. Solo se ejecuta código de la app, del lector de tickets (con huella) y del captcha.
- **El lector de tickets se sigue descargando de un CDN**, con huella de integridad. Incluirlo en la app añadiría varios megas a algo que no todo el mundo usa.
- **Sin librería de navegación.** El botón «atrás» se resuelve con `src/atras.ts`, unas pocas líneas. Con cinco pestañas, Expo Router obligaría a rehacer la app sin que se note.
- **En pantallas anchas las pestañas van a la izquierda** (desde 900 px). En el móvil siguen abajo.
- **Pruebas en GitHub para `desarrollo`** (`.github/workflows/pruebas.yml`): no publican nada ni usan claves.

### Reglas de cálculo que cambian

Son correcciones; las fórmulas de calorías, XP y puntos son las mismas.

- **Días y semanas de calendario** (`sumarDias`): sumar 24 horas fallaba en los cambios de hora y podía mover un entreno a otra semana o romper una racha.
- **Calorías según el día**: lo que se añade los días de entreno se quita en los de descanso, sin bajar del mínimo. Si no da para compensar, se añade menos.
- **Un solo plan del coach** al unir dos dispositivos: queda el último creado. Antes salían los dos y las series contaban doble.
- **Series por ejercicio**: las marca la rutina. Antes, una serie de más un día se quedaba para siempre.
- **Series con el campo vacío**: se guardan con lo que se veía en gris, no con un cero.
- **Entreno olvidado abierto**: a partir de 4 horas, la duración se estima por las series hechas.

## Antes de esta revisión

Reconstruido a partir del código y de los commits; las conversaciones y la documentación original no están en el repositorio.

- **IA apagada en la beta** (`IA_ACTIVA = false`): tiene coste por uso. La función `ai` está escrita y desactivada.
- **Los puntos de Arena los calcula la base de datos**, no el móvil, a partir de los entrenos que manda la app y con topes por día y por hora.
- **«Cómo ha ido» y «me dolió algo» necesitan permiso** para guardarse en la cuenta y se pueden retirar.
- **Sin ranking público**: solo te ven los amigos que aceptas.
- **Funciona entera sin cuenta.**

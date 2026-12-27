# Decisiones

Lo que se ha decidido y por qué, de lo más reciente a lo más antiguo. Añade una entrada cuando elijas entre varias opciones o cambies una regla.

## 2026-12-27 · Precisión de los cálculos

Se ha vuelto a calcular todo a partir de las fórmulas publicadas, sin usar el código de la app (`scripts/pruebas/precision.test.mjs`). Las reglas de la beta.2 salen bien salvo dos, que se corrigen:

- **Una semana cerrada con entrenos de menos se completa** (`calcularXp` en `xp.ts`). La beta.2 abre antes de que llegue la nube, así que un dispositivo sin poner al día podía cerrar la semana pasada con lo poco que tenía, y al sincronizar la racha pasaba de 6 a 0. Si aparecen más días entrenados que al cerrarla, se vuelve a contar con el objetivo de días de entonces y se queda la cifra más alta. Solo en las 4 últimas semanas, y sin tener en cuenta la madrugada del lunes: al cambiar de país, un domingo por la noche puede pasar a ser lunes.
- **Subir repeticiones con el mismo peso no es estar estancado** (`estancado` en `reglas.ts`). La app pide llegar al tope de repeticiones antes de subir peso, pero a la tercera sesión (8, 9 y 10 repeticiones con 60 kg) daba el ejercicio por estancado y la revisión semanal lo cambiaba por otro. Ya pasaba en la beta.1.

Sin cambiar, porque no son errores sino decisiones: el escalón fijo de 2,5 kg (5 kg en pierna), las calorías que se añaden cada día de entreno y los valores del yogur y las legumbres del catálogo.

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
- **Los puntos de Arena los calcula la base de datos**, no el móvil: así no se pueden falsear desde el navegador.
- **«Cómo ha ido» y «me dolió algo» necesitan permiso** para guardarse en la cuenta y se pueden retirar.
- **Sin ranking público**: solo te ven los amigos que aceptas.
- **Funciona entera sin cuenta.**

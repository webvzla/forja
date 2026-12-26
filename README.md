# FORJA · Gimnasio, comida y retos

App web instalable de entreno y cocina, hecha con Expo y React Native. Está en https://forjagym.app, en fase beta.

- **Coach**: plan semanal según tu objetivo, tus días y tu material; qué toca hoy; revisión semanal.
- **Entrenos**: pesos sugeridos a partir de la última vez, descansos con aviso, semanas de descarga.
- **Comida**: proteína y calorías del día, despensa, lector de tickets en el propio móvil, recetas y menú semanal.
- **Progreso**: historial, récords, medidas, nivel FORJA y misiones opcionales.
- **Arena**: ranking y retos entre amigos que se aceptan mutuamente.

Funciona entera **sin cuenta y sin conexión**. Con cuenta (Supabase), los datos se guardan en la nube y se unen entre dispositivos. La parte de inteligencia artificial (Gemini) está escrita pero apagada en la beta.

## Desarrollo

```bash
npm ci
npm ci --prefix supabase/pruebas   # solo para las pruebas de base de datos y de navegador
npm run web                        # abrir en el navegador
npm run build:web                  # compilar en dist/
```

Sin variables de entorno, la app arranca en modo «sin cuenta». Para usar una nube, copia `.env.example`.

## Pruebas

```bash
npm run comprobar      # nombres, secretos, tipos y eslint
npm run pruebas        # unitarias
npm run pruebas:sql    # migraciones y permisos en un Postgres en memoria
npm run pruebas:web    # navegador real contra una nube simulada
```

Ninguna usa la base de datos real. En GitHub se pasan solas con cada cambio en `desarrollo`.

## Publicación

Se trabaja en `desarrollo`. **Cada push a `main` se publica al momento** en GitHub Pages (`.github/workflows/pages.yml`). Antes, pasa `npm run lanzamiento`.

## Montar una nube propia (una vez)

1. GitHub → Settings → Pages → Source: **GitHub Actions**.
2. Supabase → proyecto nuevo → aplica en orden todos los archivos de `supabase/migrations/`. `supabase/verificacion-produccion.sql` comprueba después que los permisos han quedado bien.
3. Authentication → deja **activado** «Confirm email» y pon tu dirección en Site URL y en Redirect URLs.
4. Copia las plantillas de `supabase/plantillas-correo/`.
5. Pon la URL y la clave pública de tu proyecto en `.github/workflows/pages.yml`, y `EXPO_PUBLIC_TITULAR` y `EXPO_PUBLIC_CORREO_CONTACTO` en GitHub → Settings → Secrets and variables → Actions → Variables. Todo eso es público: la clave `service_role` no se usa ni debe aparecer en ningún sitio.
6. Captcha (recomendable): crea un widget de Cloudflare Turnstile, añade su *site key* como `EXPO_PUBLIC_CAPTCHA_SITEKEY`, publica la web y **después** actívalo en Supabase con la clave secreta. En el orden contrario nadie podría entrar.

## Más

- [`CLAUDE.md`](CLAUDE.md): reglas, mapa del código y trampas conocidas.
- [`docs/ESTADO.md`](docs/ESTADO.md): en qué punto está el proyecto y qué falta.
- [`docs/DECISIONES.md`](docs/DECISIONES.md): qué se ha decidido y por qué.
- [`NOTICE.md`](NOTICE.md) y [`LICENSE`](LICENSE): titularidad, licencias y componentes de terceros.

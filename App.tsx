// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Platform, Pressable, SafeAreaView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { fijarPropios } from './src/alimentos';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import { CLAVE, Datos, Nivel3, Perfil, Rutina, bienvenidaBeta, cargar, anotarDuenoPrevia, apartarDatos, cerrarActivo, claveDia, copiaDanada, copiaPreBeta, datosApartados, datosIniciales, formatoNum, guardar, iniciarActivo, limpiar, marcarBienvenidaVista, olvidarApartados, olvidarCopiaDanada, olvidarCopiaPreBeta, pesoMaximo, sanear, ultimaVez } from './src/datos';
import { EstadoNube, alCambiarEstado, alFusionarProgreso, borrarCuenta, cargarNube, cerrarSesion, eligioSinCuenta, guardarNube, nubeActiva, olvidarSincronizacion, sb, sincronizarAhora, usarSinCuenta, usuarioActual, usuarioGuardado, vieneDelCorreo, volcarYa } from './src/nube';
import { esVacio, esquemaMasNuevo, fusionarDatos, registrarCambios } from './src/fusion';
import { claveRetirada, conservarDecision, decisionSensaciones, fijarSensaciones, hayRespuestasSinConsentimiento, marcarPermiso, prepararAlEntrar, quitarSensaciones, respuestasGuardadas, sensacionesPermitidas, sinConsentimientoAjeno, sinRespuestasNoPermitidas } from './src/consentimientos';
import { Cuenta } from './src/Cuenta';
import { iniciarCola, misLogros, programarSincronizacion } from './src/servidorArena';
import { aplicarRetosServidor, fusionarProgreso, mismoContenido, normalizarLibro } from './src/sincronizacion';
import { capturarInvitacion, olvidarInvitacion } from './src/invitaciones';
import { Arena } from './src/Arena';
import { DEMO } from './src/config';
import { datosDemo } from './src/demo';
import { apariencia, guardarApariencia, mismaApariencia } from './src/tema';
import { CompartirSemana, Estadisticas, MapaMuscular, NuevasMedallas } from './src/Extras';
import { Medalla, medallas } from './src/calculos';
import { generarPlan, planCambia, referenciaSerie, rutinasTrasRehacer } from './src/reglas';
import { dolorReciente } from './src/adaptacion';
import { Coach } from './src/Coach';
import { Comida } from './src/Comida';
import { hayBorrador, olvidarBorradores } from './src/Cocina';
import { Entreno } from './src/Entreno';
import { RedDeSeguridad } from './src/Fallo';
import { Progreso } from './src/Progreso';
import { TarjetaAtleta } from './src/Atleta';
import { ResumenSensaciones, SensacionTrasEntreno } from './src/Dificultad';
import { calcularXp } from './src/xp';
import { Rutinas, olvidarBorradorRutina } from './src/Rutinas';
import { Aviso, Dialogo, Pildora, c, elegido, rotulo, sobreElBorde, tam } from './src/ui';
import { Avisos, avisar } from './src/Avisos';
import { Icono, NombreIcono } from './src/Iconos';
import { useAtras } from './src/atras';
import { Bienvenida, BannerVersion } from './src/Beta';
import { EstadoVersion, actualizarSola, comprobarVersion, vueltaDeActualizar } from './src/version';
import { campoALaVista, exportarCopia } from './src/web';

const DUENO = 'mi-gym:dueno';
const DANADO_VISTO = 'mi-gym:danado-visto';
const PREGUNTAR_OTRA = 'mi-gym:otra-cuenta-pendiente'; // id de la cuenta a la que se le ofrecen los datos apartados, hasta que conteste

type Resumen = { id: string; minutos: number; series: number; kilos: number; records: string[] };

export default function App() {
  return (
    <RedDeSeguridad>
      <Forja />
    </RedDeSeguridad>
  );
}

function Forja() {
  const [datos, setDatosCrudo] = useState<Datos | null>(null);
  // Todo cambio que hace la persona pasa por aquí: se anota qué cambió (marcas y lápidas, ver fusion.ts) para poder
  // fusionar con otros dispositivos sin perder nada. Lo que llega de fuera (nube, otro dispositivo) usa `setDatosCrudo`.
  const setDatos = useCallback((x: Datos | null | ((d: Datos | null) => Datos | null)) => {
    setDatosCrudo((prev) => {
      const n = typeof x === 'function' ? x(prev) : x;
      return prev && n && prev !== n ? registrarCambios(prev, n) : n;
    });
  }, []);
  // Datos de este dispositivo que no son de la cuenta que acaba de entrar: se ofrece importarlos (nunca se mezclan solos).
  const [importar, setImportar] = useState<Datos | null>(null);
  // Mientras se decide qué hacer con respuestas de «cómo ha ido / me dolió algo» que no tienen consentimiento, no se sube ni se sincroniza nada.
  const [decidiendoSens, setDecidiendoSens] = useState(false);
  const [preguntaSens, setPreguntaSens] = useState<{ n: number; resolver: (activar: boolean) => void } | null>(null);
  const [bienvenida, setBienvenida] = useState<{ conDatos: boolean } | null>(null);
  const [version, setVersion] = useState<EstadoVersion | null>(null);
  const [pestana, setPestana] = useState<Seccion>('coach');
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [usuario, setUsuario] = useState<User | null>(null);
  const [sinSitio, setSinSitio] = useState(false); // el navegador no deja guardar (almacenamiento lleno)
  const [danada, setDanada] = useState<string | null>(null); // lo que había guardado y no se pudo leer (entero o en parte)
  const [salida, setSalida] = useState<null | 'guardando' | 'sin-guardar'>(null); // cerrando sesión
  const [pantallaCuenta, setPantallaCuenta] = useState<null | 'entrar' | 'registro' | 'nueva'>(null);
  // Código de un enlace de invitación (?amigo=FORJA-XXXXXX) pendiente de aceptar.
  const [invitacion, setInvitacion] = useState<string | null>(null);
  const [estadoNube, setEstadoNube] = useState<EstadoNube>('guardado');
  const [animo, setAnimo] = useState<{ rutina: Rutina; sueno: Nivel3; energia: Nivel3 } | null>(null);

  // Cada entrada (o salida) de una cuenta tiene su número: si mientras se esperaba a la nube se cerró la sesión o entró otra
  // persona, lo que llegue tarde se descarta y no se mezcla.
  const turno = useRef(0);

  // Al entrar, los datos de este dispositivo y los de la nube se FUSIONAN (nada se pierde de ninguno). Si el dispositivo
  // tenía datos de OTRA cuenta, no se mezclan: se pregunta si importarlos.
  //   · `enPantalla`: lo de este dispositivo ya se está usando (ver el arranque); se fusiona con lo que haya en ese momento.
  //   · `sinRed`: no se ha podido comprobar la sesión; se sigue con lo de este dispositivo y se sincronizará al volver la red.
  const entrar = async (u: User, { enPantalla = false, sinRed = false, alAbrir = false } = {}) => {
    const mio = ++turno.current;
    if (!enPantalla) setDatosCrudo(null); // hasta saber qué hay en la cuenta no se puede tocar nada: lo que se hiciera se perdería
    setPantallaCuenta(alAbrir && vieneDelCorreo() ? 'nueva' : null); // quien abre el enlace de «cambiar contraseña» primero la cambia
    setDecidiendoSens(true);
    setUsuario(u);
    iniciarCola(u.id);
    const local = await cargar();
    const dueno = await AsyncStorage.getItem(DUENO);
    const propios = !dueno || dueno === u.id;
    if (!propios && !esVacio(local)) {
      // Antes de sustituirlos por los de la cuenta: si se cierra la app sin contestar, no se pierden y se vuelve a preguntar.
      await apartarDatos(local);
      await AsyncStorage.setItem(PREGUNTAR_OTRA, u.id).catch(() => {});
    }
    const leida = sinRed ? 'error' : await cargarNube(u.id);
    // Consentimiento de «cómo ha ido / me dolió algo»: con cuenta, sin consentimiento no puede haber respuestas guardadas ni subirse.
    const retirada = Number(await AsyncStorage.getItem(claveRetirada(u.id)).catch(() => null));
    if (turno.current !== mio) return;
    const masNueva = !!leida && leida !== 'error' && esquemaMasNuevo(leida);
    // Sin leer la nube, o si es de una versión más nueva de FORJA, no se toca nada de la cuenta hasta poder hacerlo.
    if (leida === 'error') setEstadoNube('sin-conexion');
    else if (masNueva) setEstadoNube('version-antigua');
    const nube = leida === 'error' || masNueva ? null : leida;
    const ahora = Date.now();
    const unir = (l: Datos): Datos => {
      if (!nube) return propios ? l : datosIniciales();
      const base: Datos = { ...datosIniciales(), ...nube, activo: propios ? l.activo : null };
      return propios && !esVacio(l) ? fusionarDatos(base, l) : base;
    };
    const preparar = (l: Datos, x: Datos) => prepararAlEntrar(x, { local: l, propios, nubeLeida: leida !== 'error' && !masNueva, metadatos: u.user_metadata, retirada });
    const listo = preparar(local, unir(local));
    let activar: boolean | null = null;
    if (hayRespuestasSinConsentimiento(listo, true)) {
      const n = respuestasGuardadas(listo);
      activar = await new Promise<boolean>((resolver) => setPreguntaSens({ n, resolver }));
      if (turno.current !== mio) return;
    }
    // Se une con lo que haya en pantalla en este instante: si la persona ya estaba usando la app, lo que hizo mientras tanto cuenta.
    setDatosCrudo((actual) => {
      const l = enPantalla && actual ? actual : local;
      const final = unir(l);
      let d = preparar(l, final);
      if (activar !== null) d = activar ? fijarSensaciones(d, true, ahora) : quitarSensaciones(fijarSensaciones(d, false, ahora));
      return d === final ? d : registrarCambios(final, d, ahora);
    });
    // La apariencia elegida en otro dispositivo se aplica aquí también (la más reciente de las dos).
    const ap = nube ? listo.ajustes?.apariencia : null;
    if (ap && !mismaApariencia(ap, apariencia)) guardarApariencia(ap);
    setDecidiendoSens(false); // a partir de aquí el efecto de guardado sube los datos (también los de una cuenta recién creada)
    if ((await AsyncStorage.getItem(PREGUNTAR_OTRA).catch(() => null)) === u.id) {
      const otra = await datosApartados();
      if (turno.current === mio) setImportar(otra ? sanear(JSON.parse(otra)) : null);
    }
    if (leida !== 'error' && !masNueva) await anotarDuenoPrevia(u.id, listo, dueno === u.id);
    await AsyncStorage.setItem(DUENO, u.id);
    await usarSinCuenta(false);
  };

  // Cierra la sesión y vacía este dispositivo. `borrado`: la cuenta ya no existe, así que no hay nada que subir ni sesión que cerrar.
  const salir = async (aunqueSePierda = false, borrado = false) => {
    if (!borrado) {
      // Lo último que hiciste (y tu progreso) se sube antes de cerrar la sesión: al volver a entrar sigue ahí. Si no se puede,
      // no se cierra sin más (los datos de este dispositivo se vacían): se avisa y decides tú.
      setSalida('guardando');
      const guardado = aunqueSePierda || (!decidiendoSens && (await volcarYa().catch(() => false)));
      if (!guardado) {
        setSalida('sin-guardar');
        return false;
      }
      await cerrarSesion();
      setSalida(null);
    }
    turno.current++;
    await AsyncStorage.removeItem(DUENO);
    await olvidarCopiaDanada(); // también son datos de esta persona
    setDanada(null);
    iniciarCola(null);
    olvidarSincronizacion();
    olvidarBorradores(); // lo que se estaba escribiendo en Comida o en una rutina no lo ve la siguiente persona
    olvidarBorradorRutina();
    const vacio = datosIniciales();
    await guardar(vacio);
    setUsuario(null);
    setDatosCrudo(vacio);
    setPantallaCuenta('entrar');
    return true;
  };

  const borrarMiCuenta = async (conCapturas: boolean) => {
    const r = await borrarCuenta(conCapturas);
    if (r !== 'hecho') return r;
    if (usuario) {
      await AsyncStorage.removeItem(claveRetirada(usuario.id)).catch(() => {});
      await olvidarCopiaPreBeta(usuario.id);
    }
    await salir(false, true);
    return r;
  };

  useEffect(() => {
    alCambiarEstado(setEstadoNube);
    (async () => {
      const inv = nubeActiva && !DEMO ? await capturarInvitacion() : null;
      setInvitacion(inv);
      const vuelta = vueltaDeActualizar();
      if (inv) setPestana('arena');
      else if (vuelta) setPestana(vuelta.pestana as Seccion);
      if (vuelta?.actualizada) setTimeout(() => avisar('FORJA se ha actualizado. Lo nuevo está en Ajustes → Qué hay de nuevo.'), 800);
      const local = await cargar();
      // Con la sesión iniciada, lo de este dispositivo se enseña al instante, haya red o no. La nube se incorpora después, y hasta
      // entonces (`decidiendoSens`) no se sube nada.
      const guardado = nubeActiva ? await usuarioGuardado() : null;
      const enPantalla = !!guardado && !esVacio(local) && (await AsyncStorage.getItem(DUENO)) === guardado.id;
      if (enPantalla) {
        setDecidiendoSens(true);
        setUsuario(guardado);
        setEstadoNube('guardando');
        setDatosCrudo(local);
      }
      const alEmpezar = turno.current;
      const u = nubeActiva ? await usuarioActual() : null;
      if (turno.current !== alEmpezar) return; // mientras tanto se cerró la sesión o se entró a mano
      if (u) return entrar(u, { enPantalla, alAbrir: true });
      if (enPantalla) {
        // Sigue habiendo sesión pero no se pudo renovar: falta red, no la cuenta. Si el servidor la rechazó, ya no está guardada.
        if (await usuarioGuardado()) return entrar(guardado, { enPantalla, sinRed: true, alAbrir: true });
        setUsuario(null);
        setDecidiendoSens(false);
      }
      if (!enPantalla) setDatosCrudo(DEMO && !local.perfil ? datosDemo() : local);
      // Quien llega con una invitación casi siempre es nuevo: se le propone crear la cuenta.
      if (nubeActiva && !DEMO && (inv || !(await eligioSinCuenta()))) setPantallaCuenta(inv ? 'registro' : 'entrar');
    })();
    const sub = sb?.auth.onAuthStateChange((ev) => {
      if (ev === 'PASSWORD_RECOVERY') setPantallaCuenta('nueva');
    });
    if (Platform.OS === 'web' && !__DEV__ && !DEMO) {
      // `update`: si no se pide, Chrome espera a que la página lleve un rato sin usar la red para mirar si hay una copia nueva de la app.
      navigator.serviceWorker?.register('sw.js').then((r) => r.update()).catch(() => {});
      navigator.storage?.persist?.().catch(() => {});
    }
    return () => sub?.data.subscription.unsubscribe();
  }, []);

  useEffect(() => (Platform.OS === 'web' ? campoALaVista() : undefined), []);

  // Bienvenida a la beta (una sola vez por dispositivo) y aviso de «hay una versión nueva» (solo en la web publicada).
  const hayDatos0 = datos !== null;
  useEffect(() => {
    if (!hayDatos0 || DEMO) return;
    bienvenidaBeta().then(setBienvenida);
    void copiaDanada().then(async (x) => setDanada(x && (await AsyncStorage.getItem(DANADO_VISTO).catch(() => null)) !== String(x.length) ? x : null));
  }, [hayDatos0]);
  // Al volver a la app se actualiza sola, pero nunca a costa de lo que se esté haciendo: ni en mitad de un entreno, ni con algo
  // abierto o a medio escribir, ni si el dispositivo no ha podido guardar. Entonces queda el aviso con su botón.
  const seguro = useRef<{ si: boolean; pestana: string }>({ si: false, pestana: 'coach' });
  useEffect(() => {
    seguro.current = { si: !!datos && !datos.activo && !decidiendoSens && !pantallaCuenta && !salida && !sinSitio && !animo && !resumen, pestana };
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || __DEV__ || DEMO || typeof document === 'undefined') return;
    const nadaAMedias = () =>
      seguro.current.si && !hayBorrador() && !document.querySelector('[aria-modal="true"]') &&
      ![...document.querySelectorAll<HTMLInputElement>('input, textarea')].some((x) => x === document.activeElement || (x.value && x.type !== 'checkbox' && x.type !== 'radio'));
    const mirar = async (alVolver = false) => {
      const v = await comprobarVersion();
      if (!v.hayNueva || !v.publicada) return;
      if (alVolver && nadaAMedias() && actualizarSola(v.publicada, seguro.current.pestana)) return;
      setVersion(v);
    };
    void mirar();
    const alVolver = () => document.visibilityState === 'visible' && void mirar(true);
    document.addEventListener('visibilitychange', alVolver);
    const t = setInterval(() => void mirar(), 30 * 60000);
    return () => {
      document.removeEventListener('visibilitychange', alVolver);
      clearInterval(t);
    };
  }, []);

  // Medallas recién conseguidas: se calculan al dibujar y se avisan una vez (al cerrar el aviso quedan como vistas).
  const nuevas: Medalla[] = useMemo(() => {
    if (!datos || datos.activo) return [];
    const vistas = datos.medallasVistas ?? [];
    return medallas(datos).filter((m) => m.hecho && !vistas.includes(m.id));
  }, [datos]);

  useEffect(() => {
    if (!datos) return;
    void guardar(datos).then((bien) => setSinSitio(!bien));
    if (usuario && !decidiendoSens) {
      // La retirada se anota también aparte: si se cierra sesión sin que llegue a la nube, sigue valiendo al volver a entrar.
      const retirado = decisionSensaciones(datos)?.retirado;
      if (retirado) AsyncStorage.setItem(claveRetirada(usuario.id), String(retirado)).catch(() => {});
      guardarNube(usuario.id, datos);
      programarSincronizacion(datos); // solo hechos; los puntos los calcula el servidor
    }
  }, [datos, decidiendoSens]);

  // Con cuenta y sin consentimiento no se guardan respuestas de «cómo ha ido / me dolió algo»: si llegan (p. ej. de otro dispositivo que
  // todavía no sabía que se retiró el consentimiento), se borran. El borrado es una edición normal: se propaga a la nube y al resto.
  useEffect(() => {
    if (!datos || !usuario || decidiendoSens) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (sinRespuestasNoPermitidas(datos) !== datos) setDatos((x) => (x ? sinRespuestasNoPermitidas(x) : x));
  }, [datos, usuario, decidiendoSens, setDatos]);

  // Lo de otros dispositivos descubierto al subir o al sincronizar se incorpora (todos los datos, no solo el XP).
  useEffect(() => {
    alFusionarProgreso((m) => setDatosCrudo((d) => (d ? fusionarDatos(d, m) : d)));
  }, []);

  // Con cuenta: al volver a la app, al recuperar la conexión y cada pocos minutos se traen los cambios de otros dispositivos.
  useEffect(() => {
    const uid = usuario?.id;
    if (!uid || decidiendoSens || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const traer = () => {
      if (document.visibilityState === 'visible') void sincronizarAhora(uid).catch(() => {});
    };
    document.addEventListener('visibilitychange', traer);
    window.addEventListener('online', traer);
    const t = setInterval(traer, 180000);
    return () => {
      document.removeEventListener('visibilitychange', traer);
      window.removeEventListener('online', traer);
      clearInterval(t);
    };
  }, [usuario, decidiendoSens]);

  // Retos: solo el servidor sabe cuáles has completado. Se lee su cantidad por semana (solo lectura, función
  // `mis_logros` que ya existe) como máximo cada 10 minutos y se guarda como máximo visto: repetir no suma.
  const uidActual = useRef<string | null>(null);
  const ultimaLecturaRetos = useRef(0);
  useEffect(() => {
    uidActual.current = usuario?.id ?? null;
    ultimaLecturaRetos.current = 0;
  }, [usuario]);
  const hayDatos = datos !== null;
  useEffect(() => {
    const uid = usuario?.id;
    if (!uid || !hayDatos || DEMO || Date.now() - ultimaLecturaRetos.current < 600000) return;
    ultimaLecturaRetos.current = Date.now();
    misLogros()
      .then((r) => {
        if (uidActual.current !== uid) return; // se cerró la sesión o cambió la cuenta mientras tanto
        setDatosCrudo((d) => {
          if (!d) return d;
          const libro = aplicarRetosServidor(d.ajustes?.xp, r);
          return mismoContenido(libro, normalizarLibro(d.ajustes?.xp)) ? d : { ...d, ajustes: { ...d.ajustes, xp: libro } };
        });
      })
      .catch(() => {
        ultimaLecturaRetos.current = 0; // sin conexión: se reintenta en el próximo cambio de pestaña
      });
  }, [usuario, pestana, hayDatos]);

  // Dos ventanas o pestañas abiertas en el mismo dispositivo: lo que se guarda en una se une en la otra en vez de pisarse. Si en
  // la otra se entra o se sale de una cuenta, esta se vuelve a cargar para no mezclar datos de personas distintas.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const cambio = (ev: StorageEvent) => {
      if (ev.key === DUENO) return window.location.reload();
      if (ev.key !== CLAVE || !ev.newValue) return;
      try {
        const otra = sanear(JSON.parse(ev.newValue));
        // El entreno en curso no se fusiona: si en la otra se ha empezado, avanzado o terminado, aquí también.
        const antes = (JSON.parse(ev.oldValue ?? 'null') as Datos | null)?.activo ?? null;
        const cambioActivo = !mismoContenido(antes, otra.activo);
        setDatosCrudo((d) => {
          if (!d) return d;
          const junto = fusionarDatos(d, otra);
          const final = cambioActivo && !mismoContenido(junto.activo, otra.activo) ? { ...junto, activo: otra.activo } : junto;
          return mismoContenido(final, d) ? d : final;
        });
      } catch {
        /* a medio escribir: llegará otro aviso */
      }
    };
    window.addEventListener('storage', cambio);
    return () => window.removeEventListener('storage', cambio);
  }, []);

  // La app instalada se queda abierta de un día para otro: al cambiar de día se vuelve a dibujar todo («Hoy», comida, misiones).
  const [, setDia] = useState(() => claveDia());
  useEffect(() => {
    const mirar = () => setDia(claveDia());
    const t = setInterval(mirar, 30000);
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', mirar);
    return () => {
      clearInterval(t);
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', mirar);
    };
  }, []);

  // «Atrás»: de cualquier pestaña a Coach. En mitad de un entreno avisa, y a la segunda deja salir (el entreno queda guardado).
  const entrenando = !!datos?.activo;
  useAtras(!entrenando && pestana !== 'coach' && !pantallaCuenta ? () => setPestana('coach') : null);
  useAtras(
    entrenando
      ? () => {
          avisar('Tu entreno sigue en marcha y guardado. Pulsa atrás otra vez para salir.');
          return 'salir';
        }
      : null,
  );
  const enAncho = useWindowDimensions().width >= 900; // ordenador o tableta apaisada: las pestañas van en una columna a la izquierda
  const contenido = useRef<never>(null);

  // XP: las semanas que terminan se cierran una sola vez (no se recalculan al cambiar tus días objetivo).
  useEffect(() => {
    if (!datos || datos.activo) return;
    const est = calcularXp(datos);
    // Se vuelve a ejecutar una vez y se detiene: tras guardar el libro, `nuevo` pasa a ser false.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (est?.nuevo) setDatosCrudo((d) => (d ? { ...d, ajustes: { ...d.ajustes, xp: est.libro } } : d));
  }, [datos]);

  if (pantallaCuenta)
    return (
      <SafeAreaView style={e.raiz}>
        <StatusBar style={c.oscuro ? 'light' : 'dark'} />
        <Cuenta
          key={pantallaCuenta}
          modoInicial={pantallaCuenta}
          invitacion={invitacion}
          onListo={entrar}
          onSinCuenta={pantallaCuenta === 'entrar' || pantallaCuenta === 'registro' ? () => { usarSinCuenta(true); setPantallaCuenta(null); } : undefined}
        />
      </SafeAreaView>
    );

  const dialogoSens = preguntaSens ? (
    <Dialogo
      titulo="Tus respuestas sobre cómo te sientan los entrenos"
      si="Activar y guardarlas en mi cuenta"
      no="Quitarlas de este dispositivo"
      onSi={() => { preguntaSens.resolver(true); setPreguntaSens(null); }}
      onNo={() => { preguntaSens.resolver(false); setPreguntaSens(null); }}
      onAtras={() => {}} // hay que elegir: borrar respuestas o subirlas no puede ser el resultado de ir atrás
    >
      <Text style={e.resumen}>
        Este dispositivo tiene respuestas guardadas de «¿Cómo ha ido?» y «Me dolió algo» ({preguntaSens.n} {preguntaSens.n === 1 ? 'entreno' : 'entrenos'}). Sin tu consentimiento no se suben a tu cuenta. Puedes activar la opción (es opcional y puedes retirarla en Ajustes → Privacidad) o quitarlas de este dispositivo. Si las quitas, siguen en la copia previa a la beta de este dispositivo.
      </Text>
    </Dialogo>
  ) : null;

  if (!datos)
    return (
      <View style={[e.raiz, { justifyContent: 'center' }]}>
        <ActivityIndicator color={c.oro} size="large" />
        {dialogoSens}
      </View>
    );

  fijarPropios(datos.misAlimentos);

  const conPeso = (d: Datos, kg: number): Datos['pesos'] => {
    const hoy = claveDia();
    return [...d.pesos.filter((x) => claveDia(x.fecha) !== hoy), { fecha: Date.now(), max: kg }];
  };

  const guardarPerfil = (x: Perfil) => {
    const a = datos.perfil;
    // El nivel físico no rehace el plan. Al rehacerlo se conservan tus rutinas y las del coach que hayas editado.
    const rehacer = planCambia(a, x);
    setDatos({
      ...datos,
      perfil: x,
      pesos: a?.peso === x.peso ? datos.pesos : conPeso(datos, x.peso),
      rutinas: rehacer ? rutinasTrasRehacer(datos.rutinas, generarPlan(x)) : datos.rutinas,
    });
  };

  const enDescarga = () => (datos.perfil?.descargaHasta ?? 0) > Date.now();
  const arrancar = (r: Rutina, ligero = false) =>
    setDatos({ ...datos, activo: iniciarActivo(r, datos.sesiones, enDescarga(), ligero) });

  // Antes del primer entreno del día: ¿cómo has dormido y cómo vas de energía?
  const empezar = (r: Rutina) => {
    if (enDescarga() || datos.animo?.[claveDia()]) return arrancar(r, esFlojo(datos.animo?.[claveDia()]));
    setAnimo({ rutina: r, sueno: 2, energia: 1 });
  };

  const confirmarAnimo = () => {
    if (!animo) return;
    const hoy = claveDia();
    const valores = { sueno: animo.sueno, energia: animo.energia };
    setDatos({
      ...datos,
      animo: { ...(datos.animo ?? {}), [hoy]: valores },
      activo: iniciarActivo(animo.rutina, datos.sesiones, enDescarga(), esFlojo(valores)),
    });
    setAnimo(null);
  };

  const terminar = () => {
    if (!datos.activo) return;
    const activo = datos.activo;
    const prudente = dolorReciente(datos);
    const sesion = cerrarActivo(activo, (x, serie) => referenciaSerie(activo, x, serie, datos.sesiones, prudente)); // lo que se veía en gris
    const todas = sesion.ejercicios.flatMap((x) => x.series);
    const records = sesion.ejercicios
      .filter((x) => {
        const antes = datos.sesiones.flatMap((s) =>
          s.ejercicios.filter((y) => y.nombre.trim().toLowerCase() === x.nombre.trim().toLowerCase()).flatMap((y) => y.series),
        );
        return ultimaVez(datos.sesiones, x.nombre).length > 0 && pesoMaximo(x.series) > pesoMaximo(antes);
      })
      .map((x) => `${x.nombre}: ${formatoNum(pesoMaximo(x.series))} kg`);
    setResumen({
      id: sesion.id,
      minutos: sesion.minutos,
      series: todas.length,
      kilos: todas.reduce((n, s) => n + s.peso * s.reps, 0),
      records,
    });
    setDatos({ ...datos, activo: null, sesiones: [sesion, ...datos.sesiones] });
    setPestana('progreso');
  };

  return (
    <SafeAreaView style={e.raiz}>
      <StatusBar style={c.oscuro ? 'light' : 'dark'} />
      {sinSitio ? (
        <View style={{ padding: 12, gap: 8 }}>
          <Aviso tipo="error" texto="No queda sitio en este navegador: lo que registres ahora NO se está guardando en este dispositivo. Guarda una copia y libera espacio." />
          {Platform.OS === 'web' ? <Pildora chica texto="Guardar una copia" onPress={() => exportarCopia(JSON.stringify(datos))} /> : null}
        </View>
      ) : null}
      {danada && !datos.activo ? (
        <View style={{ padding: 12, gap: 8 }}>
          <Aviso texto="Parte de lo que había guardado en este dispositivo estaba dañado y no se ha podido leer. Lo demás sigue aquí, y el original se ha apartado sin borrarlo." />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {Platform.OS === 'web' ? <Pildora chica texto="Descargar el original" onPress={() => exportarCopia(danada)} /> : null}
            <Pildora
              chica
              tipo="neutro"
              texto="Entendido"
              onPress={() => {
                void AsyncStorage.setItem(DANADO_VISTO, String(danada.length)).catch(() => {}); // sigue en Ajustes → FORJA BETA
                setDanada(null);
              }}
            />
          </View>
        </View>
      ) : null}
      {version?.hayNueva && !datos.activo ? <BannerVersion obligatoria={version.obligatoria} onActualizar={() => window.location.reload()} /> : null}
      {datos.activo ? (
        <Entreno
          activo={datos.activo}
          perfil={datos.perfil}
          sesiones={datos.sesiones}
          descanso={datos.descanso}
          onCambio={(activo) => setDatos((d) => (d ? { ...d, activo } : d))}
          onDescanso={(descanso) => setDatos((d) => (d ? { ...d, descanso } : d))}
          onTerminar={terminar}
          onDescartar={() => setDatos({ ...datos, activo: null })}
          voz={datos.voz}
          onVoz={(voz) => setDatos((d) => (d ? { ...d, voz } : d))}
          prudente={dolorReciente(datos)}
        />
      ) : (
        <View style={{ flex: 1, flexDirection: enAncho ? 'row-reverse' : 'column' }}>
          <View ref={contenido} style={{ flex: 1 }}>
            {pestana === 'coach' ? (
              <Coach
                datos={datos}
                onIr={setPestana}
                onActualizar={(f) => setDatos((d) => (d ? f(d) : d))}
                cuenta={nubeActiva ? { uid: usuario?.id ?? null, email: usuario?.email ?? null, estado: estadoNube, saliendo: salida === 'guardando', onEntrar: () => setPantallaCuenta('entrar'), onSalir: () => salir(), onBorrar: borrarMiCuenta } : null}
                onPerfil={guardarPerfil}
                onPeso={(kg) =>
                  setDatos({ ...datos, pesos: conPeso(datos, kg), perfil: datos.perfil ? { ...datos.perfil, peso: kg } : null })
                }
                onEmpezar={empezar}
                onAjustar={(a) => setDatos({ ...datos, rutinas: a.rutinas, perfil: a.perfil })}
                onRestaurar={(copia) => setDatos(conservarDecision(fusionarProgreso({ ...datos, ...limpiar(copia), activo: null }, datos), datos))}
                onDescarga={(hasta) => setDatos({ ...datos, perfil: datos.perfil ? { ...datos.perfil, descargaHasta: hasta } : null })}
                onMedida={(zona, cm) => {
                  const hoy = claveDia();
                  const previas = (datos.medidas[zona] ?? []).filter((x) => claveDia(x.fecha) !== hoy);
                  setDatos({ ...datos, medidas: { ...datos.medidas, [zona]: [...previas, { fecha: Date.now(), max: cm }] } });
                }}
              />
            ) : pestana === 'arena' ? (
              <Arena
                d={datos}
                conCuenta={!!usuario}
                onCuenta={nubeActiva ? () => setPantallaCuenta(invitacion ? 'registro' : 'entrar') : undefined}
                onActualizar={(f) => setDatos((d) => (d ? f(d) : d))}
                invitacion={invitacion}
                onInvitacionResuelta={() => {
                  olvidarInvitacion();
                  setInvitacion(null);
                }}
              />
            ) : pestana === 'comida' ? (
              <Comida
                datos={datos}
                onActualizar={(f) => setDatos((d) => (d ? f(d) : d))}
              />
            ) : pestana === 'rutinas' ? (
              <Rutinas
                d={datos}
                onActualizar={(f) => setDatos((d) => (d ? f(d) : d))}
                rutinas={datos.rutinas}
                onEmpezar={empezar}
                onGuardar={(r) =>
                  setDatos({
                    ...datos,
                    rutinas: datos.rutinas.some((x) => x.id === r.id)
                      ? datos.rutinas.map((x) => (x.id === r.id ? { ...r, ejemplo: undefined, ...(r.deCoach ? { personalizada: true } : {}) } : x))
                      : [...datos.rutinas, r],
                  })
                }
                onBorrar={(id) => setDatos({ ...datos, rutinas: datos.rutinas.filter((x) => x.id !== id) })}
              />
            ) : (
              <Progreso
                arriba={
                  <>
                    <TarjetaAtleta d={datos} onActualizar={(f) => setDatos((d) => (d ? f(d) : d))} />
                    <ResumenSensaciones d={datos} />
                    <Estadisticas d={datos} />
                    <MapaMuscular d={datos} />
                    <CompartirSemana d={datos} />
                  </>
                }
                sesiones={datos.sesiones}
                onBorrar={(id) => setDatos({ ...datos, sesiones: datos.sesiones.filter((x) => x.id !== id) })}
              />
            )}
          </View>
          <View style={enAncho ? e.lateral : e.pestanas}>
            {enAncho ? <Text style={e.marca}>FORJA</Text> : null}
            <View style={enAncho ? { gap: 6 } : e.fila} role="tablist" aria-label="Secciones">
              {SECCIONES.map(([id, texto]) => (
                <Pestana key={id} icono={id} texto={texto} ancha={enAncho} activa={pestana === id} onPress={() => (pestana === id ? subirArriba(contenido.current) : setPestana(id))} />
              ))}
            </View>
          </View>
        </View>
      )}
      <Avisos abajo={entrenando || enAncho ? sobreElBorde(20) : sobreElBorde(88)} />
      {nuevas.length ? (
        <NuevasMedallas
          lista={nuevas}
          onListo={() => {
            setDatos((d) => (d ? { ...d, medallasVistas: [...new Set([...(d.medallasVistas ?? []), ...nuevas.map((m) => m.id)])] } : d));
          }}
        />
      ) : null}
      {bienvenida && !pantallaCuenta ? (
        <Bienvenida
          conDatos={bienvenida.conDatos}
          onCopia={async () => {
            const copia = await copiaPreBeta(usuario?.id);
            if (copia) await exportarCopia(copia).catch(() => {});
            await marcarBienvenidaVista();
            setBienvenida(null);
          }}
          onCerrar={() => {
            setBienvenida(null);
            void marcarBienvenidaVista();
          }}
        />
      ) : null}
      {dialogoSens}
      {salida === 'sin-guardar' ? (
        <Dialogo
          titulo="Hay cambios sin guardar en tu cuenta"
          mensaje="Ahora mismo no hay conexión con la nube. Si cierras la sesión, los datos se quitan de este dispositivo y lo último que has registrado se perdería. Lo más seguro es esperar a tener conexión y cerrarla entonces."
          si="Seguir con la sesión abierta"
          no="Cerrar y perder lo último"
          onSi={() => setSalida(null)}
          onNo={() => void salir(true)}
          onAtras={() => setSalida(null)}
        />
      ) : null}
      {importar ? (
        <Dialogo
          titulo="Datos de otra cuenta en este dispositivo"
          si="Importarlos a esta cuenta"
          no="No importar"
          onSi={() => {
            setDatosCrudo((d) => (d ? fusionarDatos(d, sinConsentimientoAjeno(importar)) : sinConsentimientoAjeno(importar)));
            void AsyncStorage.removeItem(PREGUNTAR_OTRA).catch(() => {});
            void olvidarApartados();
            setImportar(null);
          }}
          onNo={() => {
            void AsyncStorage.removeItem(PREGUNTAR_OTRA).catch(() => {}); // los apartados se quedan: se descargan o se borran en Ajustes → FORJA BETA
            setImportar(null);
          }}
          onAtras={() => setImportar(null)} // sin contestar: se vuelve a preguntar la próxima vez
        >
          <Text style={e.resumen}>
            Este dispositivo tenía datos ({importar.sesiones.length} {importar.sesiones.length === 1 ? 'entreno' : 'entrenos'}, {importar.rutinas.length} {importar.rutinas.length === 1 ? 'rutina' : 'rutinas'}) que no son de esta cuenta. Si son tuyos, impórtalos y se mezclarán con los de tu cuenta sin borrar nada. Si no, déjalos fuera: quedan apartados en este dispositivo y se pueden descargar o borrar en Ajustes.
          </Text>
        </Dialogo>
      ) : null}
      {animo ? (
        <Dialogo titulo="¿Cómo estás hoy?" si={esFlojo(animo) ? 'Empezar día ligero' : 'Empezar'} no="Cancelar" onSi={confirmarAnimo} onNo={() => setAnimo(null)}>
          <Text style={e.pregunta}>¿Qué tal has dormido?</Text>
          <Opciones3 valor={animo.sueno} textos={['Mal', 'Regular', 'Bien']} onCambio={(sueno) => setAnimo({ ...animo, sueno })} />
          <Text style={e.pregunta}>¿Cómo vas de energía?</Text>
          <Opciones3 valor={animo.energia} textos={['Baja', 'Normal', 'Alta']} onCambio={(energia) => setAnimo({ ...animo, energia })} />
          <Text style={e.consejo}>
            {dolorReciente(datos)
              ? 'Marcaste molestias hace poco. Si hoy te duele algo, no entrenes con dolor: descansa. Si no, ve con calma.'
              : esFlojo(animo)
              ? 'Hoy toca suave: una serie menos y cerca del 85 % del peso. Mejor eso que no ir o lesionarte.'
              : animo.sueno + animo.energia === 2
                ? 'Entreno normal. Si a mitad notas que no tiras, quita la última serie de cada ejercicio.'
                : '¡A por ello! Hoy es buen día para intentar subir peso.'}
          </Text>
        </Dialogo>
      ) : null}
      {resumen ? (
        <Dialogo titulo="¡Entreno guardado!" si="Listo" onSi={() => setResumen(null)}>
          <View style={e.logros}>
            {([[resumen.minutos, resumen.minutos === 1 ? 'minuto' : 'minutos', c.texto], [resumen.series, resumen.series === 1 ? 'serie' : 'series', c.oro], [resumen.kilos, 'kg levantados', c.texto]] as const).map(([n, t, color]) => (
              <Text key={t} style={[e.resumen, { flexGrow: 1 }]}><Text style={[e.logro, { color }]}>{Math.round(n).toLocaleString('es')}</Text>{'\n'}{t}</Text>
            ))}
          </View>
          {resumen.records.map((r) => (
            <Text key={r} style={e.record}>Nuevo récord · {r}</Text>
          ))}
          {sensacionesPermitidas(datos, !!usuario) ? <SensacionTrasEntreno idSesion={resumen.id} onActualizar={(f) => setDatos((d) => (d && sensacionesPermitidas(d, !!usuario) ? marcarPermiso(f(d), resumen.id) : d))} /> : null}
        </Dialogo>
      ) : null}
    </SafeAreaView>
  );
}

const esFlojo = (a?: { sueno: Nivel3; energia: Nivel3 }) => !!a && a.sueno + a.energia <= 1;

const Opciones3 = ({ valor, textos, onCambio }: { valor: Nivel3; textos: string[]; onCambio: (v: Nivel3) => void }) => (
  <View style={{ flexDirection: 'row', gap: 8 }}>
    {textos.map((t, i) => (
      <Pressable
        key={t}
        accessibilityRole="button"
        accessibilityLabel={t}
        {...elegido(valor === i)}
        onPress={() => onCambio(i as Nivel3)}
        style={[e.opcion3, valor === i && { backgroundColor: c.oro }]}
      >
        <Text style={[e.pestanaTexto, valor === i && { color: c.sobreOro }]}>{t}</Text>
      </Pressable>
    ))}
  </View>
);

type Seccion = 'coach' | 'rutinas' | 'comida' | 'arena' | 'progreso';
const SECCIONES: [Seccion & NombreIcono, string][] = [['coach', 'Coach'], ['rutinas', 'Rutinas'], ['comida', 'Comida'], ['arena', 'Arena'], ['progreso', 'Progreso']];

// Tocar la pestaña en la que ya estás lleva al principio, como en cualquier app del móvil.
function subirArriba(nodo: unknown) {
  if (Platform.OS !== 'web' || !nodo) return;
  for (const x of (nodo as HTMLElement).querySelectorAll<HTMLElement>('div')) if (x.scrollTop > 0) x.scrollTo({ top: 0, behavior: 'smooth' });
}

const Pestana = ({ icono, texto, activa, ancha, onPress }: { icono: NombreIcono; texto: string; activa: boolean; ancha: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="tab" accessibilityLabel={texto} aria-selected={activa} onPress={onPress} style={({ pressed }) => [ancha ? e.pestanaAncha : e.pestana, ancha && activa && { backgroundColor: c.acentoSuave }, pressed && { opacity: 0.7 }]}>
    <View style={[!ancha && e.pestanaIcono, !ancha && activa && { backgroundColor: c.acentoSuave }]}>
      <Icono nombre={icono} color={activa ? c.oro : c.suave} />
    </View>
    <Text style={[ancha ? e.pestanaTextoAncho : e.pestanaTexto, activa && { color: c.oro }]} numberOfLines={1}>{texto}</Text>
  </Pressable>
);

const e = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: c.fondo },
  pestanas: { paddingHorizontal: 6, paddingTop: 6, paddingBottom: 8, borderTopWidth: 1, borderTopColor: c.borde, backgroundColor: c.fondo },
  fila: { flexDirection: 'row', gap: 2 },
  lateral: { width: 216, paddingHorizontal: 12, paddingTop: 24, gap: 22, borderRightWidth: 1, borderRightColor: c.borde, backgroundColor: c.fondo },
  marca: { ...rotulo(40), color: c.oro, paddingHorizontal: 14 },
  pestanaAncha: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingHorizontal: 14, borderRadius: 14 },
  pestanaTextoAncho: { color: c.suave, fontSize: tam(16), fontWeight: '800' },
  pestana: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pestanaIcono: { width: 52, height: 30, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  pestanaTexto: { color: c.suave, fontSize: Math.min(tam(12), 14), fontWeight: '800' },
  resumen: { color: c.suave, fontSize: tam(16), lineHeight: tam(22) },
  logros: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 8 },
  logro: rotulo(44),
  record: { color: c.oro, fontSize: tam(16), fontWeight: '800' },
  pregunta: { color: c.texto, fontSize: tam(16), fontWeight: '800', marginTop: 4 },
  opcion3: { flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: c.campo },
  consejo: { color: c.suave, fontSize: tam(15), lineHeight: tam(21) },
});

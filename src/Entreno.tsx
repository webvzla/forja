// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Activo, EjercicioActivo, Perfil, Sesion, aNumero, formatoNum, pesoMaximo, ultimaVez } from './datos';
import { FichaEjercicio } from './Academia';
import { alternativas, pesoSugerido, referenciaSerie } from './reglas';
import { Aviso, Barra, Campo, Dialogo, Encabezado, Pildora, Tarjeta, avisoFinDescanso, c, prepararSonido, rotulo, tam } from './ui';
import { Discos } from './Extras';
import { esConBarra } from './calculos';
import { FRASE_ACTIVADA, FRASE_TODO, Modo, callar, decir, fraseFin, fraseHecha, hayVoz, hayVozDelMovil, modoVoz, ponerModoVoz, prepararVoz, textoVoz } from './voz';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const aDiscos = (kg: number) => Math.round(kg / 2.5) * 2.5;

// La pantalla no se apaga mientras entrenas: así ves el descanso y suena el aviso. El móvil suelta el bloqueo al cambiar de app, por
// eso se vuelve a pedir al regresar; y Safari solo lo da tras un toque, por eso también se pide al marcar cada serie.
type Bloqueo = { released: boolean; release: () => Promise<void> };
function pantallaEncendida() {
  const cerrojo: { request: (t: 'screen') => Promise<Bloqueo> } | undefined = Platform.OS === 'web' && typeof navigator !== 'undefined' ? (navigator as any).wakeLock : undefined;
  let bloqueo: Bloqueo | null = null;
  let pidiendo = false;
  let entrenando = false;
  const pedir = async () => {
    if (!cerrojo || !entrenando || pidiendo || (bloqueo && !bloqueo.released) || document.visibilityState !== 'visible') return;
    pidiendo = true;
    try {
      bloqueo = await cerrojo.request('screen');
      if (!entrenando) await bloqueo.release();
    } catch {
      /* ahorro de batería o navegador que no lo permite: se entrena igual */
    }
    pidiendo = false;
  };
  return {
    pedir,
    empezar: () => {
      if (!cerrojo) return () => {};
      entrenando = true;
      document.addEventListener('visibilitychange', pedir);
      void pedir();
      return () => {
        entrenando = false;
        document.removeEventListener('visibilitychange', pedir);
        bloqueo?.release().catch(() => {});
      };
    },
  };
}

export function Entreno(p: {
  activo: Activo;
  perfil: Perfil | null;
  sesiones: Sesion[];
  descanso: number;
  onCambio: (a: Activo) => void;
  onDescanso: (segundos: number) => void;
  onTerminar: () => void;
  onDescartar: () => void;
  voz?: boolean;
  onVoz?: (si: boolean) => void;
  prudente?: boolean; // molestias marcadas hace poco: no se anima a subir pesos ni repeticiones
}) {
  const a = p.activo;
  const [ahora, setAhora] = useState(() => Date.now());
  const [dialogo, setDialogo] = useState<'terminar' | 'salir' | null>(null);
  const [guia, setGuia] = useState<string | null>(null);
  const [cambiando, setCambiando] = useState<number | null>(null);
  const [recienTerminado, setRecienTerminado] = useState(false);
  const [discos, setDiscos] = useState<number | null>(null);
  const [ultimo, setUltimo] = useState<number | null>(null); // el ejercicio en el que estás
  const [duracion, setDuracion] = useState<number | null>(null); // del descanso en marcha, para dibujar cuánto queda
  const [pantalla] = useState(pantallaEncendida);
  const [avisoVoz, setAvisoVoz] = useState<{ fallo: string | null } | null>(null); // qué hace la voz o por qué no suena
  const avisado = useRef(false);
  useEffect(() => pantalla.empezar(), [pantalla]);

  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const previas = useMemo(
    () => a.ejercicios.map((x) => ({ u: ultimaVez(p.sesiones, x.nombre), sug: pesoSugerido(p.sesiones, x.nombre, x.objetivo, x.repsMax) })),
    [a.ejercicios, p.sesiones],
  );
  // Lo que se ve en gris. Es la misma función con la que App guarda los campos vacíos: lo que ves es lo que se apunta.
  const referencia = (x: EjercicioActivo, j: number) => referenciaSerie(a, x, j, p.sesiones, p.prudente);
  const pendiente = (x?: EjercicioActivo) => (x ? x.series.findIndex((z) => !z.hecha) : -1);

  // Lo que toca ahora: lo que falta del ejercicio en el que estás; si no, de uno a medias; si no, el primero sin hacer.
  const siguiente = (() => {
    const i = [ultimo ?? -1, a.ejercicios.findIndex((x) => pendiente(x) >= 0 && x.series.some((z) => z.hecha)), a.ejercicios.findIndex((x) => pendiente(x) >= 0)].find((n) => pendiente(a.ejercicios[n]) >= 0);
    if (i === undefined) return null;
    const x = a.ejercicios[i];
    const j = pendiente(x);
    const ref = referencia(x, j);
    return { i, j, nombre: x.nombre, kg: aNumero(x.series[j].peso || ref.peso), reps: x.series[j].reps || ref.reps };
  })();

  // Coach por voz: dice cuál es la siguiente serie al acabar el descanso.
  const anunciarSiguiente = () => decir(fraseFin(siguiente && { ...siguiente, serie: siguiente.j + 1 }), siCalla);
  const siCalla = (fallo: string | null) => { if (fallo) setAvisoVoz({ fallo }); };
  const probarVoz = () => {
    setAvisoVoz({ fallo: null });
    decir(FRASE_ACTIVADA, siCalla);
  };
  const cambiarVoz = (m: Modo) => { ponerModoVoz(m); probarVoz(); };
  const grabada = !!p.voz && modoVoz() === 'grabada'; // suena aunque el móvil esté en silencio, y lleva el pitido dentro
  useEffect(() => { if (grabada) prepararVoz().catch(() => {}); }, [grabada]); // sin conexión se avisa al ir a hablar
  // Se cuenta contra una hora de fin, así no se desajusta si el móvil se bloquea.
  const restante = a.finDescanso ? Math.ceil((a.finDescanso - ahora) / 1000) : null;
  useEffect(() => {
    if (restante === null) {
      avisado.current = false;
    } else if (restante <= 0 && !avisado.current) {
      avisado.current = true;
      if (!grabada) avisoFinDescanso();
      if (p.voz) anunciarSiguiente();
      setRecienTerminado(true);
      p.onCambio({ ...a, finDescanso: null });
      setTimeout(() => setRecienTerminado(false), 3000);
    }
  }, [restante]);

  const hechas = a.ejercicios.reduce((n, x) => n + x.series.filter((s) => s.hecha).length, 0);
  const total = a.ejercicios.reduce((n, x) => n + x.series.length, 0);
  const completo = hechas === total;
  // Al marcar una serie, la siguiente queda a la vista (el descanso ocupa la parte de abajo) sin tener que buscarla.
  const casilla = siguiente ? `serie-${siguiente.i}-${siguiente.j}` : null;
  useEffect(() => {
    if (Platform.OS !== 'web' || ultimo === null || !casilla) return;
    const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(casilla)?.parentElement?.scrollIntoView({ block: 'nearest', behavior: quieto ? 'auto' : 'smooth' });
  }, [casilla, ultimo]);

  const editarSerie = (i: number, j: number, cambio: object) =>
    p.onCambio({
      ...a,
      ejercicios: a.ejercicios.map((x, xi) =>
        xi !== i ? x : { ...x, series: x.series.map((s, sj) => (sj === j ? { ...s, ...cambio } : s)) },
      ),
    });

  const marcar = (i: number, j: number) => {
    if (!grabada) prepararSonido();
    void pantalla.pedir();
    setUltimo(i);
    setAvisoVoz(p.voz && !modoVoz() && !a.ejercicios[i].series[j].hecha ? { fallo: null } : null); // hasta que diga si la oye, se le pregunta
    const x = a.ejercicios[i];
    const s = x.series[j];
    if (s.hecha) return editarSerie(i, j, { hecha: false });
    const ref = referencia(x, j);
    const peso = s.peso || ref.peso;
    const reps = s.reps || ref.reps;
    const seg = x.descanso ?? p.descanso;
    const ultima = hechas + 1 === total; // tras la última no hay nada para lo que descansar
    if (p.voz) decir(ultima ? FRASE_TODO : fraseHecha(seg), siCalla);
    setDuracion(seg);
    setRecienTerminado(false);
    p.onCambio({
      ...a,
      finDescanso: ultima ? null : Date.now() + seg * 1000,
      ejercicios: a.ejercicios.map((y, yi) =>
        yi !== i
          ? y
          : { ...y, series: y.series.map((z, zj) => (zj === j ? { peso, reps, hecha: true } : z)) },
      ),
    });
  };

  const cambiarSeries = (i: number, delta: 1 | -1) =>
    p.onCambio({
      ...a,
      ejercicios: a.ejercicios.map((x, xi) => {
        if (xi !== i) return x;
        if (delta === 1) return { ...x, series: [...x.series, { peso: '', reps: '', hecha: false }] };
        const ult = x.series[x.series.length - 1];
        return x.series.length > 1 && !ult.hecha ? { ...x, series: x.series.slice(0, -1) } : x;
      }),
    });

  const sumarDescanso = (delta: number) => {
    if (a.finDescanso) p.onCambio({ ...a, finDescanso: Math.max(Date.now(), a.finDescanso + delta * 1000) });
    setDuracion(Math.max(15, (duracion ?? p.descanso) + delta));
    // Las rutinas del coach traen su descanso; el ajuste solo cuenta para este descanso.
    if (!a.ejercicios.some((x) => x.descanso)) p.onDescanso(Math.min(600, Math.max(15, p.descanso + delta)));
  };

  const cambiarEjercicio = (i: number, nombre: string) => {
    p.onCambio({
      ...a,
      ejercicios: a.ejercicios.map((x, xi) =>
        xi === i ? { ...x, nombre, series: x.series.map(() => ({ peso: '', reps: '', hecha: false })) } : x,
      ),
    });
    setCambiando(null);
  };

  const primero = a.ejercicios[0];
  const pesoPrimero = primero ? pesoMaximo(ultimaVez(p.sesiones, primero.nombre)) : 0;
  const calentamiento =
    aDiscos(pesoPrimero * 0.5) > 0 && aDiscos(pesoPrimero * 0.7) < pesoPrimero
      ? `5 minutos de cardio suave. Después, en ${primero.nombre}: 10 repeticiones con ${formatoNum(aDiscos(pesoPrimero * 0.5))} kg y 5 con ${formatoNum(aDiscos(pesoPrimero * 0.7))} kg.`
      : '5 minutos de cardio suave y una serie muy ligera del primer ejercicio.';

  return (
    <View style={{ flex: 1 }}>
      <View style={e.cabecera}>
        <View style={e.columna}>
          <View style={[e.fila, { flexWrap: 'wrap', justifyContent: 'flex-end' }]}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}>
              <Encabezado nivel={1} estilo={e.titulo}>{a.rutinaNombre}</Encabezado>
            </View>
            <View style={e.fila}>
            {hayVoz() && p.onVoz ? (
              <Pressable
                accessibilityRole="switch"
                aria-checked={!!p.voz}
                accessibilityLabel="Coach por voz"
                onPress={() => {
                  const si = !p.voz;
                  p.onVoz?.(si);
                  if (si) probarVoz();
                  else { callar(); setAvisoVoz(null); }
                }}
                style={[e.voz, p.voz && { backgroundColor: c.oro }]}
              >
                <Text style={[e.vozTexto, p.voz && { color: c.sobreOro }]}>{p.voz ? '🔊' : '🔇'} Voz</Text>
              </Pressable>
            ) : null}
            <Pildora chica tipo={completo ? 'oro' : 'neutro'} texto="Terminar" onPress={() => setDialogo('terminar')} />
            </View>
          </View>
          <View style={[e.fila, { justifyContent: 'space-between' }]}>
            <Text style={[e.sub, completo && { color: c.verde, fontWeight: '800' }]}>{completo ? '¡Todo hecho! ' : ''}{hechas} de {total} series</Text>
            <Text style={[e.sub, { fontVariant: ['tabular-nums'] }]}>{mmss(Math.floor((ahora - a.inicio) / 1000))}</Text>
          </View>
          <Barra valor={hechas} max={total} alto={8} color={completo ? c.verde : undefined} etiqueta="Series hechas de este entreno" />
          {avisoVoz && p.voz ? (
            <View style={{ gap: 6 }}>
              <Aviso tipo={avisoVoz.fallo ? 'error' : 'info'} texto={textoVoz(avisoVoz.fallo, grabada)} />
              <View style={[e.fila, { justifyContent: 'flex-end', flexWrap: 'wrap' }]}>
                {grabada ? (
                  <>
                    {hayVozDelMovil() ? <Pildora chica tipo="neutro" texto="Voz del móvil" onPress={() => cambiarVoz('sistema')} /> : null}
                    <Pildora chica tipo="neutro" texto="Repetir" etiqueta="Repetir la prueba de voz" onPress={probarVoz} />
                    <Pildora chica tipo="neutro" texto="Vale" etiqueta="Cerrar el aviso de la voz" onPress={() => setAvisoVoz(null)} />
                  </>
                ) : (
                  <>
                    <Pildora chica texto={avisoVoz.fallo ? 'Usar la voz de FORJA' : 'No la oigo'} onPress={() => cambiarVoz('grabada')} />
                    <Pildora chica tipo="neutro" texto={avisoVoz.fallo ? 'Ahora no' : 'Sí, la oigo'} onPress={() => { if (!avisoVoz.fallo) ponerModoVoz('sistema'); setAvisoVoz(null); }} />
                  </>
                )}
              </View>
            </View>
          ) : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={e.pagina} keyboardShouldPersistTaps="handled">
        {a.descarga ? (
          <Tarjeta>
            <Text style={e.ejercicio}>{a.ligero ? 'Día ligero' : 'Semana de descarga'}</Text>
            <Text style={e.sub}>
              {a.ligero
                ? 'Hoy no estás al 100 %: una serie menos y cerca del 85 % de tu peso. Entrenar suave también suma, y no cuenta para bajar tus marcas.'
                : 'Una serie menos y cerca del 85 % de tu peso, para recuperarte y volver con más fuerza.'}
            </Text>
          </Tarjeta>
        ) : null}
        {hechas === 0 ? (
          <Tarjeta>
            <Text style={e.ejercicio}>Calentamiento</Text>
            <Text style={e.sub}>{calentamiento}</Text>
            <Text style={e.sub}>Al acabar cada serie toca su casilla: si no escribes nada, se apunta el peso y las repeticiones que ves en gris.</Text>
          </Tarjeta>
        ) : null}
        {a.ejercicios.map((x, i) => {
          const { u, sug } = previas[i];
          const objetivo = x.repsMax ? `${x.objetivo}–${x.repsMax}` : String(x.objetivo);
          return (
            <Tarjeta key={i} destacada={siguiente?.i === i}>
              <Text id={`ejercicio-${i}`} role="heading" {...({ 'aria-level': 2 } as object)} style={e.ejercicio}>{x.nombre}</Text>
              <View style={e.enlaces}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Cómo se hace ${x.nombre}`} style={e.enlace} onPress={() => setGuia(x.nombre)}>
                  <Text style={e.enlaceTexto}>Cómo se hace</Text>
                </Pressable>
                {esConBarra(x.nombre) ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Discos para ${x.nombre}`}
                    style={e.enlace}
                    onPress={() => {
                      const j = Math.max(0, pendiente(x));
                      setDiscos(aNumero(x.series[j]?.peso || referencia(x, j).peso));
                    }}
                  >
                    <Text style={e.enlaceTexto}>Discos</Text>
                  </Pressable>
                ) : null}
                {alternativas(x.nombre, p.perfil).length && !x.series.some((s) => s.hecha) ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Cambiar ${x.nombre}`} style={e.enlace} onPress={() => setCambiando(i)}>
                    <Text style={e.enlaceTexto}>Cambiar</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={e.sub}>
                {u.length
                  ? `Última vez: ${u.map((s) => `${formatoNum(s.peso)}×${formatoNum(s.reps)}`).join('  ')}`
                  : `Primera vez · objetivo ${objetivo} reps`}
              </Text>
              {!a.descarga && !p.prudente && sug?.sube ? <Text style={e.sube}>Hoy sube a {formatoNum(sug.peso)} kg</Text> : null}
              {!a.descarga && !p.prudente && sug?.reps ? <Text style={e.sube}>Hoy intenta {sug.reps} repeticiones</Text> : null}
              <View style={e.serie} aria-hidden>
                <Text style={[e.col, e.colN]}>#</Text>
                <Text style={[e.col, { flex: 1 }]}>kg</Text>
                <Text style={[e.col, { flex: 1 }]}>reps</Text>
                <Text style={[e.col, e.colCheck]}>hecha</Text>
              </View>
              {x.series.map((s, j) => {
                const ref = referencia(x, j);
                const toca = siguiente?.i === i && siguiente.j === j;
                return (
                  <View key={j} style={[e.serie, toca && { backgroundColor: c.acentoSuave }]}>
                    <Text style={[e.num, e.colN, s.hecha ? { color: c.verde } : toca && { color: c.oro }]}>{j + 1}</Text>
                    <Campo
                      accessibilityLabel={`${x.nombre}, serie ${j + 1}, kilos`}
                      style={[e.dato, s.hecha && e.datoHecho]}
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      placeholder={ref.peso}
                      value={s.peso}
                      onChangeText={(peso) => editarSerie(i, j, { peso })}
                    />
                    <Campo
                      accessibilityLabel={`${x.nombre}, serie ${j + 1}, repeticiones`}
                      style={[e.dato, s.hecha && e.datoHecho]}
                      keyboardType="number-pad"
                      selectTextOnFocus
                      placeholder={ref.reps}
                      value={s.reps}
                      onChangeText={(reps) => editarSerie(i, j, { reps })}
                    />
                    {/* El lector de pantalla dice «Press de banca, Serie 1 hecha»: el nombre del ejercicio y la etiqueta de la propia casilla. */}
                    <Pressable
                      id={`serie-${i}-${j}`}
                      accessibilityRole="checkbox"
                      aria-checked={s.hecha}
                      aria-labelledby={`ejercicio-${i} serie-${i}-${j}`}
                      accessibilityLabel={`Serie ${j + 1} hecha`}
                      onPress={() => marcar(i, j)}
                      style={({ pressed }) => [e.check, toca && { borderColor: c.oro, borderWidth: 3 }, s.hecha && e.checkHecho, pressed && { opacity: 0.6 }]}
                    >
                      {s.hecha ? <Text style={e.checkMarca}>✓</Text> : null}
                    </Pressable>
                  </View>
                );
              })}
              <View style={e.fila}>
                <View style={{ flex: 1 }}>
                  <Pildora chica tipo="neutro" texto="+ Serie" onPress={() => cambiarSeries(i, 1)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Pildora
                    chica
                    tipo="neutro"
                    texto="− Serie"
                    deshabilitado={x.series.length < 2 || x.series[x.series.length - 1].hecha}
                    onPress={() => cambiarSeries(i, -1)}
                  />
                </View>
              </View>
            </Tarjeta>
          );
        })}
        <Pildora tipo={completo ? 'oro' : 'neutro'} texto="Terminar entreno" onPress={() => setDialogo('terminar')} />
        <Pildora tipo="peligro" texto="Salir sin guardar" onPress={() => setDialogo('salir')} />
      </ScrollView>

      <View role="status" aria-live="polite">
        {recienTerminado && restante === null ? (
          <View style={[e.descanso, { backgroundColor: c.verde }]}>
            <Text style={e.fin}>¡A por la siguiente serie!</Text>
          </View>
        ) : null}
      </View>
      {restante !== null ? (
        <View style={e.descanso}>
          <View style={e.columna}>
            <View style={e.queda} aria-hidden>
              <View style={{ height: '100%', borderRadius: 999, backgroundColor: c.sobreOro, width: `${Math.max(0, Math.min(1, restante / Math.max(1, restante, duracion ?? p.descanso))) * 100}%` }} />
            </View>
            <View style={e.fila}>
              <Text role="timer" aria-label={mmss(Math.max(0, restante))} style={e.cuenta}>
                {[...mmss(Math.max(0, restante))].map((x, i) => (x === ':' ? x : <Text key={i} style={e.cuentaCifra}>{x}</Text>))}
              </Text>
              <View style={{ flex: 1 }}>
                <Text style={e.descansoTitulo}>Descanso</Text>
                {siguiente ? (
                  <Text style={e.descansoSub}>
                    Sigue: {siguiente.i === ultimo ? '' : `${siguiente.nombre}, `}serie {siguiente.j + 1} · {siguiente.kg > 0 ? `${formatoNum(siguiente.kg)}\u00a0kg\u00a0×\u00a0${siguiente.reps}` : `${siguiente.reps}\u00a0reps`}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={e.fila}>
              <Pressable accessibilityRole="button" accessibilityLabel="Quitar 15 segundos" style={e.ajuste} onPress={() => sumarDescanso(-15)}>
                <Text style={e.ajusteTexto}>−15 s</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Añadir 15 segundos" style={e.ajuste} onPress={() => sumarDescanso(15)}>
                <Text style={e.ajusteTexto}>+15 s</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Saltar descanso" style={e.ajuste} onPress={() => p.onCambio({ ...a, finDescanso: null })}>
                <Text style={e.ajusteTexto}>Saltar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {guia ? <FichaEjercicio nombre={guia} onCerrar={() => setGuia(null)} /> : null}
      {cambiando !== null ? (
        <Dialogo titulo="Cambiar por" mensaje="Solo para este entreno: tu rutina no cambia." si="Cancelar" tipoSi="neutro" onSi={() => setCambiando(null)}>
          <View style={{ gap: 8 }}>
            {alternativas(a.ejercicios[cambiando].nombre, p.perfil).map((n) => (
              <Pildora key={n} chica tipo="neutro" texto={n} onPress={() => cambiarEjercicio(cambiando, n)} />
            ))}
          </View>
        </Dialogo>
      ) : null}
      {dialogo === 'terminar' ? (
        hechas === 0 ? (
          <Dialogo
            titulo="No has marcado ninguna serie"
            mensaje="Toca la casilla de cada serie que hagas. Si te vas ahora no se guarda nada."
            si="Seguir entrenando"
            onSi={() => setDialogo(null)}
          />
        ) : (
          <Dialogo
            titulo="¿Terminar el entreno?"
            mensaje={hechas < total ? `Series marcadas que se guardan: ${hechas}. Sin marcar, que no se guardan: ${total - hechas}.` : 'Has completado todas las series.'}
            si="Terminar y guardar"
            no="Seguir entrenando"
            onSi={() => {
              setDialogo(null);
              p.onTerminar();
            }}
            onNo={() => setDialogo(null)}
          />
        )
      ) : null}
      {discos !== null ? <Discos peso={discos} onCerrar={() => setDiscos(null)} /> : null}
      {dialogo === 'salir' ? (
        <Dialogo
          titulo="¿Salir sin guardar?"
          mensaje="Se pierde todo lo apuntado en este entreno."
          si="Salir y perderlo"
          peligro
          no="Seguir entrenando"
          onSi={p.onDescartar}
          onNo={() => setDialogo(null)}
        />
      ) : null}
    </View>
  );
}

const e = StyleSheet.create({
  columna: { maxWidth: 688, width: '100%', alignSelf: 'center', gap: 8 },
  vozTexto: { color: c.texto, fontSize: tam(15), fontWeight: '800' },
  voz: { minWidth: 44, height: 44, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: c.campo },
  cabecera: { padding: 16, paddingTop: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.borde },
  titulo: { ...rotulo(36), color: c.texto },
  sub: { color: c.suave, fontSize: tam(15), lineHeight: tam(21) },
  pagina: { padding: 16, gap: 14, paddingBottom: 40, maxWidth: 720, width: '100%', alignSelf: 'center' },
  ejercicio: { ...rotulo(28), color: c.texto },
  sube: { color: c.oro, fontSize: tam(15), fontWeight: '800' },
  enlaces: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, marginVertical: -8 },
  enlace: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingRight: 14 },
  enlaceTexto: { color: c.oro, fontSize: tam(15), fontWeight: '700' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // La fila sobresale un poco de la tarjeta para que el fondo de «ahora toca esta» respire sin robar sitio a los números.
  serie: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: -8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 14 },
  col: { color: c.suave, fontSize: tam(13), fontWeight: '700', textAlign: 'center' },
  colN: { width: 26, textAlign: 'center' },
  colCheck: { width: 56 },
  num: { ...rotulo(24), color: c.suave },
  dato: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 4, textAlign: 'center', ...rotulo(26), lineHeight: undefined },
  datoHecho: { backgroundColor: c.oscuro ? 'rgba(91,214,160,.14)' : 'rgba(20,122,78,.10)' },
  check: { width: 56, height: 48, borderRadius: 14, borderWidth: 2, borderColor: c.suave, alignItems: 'center', justifyContent: 'center' },
  checkHecho: { backgroundColor: c.verde, borderColor: c.verde },
  checkMarca: { color: c.oscuro ? '#07281A' : '#FFFFFF', fontSize: tam(22), fontWeight: '900' },
  descanso: { backgroundColor: c.oro, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  queda: { height: 6, borderRadius: 999, backgroundColor: 'rgba(0,0,0,.18)', overflow: 'hidden' },
  cuenta: { ...rotulo(60), color: c.sobreOro },
  cuentaCifra: { display: 'inline-block', width: Math.round(tam(60) * 0.5), textAlign: 'center' } as object, // el 1 es estrecho: con ancho fijo, la cuenta no baila
  descansoTitulo: { color: c.sobreOro, fontSize: tam(15), fontWeight: '900' },
  descansoSub: { color: c.sobreOro, fontSize: tam(14), lineHeight: tam(18), fontWeight: '600' },
  ajuste: { flex: 1, minHeight: 48, borderRadius: 999, backgroundColor: 'rgba(0,0,0,.14)', alignItems: 'center', justifyContent: 'center' },
  ajusteTexto: { color: c.sobreOro, fontSize: tam(16), fontWeight: '800' },
  fin: { ...rotulo(32), textAlign: 'center', paddingVertical: 14, color: c.oscuro ? '#07281A' : '#FFFFFF' },
});

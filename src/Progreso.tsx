// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
import { ReactNode, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { Sesion, formatoNum, historial, mismoEjercicio, nombresEjercicios, pesoMaximo } from './datos';
import { miles } from './Extras';
import { Dialogo, Encabezado, Pildora, Seccion, Tarjeta, Titulo, c, elegido, tam } from './ui';

const fecha = (t: number) => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' });

const contarSeries = (s: Sesion) => {
  const n = s.ejercicios.reduce((t, x) => t + x.series.length, 0);
  return `${n} ${n === 1 ? 'serie' : 'series'}`;
};
const kilosDe = (s: Sesion) => s.ejercicios.reduce((t, x) => t + x.series.reduce((k, y) => k + y.peso * y.reps, 0), 0);
const A_LA_VISTA = 5;

export function Grafica({ puntos, unidad = '' }: { puntos: { fecha: number; max: number }[]; unidad?: string }) {
  const [ancho, setAncho] = useState(0);
  const alto = 180;
  const margen = 14;
  const min = Math.min(...puntos.map((x) => x.max));
  const max = Math.max(...puntos.map((x) => x.max));
  const rango = max - min || 1;
  if (!puntos.length) return null;
  const xy = puntos.map((x, i) => ({
    x: puntos.length === 1 ? ancho / 2 : margen + (i * (ancho - margen * 2)) / (puntos.length - 1),
    y: max === min ? alto / 2 : alto - margen - ((x.max - min) * (alto - margen * 2)) / rango,
  }));
  return (
    <View onLayout={(ev) => setAncho(ev.nativeEvent.layout.width)} role="img" accessibilityLabel={`Gráfica: de ${formatoNum(puntos[0].max)} a ${formatoNum(puntos[puntos.length - 1].max)} ${unidad}`.trim()}>
      {ancho > 0 ? (
        <Svg width={ancho} height={alto}>
          {[margen, alto / 2, alto - margen].map((y) => (
            <Line key={y} x1={0} x2={ancho} y1={y} y2={y} stroke={c.borde} strokeWidth={1} />
          ))}
          {xy.length > 1 ? (
            <Polyline points={xy.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke={c.oro} strokeWidth={3} strokeLinejoin="round" />
          ) : null}
          {xy.map((q, i) => (
            <Circle key={i} cx={q.x} cy={q.y} r={i === xy.length - 1 ? 6 : 4} fill={c.oro} />
          ))}
        </Svg>
      ) : (
        <View style={{ height: alto }} />
      )}
      <View style={e.entre}>
        <Text style={e.sub}>{fecha(puntos[0].fecha)}</Text>
        <Text style={e.sub}>{fecha(puntos[puntos.length - 1].fecha)}</Text>
      </View>
    </View>
  );
}

// Un entreno pasado: se toca para ver lo que hiciste. Borrar está dentro, donde no se pulsa sin querer.
function Entrenado({ s, abierto, onAbrir, onBorrar }: { s: Sesion; abierto: boolean; onAbrir: () => void; onBorrar: () => void }) {
  const kilos = kilosDe(s);
  return (
    <Tarjeta>
      <Pressable accessibilityRole="button" aria-expanded={abierto} onPress={onAbrir} style={e.cabecera}>
        <View style={{ flex: 1 }}>
          <Text style={e.vacioTitulo}>{s.rutinaNombre}</Text>
          <Text style={e.sub}>
            {fecha(s.fecha)} · {s.minutos} min · {contarSeries(s)}{kilos > 0 ? ` · ${miles(Math.round(kilos))}\u00a0kg` : ''}{s.descarga ? ' · suave' : ''}
          </Text>
        </View>
        <Text style={[e.flecha, abierto && { transform: [{ rotate: '90deg' }] }]} aria-hidden>›</Text>
      </Pressable>
      {abierto ? (
        <>
          {s.ejercicios.map((x, i) => (
            <View key={i} style={e.hecho}>
              <Text style={e.hechoNombre}>{x.nombre}</Text>
              <Text style={e.sub}>{x.series.map((y) => (y.peso > 0 ? `${formatoNum(y.peso)}\u00a0kg\u00a0×\u00a0${formatoNum(y.reps)}` : `${formatoNum(y.reps)}\u00a0reps`)).join('  ·  ')}</Text>
            </View>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel={`Borrar entreno ${s.rutinaNombre}`} onPress={onBorrar} style={e.borrar}>
            <Text style={{ color: c.rojo, fontSize: tam(15), fontWeight: '700' }}>Borrar entreno</Text>
          </Pressable>
        </>
      ) : null}
    </Tarjeta>
  );
}

export function Progreso(p: { sesiones: Sesion[]; onBorrar: (id: string) => void; arriba?: ReactNode }) {
  // Solo ejercicios con algo que dibujar: lo hecho en días suaves o de descarga no cuenta para las marcas.
  const nombres = useMemo(() => nombresEjercicios(p.sesiones).filter((n) => historial(p.sesiones, n).length > 0), [p.sesiones]);
  const [marcado, setMarcado] = useState<string | null>(null);
  const [borrar, setBorrar] = useState<Sesion | null>(null);
  const [abierto, setAbierto] = useState<string | null>(p.sesiones[0]?.id ?? null); // el último entreno, ya abierto
  const [todos, setTodos] = useState(false);
  const actual = marcado && nombres.includes(marcado) ? marcado : nombres[0];

  if (!p.sesiones.length)
    return (
      <ScrollView contentContainerStyle={e.pagina}>
        <Titulo>Progreso</Titulo>
        {p.arriba}
        <Tarjeta>
          <Text style={e.vacioTitulo}>Aún no hay entrenos</Text>
          <Text style={e.sub}>Termina tu primera rutina y aquí verás cómo sube tu peso en cada ejercicio.</Text>
        </Tarjeta>
      </ScrollView>
    );

  const puntos = actual ? historial(p.sesiones, actual) : [];
  // Igual que `historial`: sin peso se comparan repeticiones, y los días de descarga no cuentan.
  const conPeso = p.sesiones.some((s) => !s.descarga && s.ejercicios.some((x) => mismoEjercicio(x.nombre, actual ?? '') && pesoMaximo(x.series) > 0));
  const ultimo = puntos.at(-1)?.max ?? 0;
  const cambio = ultimo - (puntos[0]?.max ?? 0);

  return (
    <ScrollView contentContainerStyle={e.pagina}>
      <Titulo>Progreso</Titulo>
      {p.arriba}
      <Seccion>Tus marcas</Seccion>
      {actual ? (
        <>
          {/* Todos los ejercicios a la vista (se reparten en varias filas): antes era un carrusel horizontal sin barra ni pista y los últimos quedaban ocultos. */}
          <View style={e.chips} accessibilityLabel="Ejercicios con historial">
            {nombres.map((n) => (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={n} {...elegido(n === actual)} onPress={() => setMarcado(n)} style={[e.chip, n === actual && { backgroundColor: c.oro }]}>
                <Text style={[e.chipTexto, n === actual && { color: c.sobreOro }]}>{n}</Text>
              </Pressable>
            ))}
          </View>
          <Tarjeta>
            <Encabezado nivel={3} estilo={e.vacioTitulo}>{actual}</Encabezado>
            <Text style={e.sub}>
              {conPeso ? 'Peso máximo por entreno (kg)' : 'Repeticiones máximas por entreno'}
            </Text>
            <Grafica puntos={puntos} unidad={conPeso ? 'kilos' : 'repeticiones'} />
            <View style={e.datos}>
              <Dato valor={formatoNum(Math.max(...puntos.map((x) => x.max)))} texto="Récord" />
              <Dato valor={formatoNum(ultimo)} texto="Último" />
              <Dato valor={`${cambio > 0 ? '+' : ''}${formatoNum(cambio)}`} texto="Desde el inicio" />
            </View>
          </Tarjeta>
        </>
      ) : (
        <Tarjeta>
          <Text style={e.vacioTitulo}>Aún no hay marcas que comparar</Text>
          <Text style={e.sub}>Hasta ahora solo hay días suaves o de descarga, y esos no cuentan para tus marcas. Con tu próximo entreno normal empieza la gráfica.</Text>
        </Tarjeta>
      )}
      <Seccion>Entrenos</Seccion>
      {(todos ? p.sesiones : p.sesiones.slice(0, A_LA_VISTA)).map((s) => (
        <Entrenado key={s.id} s={s} abierto={s.id === abierto} onAbrir={() => setAbierto(s.id === abierto ? null : s.id)} onBorrar={() => setBorrar(s)} />
      ))}
      {p.sesiones.length > A_LA_VISTA ? <Pildora chica tipo="neutro" texto={todos ? 'Ver solo los últimos' : `Ver todos (${p.sesiones.length})`} onPress={() => setTodos(!todos)} /> : null}
      {borrar ? (
        <Dialogo
          titulo="¿Borrar este entreno?"
          mensaje={`${borrar.rutinaNombre}, ${fecha(borrar.fecha)}. También desaparece de tu gráfica. No se puede deshacer.`}
          si="Borrar"
          peligro
          no="No, volver"
          onSi={() => {
            p.onBorrar(borrar.id);
            setBorrar(null);
          }}
          onNo={() => setBorrar(null)}
        />
      ) : null}
    </ScrollView>
  );
}

const Dato = ({ valor, texto }: { valor: string; texto: string }) => (
  <View style={{ flex: 1, alignItems: 'center' }}>
    <Text style={e.valor}>{valor}</Text>
    <Text style={[e.sub, { textAlign: 'center' }]}>{texto}</Text>
  </View>
);

const e = StyleSheet.create({
  pagina: { padding: 16, gap: 14, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  sub: { color: c.suave, fontSize: tam(14), lineHeight: tam(20) },
  vacioTitulo: { color: c.texto, fontSize: tam(17), fontWeight: '800' },
  entre: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: c.campo, borderRadius: 999, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center', maxWidth: '100%' },
  chipTexto: { color: c.texto, fontSize: tam(15), fontWeight: '700' },
  datos: { flexDirection: 'row', marginTop: 6 },
  valor: { color: c.oro, fontSize: tam(26), fontWeight: '900' },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  flecha: { color: c.oro, fontSize: tam(24), fontWeight: '900', width: 24, textAlign: 'center' },
  hecho: { gap: 2, borderTopWidth: 1, borderTopColor: c.borde, paddingTop: 10 },
  hechoNombre: { color: c.texto, fontSize: tam(15), fontWeight: '800' },
  borrar: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 16 },
});

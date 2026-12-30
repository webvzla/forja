// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Portada de Coach: qué toca hoy, con el botón de empezar a mano, y cómo va la semana. Todo sale de tu plan y de tus entrenos.
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Datos, Rutina, claveDia } from './datos';
import { NOMBRE_DIA, diaHoy, inicioSemana } from './reglas';
import { DIAS, minutosHabituales, queToca } from './semana';
import { rotulo } from './tema';
import { Encabezado, Pildora, Tarjeta, c, tam } from './ui';

export function Hoy({ d, onEmpezar, onSinGym }: { d: Datos; onEmpezar: (r: Rutina) => void; onSinGym?: () => void }) {
  const bajo = useWindowDimensions().height < 700; // sin sitio para la lista, manda el botón
  const hoy = diaHoy();
  const { plan, deHoy, hecha, siguiente, atrasada } = queToca(d, hoy);
  if (!plan.length) return null;
  const entrenados = new Set(d.sesiones.filter((s) => s.fecha >= inicioSemana()).map((s) => claveDia(s.fecha)));
  const entrenoHoy = entrenados.has(claveDia());
  const r = deHoy && !hecha ? deHoy : null;
  const min = r ? minutosHabituales(d, r) : null;
  const lunes = new Date(inicioSemana());
  const semana = NOMBRE_DIA.map((nombre, i) => ({
    nombre,
    hecho: entrenados.has(claveDia(new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i).getTime())),
    toca: plan.some((x) => x.dia === i),
    hoy: i === hoy,
  }));
  const hechos = semana.filter((x) => x.hecho).length;

  return (
    <Tarjeta>
      <View>
        {r ? <Text style={e.sub}>Hoy toca</Text> : null}
        <Encabezado estilo={e.titulo}>{r ? r.nombre : entrenoHoy ? 'Entreno hecho' : hecha ? 'Este entreno ya está hecho' : 'Día de descanso'}</Encabezado>
      </View>
      {r ? (
        <>
          <Text style={e.sub}>
            {r.ejercicios.length} {r.ejercicios.length === 1 ? 'ejercicio' : 'ejercicios'}{min ? `, unos ${min} min` : ''}.{bajo ? '' : ` ${r.ejercicios.slice(0, 3).map((x) => x.nombre).join(', ')}${r.ejercicios.length > 3 ? '…' : ''}`}
          </Text>
          <Pildora texto="Empezar" onPress={() => onEmpezar(r)} />
          {onSinGym ? <Pildora chica tipo="neutro" texto="🏠 Hoy no tengo gym" onPress={onSinGym} /> : null}
        </>
      ) : (
        <>
          <Text style={e.sub}>
            {entrenoHoy || hecha ? 'Buen trabajo. ' : 'Recuperar también es entrenar. '}
            {atrasada ? `Te queda pendiente ${atrasada.nombre} (${DIAS[atrasada.dia ?? 0]}).` : siguiente ? `Lo siguiente: ${siguiente.nombre}, el ${DIAS[siguiente.dia ?? 0]}.` : ''}
          </Text>
          {atrasada && !entrenoHoy ? <Pildora chica texto={`Hacer hoy ${atrasada.nombre}`} onPress={() => onEmpezar(atrasada)} /> : null}
        </>
      )}
      {/* Un disco por día: alto si toca entrenar, bajo si toca descansar, y con color si ya has entrenado. */}
      <View style={e.semana} role="img" accessibilityLabel={`Esta semana has entrenado ${hechos} de ${plan.length} días`}>
        {semana.map((x) => (
          <View key={x.nombre} style={e.dia}>
            <View style={[e.disco, (x.toca || x.hecho) && { height: 40 }, x.hecho && { backgroundColor: c.oro }]}>{x.hecho ? <Text style={e.marca}>✓</Text> : null}</View>
            <Text style={[e.diaTexto, x.hoy && { color: c.oro, fontWeight: '900' }]}>{x.nombre}</Text>
          </View>
        ))}
      </View>
    </Tarjeta>
  );
}

const e = StyleSheet.create({
  titulo: { ...rotulo(44), color: c.texto },
  sub: { color: c.suave, fontSize: tam(15), lineHeight: tam(21) },
  semana: { flexDirection: 'row', gap: 6, marginTop: 8, alignItems: 'flex-end' },
  dia: { alignItems: 'center', gap: 6, flex: 1 },
  disco: { width: '100%', height: 12, borderRadius: 5, backgroundColor: c.campo, alignItems: 'center', justifyContent: 'center' },
  marca: { color: c.sobreOro, fontSize: 16, fontWeight: '900' },
  diaTexto: { color: c.suave, fontSize: Math.min(tam(13), 14), fontWeight: '700' },
});

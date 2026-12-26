// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Portada de Coach: qué toca hoy, con el botón de empezar a mano, y cómo va la semana. Todo sale de tu plan y de tus entrenos.
import { StyleSheet, Text, View } from 'react-native';

import { Datos, Rutina, claveDia } from './datos';
import { NOMBRE_DIA, diaHoy, inicioSemana } from './reglas';
import { minutosHabituales, queToca } from './semana';
import { Encabezado, Pildora, Tarjeta, c, tam } from './ui';

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

export function Hoy({ d, onEmpezar, onSinGym }: { d: Datos; onEmpezar: (r: Rutina) => void; onSinGym?: () => void }) {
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
    <Tarjeta destacada={!!r}>
      <Text style={e.antetitulo}>Hoy · {DIAS[hoy]}</Text>
      <Encabezado estilo={e.titulo}>{r ? r.nombre : entrenoHoy ? 'Entreno hecho ✓' : hecha ? 'Este entreno ya está hecho ✓' : 'Día de descanso'}</Encabezado>
      {r ? (
        <>
          <Text style={e.sub}>
            {r.ejercicios.length} ejercicios{min ? ` · unos ${min} min` : ''} · {r.ejercicios.slice(0, 3).map((x) => x.nombre).join(', ')}{r.ejercicios.length > 3 ? '…' : ''}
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
      <View style={e.semana} accessible accessibilityLabel={`Esta semana has entrenado ${hechos} de ${plan.length} días`}>
        {semana.map((x) => (
          <View key={x.nombre} style={e.dia}>
            <View style={[e.punto, x.toca && { borderColor: c.nivel2 }, x.hecho && { backgroundColor: c.oro, borderColor: c.oro }, x.hoy && !x.hecho && { borderColor: c.oro }]}>
              {x.hecho ? <Text style={e.marca}>✓</Text> : x.toca ? <View style={e.pendiente} /> : null}
            </View>
            <Text style={[e.diaTexto, x.hoy && { color: c.oro }]}>{x.nombre}</Text>
          </View>
        ))}
      </View>
    </Tarjeta>
  );
}

const e = StyleSheet.create({
  antetitulo: { color: c.oro, fontSize: tam(13), fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1.2 },
  titulo: { color: c.texto, fontSize: tam(27), lineHeight: tam(32), fontWeight: '900', letterSpacing: -0.4 },
  sub: { color: c.suave, fontSize: tam(15), lineHeight: tam(21) },
  semana: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  dia: { alignItems: 'center', gap: 5, flex: 1 },
  punto: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: 'transparent', backgroundColor: c.campo, alignItems: 'center', justifyContent: 'center' },
  pendiente: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.suave },
  marca: { color: c.sobreOro, fontSize: 15, fontWeight: '900' },
  diaTexto: { color: c.suave, fontSize: tam(12), fontWeight: '700' },
});

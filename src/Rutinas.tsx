// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { avisar } from './Avisos';
import { useAtras } from './atras';
import { EJERCICIOS } from './biblioteca';
import { Datos, Ejercicio, Rutina, mismoEjercicio, nombresEjercicios, nuevoId } from './datos';
import { EntradaDificultad } from './Dificultad';
import { DIAS, queToca } from './semana';
import { Campo, Dialogo, Encabezado, Pildora, Tarjeta, Titulo, c, rotulo, tam } from './ui';

// La rutina que se está editando vive fuera de la pantalla: al cambiar de pestaña no se pierde, y al volver sigue abierta.
// `mias` son las rutinas que había al abrirla: si luego no queda ninguna, ha entrado otra cuenta y el borrador no es suyo.
type Borrador = { r: Rutina; inicial: Rutina; mias: string[] };
let borrador: Borrador | null = null;
const oyentes = new Set<() => void>();
const ponerBorrador = (b: Borrador | null) => {
  borrador = b;
  oyentes.forEach((f) => f());
};
const editarBorrador = (f: (r: Rutina) => Rutina) => borrador && ponerBorrador({ ...borrador, r: f(borrador.r) });
export const olvidarBorradorRutina = () => ponerBorrador(null);
const useBorrador = () =>
  useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    () => borrador,
    () => borrador,
  );

// ---------- Sugerencias al escribir un ejercicio ----------
const llano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// «press banca» encuentra «Press de banca»: basta con que cada palabra escrita empiece alguna palabra del nombre.
function sugerencias(escrito: string, nombres: string[], usados: string[]) {
  const palabras = llano(escrito).split(/\s+/).filter(Boolean);
  if (llano(escrito).length < 2) return [];
  return nombres
    .filter((n) => !usados.some((u) => mismoEjercicio(u, n)))
    .filter((n) => {
      const suyas = llano(n).split(/[\s()/-]+/);
      return palabras.every((x) => suyas.some((y) => y.startsWith(x)));
    })
    .sort((x, y) => Number(llano(y).startsWith(palabras[0])) - Number(llano(x).startsWith(palabras[0])) || x.length - y.length)
    .slice(0, 5);
}

export function Rutinas(p: {
  d: Datos;
  onActualizar: (f: (d: Datos) => Datos) => void;
  rutinas: Rutina[];
  onEmpezar: (r: Rutina) => void;
  onGuardar: (r: Rutina) => void;
  onBorrar: (id: string) => void;
}) {
  const b = useBorrador();
  const editar = (r: Rutina) => ponerBorrador({ r, inicial: r, mias: p.rutinas.map((x) => x.id) });
  // Los ejercicios que ya has hecho y los de FORJA Academy: con el mismo nombre se conservan la ficha, el historial y los pesos.
  const conocidos = useMemo(() => {
    const deAcademy = Object.keys(EJERCICIOS);
    return [...deAcademy, ...nombresEjercicios(p.d.sesiones).filter((n) => !deAcademy.some((x) => mismoEjercicio(x, n)))];
  }, [p.d.sesiones]);

  if (b && (!b.mias.length || p.rutinas.some((r) => b.mias.includes(r.id))))
    return (
      <Editor
        r={b.r}
        conocidos={conocidos}
        existe={p.rutinas.some((r) => r.id === b.r.id)}
        onCerrar={() => {
          ponerBorrador(null);
          if (b.r !== b.inicial) avisar('Cambios descartados', () => (!borrador || borrador.r === borrador.inicial) && ponerBorrador(b));
        }}
        onGuardar={(r) => {
          p.onGuardar(r);
          ponerBorrador(null);
          avisar(`Rutina guardada: ${r.nombre}`);
        }}
        onBorrar={() => {
          p.onBorrar(b.r.id);
          ponerBorrador(null);
        }}
      />
    );

  const { deHoy, hecha } = queToca(p.d);
  return (
    <ScrollView contentContainerStyle={e.pagina}>
      <Titulo>Mis rutinas</Titulo>
      <EntradaDificultad d={p.d} onActualizar={p.onActualizar} />
      {p.rutinas.map((r) => (
        <Tarjeta key={r.id}>
          <Encabezado estilo={e.nombre}>{r.nombre}</Encabezado>
          {r.deCoach ? (
            <Text style={[e.plan, r === deHoy && !hecha && { color: c.oro }]}>
              {r === deHoy && !hecha ? 'Toca hoy' : `Plan del coach${r.dia === undefined ? '' : `, ${DIAS[r.dia]}`}`}{r.personalizada ? ', editada por ti (no se toca)' : ''}
            </Text>
          ) : null}
          <Text style={e.detalle}>{r.ejercicios.map((x) => x.nombre).join(', ')}</Text>
          <View style={e.fila}>
            <View style={{ flex: 1 }}>
              <Pildora texto="Empezar" tipo={r === deHoy && !hecha ? 'oro' : 'neutro'} onPress={() => p.onEmpezar(r)} />
            </View>
            <Pildora texto="Editar" tipo="neutro" onPress={() => editar(r)} />
          </View>
        </Tarjeta>
      ))}
      {p.rutinas.length ? null : <Text style={e.detalle}>Aún no tienes rutinas. Crea la tuya aquí o haz tu plan en Coach.</Text>}
      <Pildora
        texto="+ Nueva rutina"
        tipo="neutro"
        onPress={() =>
          editar({
            id: nuevoId(),
            nombre: '',
            ejercicios: [{ id: nuevoId(), nombre: '', series: 3, reps: 10 }],
          })
        }
      />
    </ScrollView>
  );
}

function Editor(p: {
  r: Rutina;
  conocidos: string[];
  existe: boolean;
  onCerrar: () => void;
  onGuardar: (r: Rutina) => void;
  onBorrar: () => void;
}) {
  const { r } = p;
  const [confirmar, setConfirmar] = useState(false);
  const [escribiendo, setEscribiendo] = useState<string | null>(null); // el ejercicio cuyo nombre se está escribiendo
  useAtras(p.onCerrar);
  const validos = r.ejercicios.filter((x) => x.nombre.trim());
  const listo = r.nombre.trim() && validos.length > 0;

  const cambiar = (id: string, cambio: object) =>
    editarBorrador((x) => ({ ...x, ejercicios: x.ejercicios.map((y) => (y.id === id ? { ...y, ...cambio } : y)) }));
  const quitar = (x: Ejercicio, i: number) => {
    editarBorrador((y) => ({ ...y, ejercicios: y.ejercicios.filter((z) => z.id !== x.id) }));
    if (x.nombre.trim())
      avisar(`Quitado: ${x.nombre.trim()}`, () =>
        editarBorrador((y) => (y.id !== r.id || y.ejercicios.some((z) => z.id === x.id) ? y : { ...y, ejercicios: [...y.ejercicios.slice(0, i), x, ...y.ejercicios.slice(i)] })),
      );
  };
  const entero = (t: string) => Math.min(99, parseInt(t.replace(/\D/g, ''), 10) || 0);

  return (
    <ScrollView contentContainerStyle={e.pagina} keyboardShouldPersistTaps="handled">
      <Titulo>{p.existe ? 'Editar rutina' : 'Nueva rutina'}</Titulo>
      <Campo
        accessibilityLabel="Nombre de la rutina"
        placeholder="Nombre (ej. Pierna)"
        value={r.nombre}
        onChangeText={(nombre) => editarBorrador((x) => ({ ...x, nombre }))}
      />
      {r.ejercicios.map((x, i) => {
        const cual = x.nombre.trim() || `ejercicio ${i + 1}`;
        const conocido = p.conocidos.some((n) => mismoEjercicio(n, x.nombre));
        const ideas = escribiendo === x.id && !conocido ? sugerencias(x.nombre, p.conocidos, r.ejercicios.filter((y) => y.id !== x.id).map((y) => y.nombre)) : [];
        return (
          <Tarjeta key={x.id}>
            <View style={e.fila}>
              <Campo
                accessibilityLabel="Nombre del ejercicio"
                style={{ flex: 1 }}
                placeholder="Ejercicio"
                autoCorrect={false}
                value={x.nombre}
                onFocus={() => setEscribiendo(x.id)}
                onChangeText={(nombre) => {
                  setEscribiendo(x.id);
                  cambiar(x.id, { nombre });
                }}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${x.nombre || 'ejercicio'}`} style={e.quitar} onPress={() => quitar(x, i)}>
                <Text style={{ color: c.rojo, fontSize: tam(22), fontWeight: '800' }}>×</Text>
              </Pressable>
            </View>
            {ideas.length ? (
              <View style={e.ideas} accessibilityLabel="Sugerencias de ejercicios">
                {ideas.map((n) => (
                  <Pressable
                    key={n}
                    accessibilityRole="button"
                    accessibilityLabel={`Usar ${n}`}
                    style={({ pressed }) => [e.idea, pressed && { opacity: 0.6 }]}
                    onPress={() => {
                      cambiar(x.id, { nombre: n });
                      setEscribiendo(null);
                    }}
                  >
                    <Text style={e.ideaTexto}>{n}</Text>
                  </Pressable>
                ))}
              </View>
            ) : escribiendo === x.id && !conocido && x.nombre.trim().length > 3 ? (
              <Text style={e.detalle}>No está en FORJA Academy. Puedes guardarlo igual, pero sin la ficha «Cómo se hace».</Text>
            ) : null}
            <View style={e.numeros}>
              <View style={e.fila}>
                <Text style={e.etiqueta}>Series</Text>
                <Campo
                  accessibilityLabel={`Series de ${cual}`}
                  style={e.numero}
                  keyboardType="number-pad"
                  selectTextOnFocus
                  value={x.series ? String(x.series) : ''}
                  onChangeText={(t) => cambiar(x.id, { series: entero(t) })}
                />
              </View>
              <View style={e.fila}>
                <Text style={e.etiqueta}>Reps</Text>
                <Campo
                  accessibilityLabel={`Repeticiones de ${cual}`}
                  style={e.numero}
                  keyboardType="number-pad"
                  selectTextOnFocus
                  value={x.reps ? String(x.reps) : ''}
                  onChangeText={(t) => cambiar(x.id, { reps: entero(t) })}
                />
                {x.repsMax && x.repsMax > x.reps ? <Text style={e.etiqueta}>a {x.repsMax}</Text> : null}
              </View>
            </View>
          </Tarjeta>
        );
      })}
      <Pildora
        texto="+ Añadir ejercicio"
        tipo="neutro"
        onPress={() =>
          editarBorrador((x) => ({ ...x, ejercicios: [...x.ejercicios, { id: nuevoId(), nombre: '', series: 3, reps: 10 }] }))
        }
      />
      <Pildora
        texto="Guardar"
        deshabilitado={!listo}
        onPress={() =>
          p.onGuardar({
            ...r,
            nombre: r.nombre.trim(),
            ejercicios: validos.map((x) => ({
              ...x,
              nombre: x.nombre.trim(),
              series: x.series || 1,
              reps: x.reps || 1,
              // El tope no puede quedar por debajo del mínimo («10 a 8»). Se mira al guardar, no con cada tecla.
              ...(x.repsMax !== undefined && x.repsMax < x.reps ? { repsMax: x.reps } : {}),
            })),
          })
        }
      />
      <Pildora texto="Cancelar" tipo="neutro" onPress={p.onCerrar} />
      {p.existe ? <Pildora texto="Borrar rutina" tipo="peligro" onPress={() => setConfirmar(true)} /> : null}
      {confirmar ? (
        <Dialogo
          titulo="¿Borrar esta rutina?"
          mensaje="Tu historial de entrenos se conserva."
          si="Borrar"
          peligro
          no="No, volver"
          onSi={p.onBorrar}
          onNo={() => setConfirmar(false)}
        />
      ) : null}
    </ScrollView>
  );
}

const e = StyleSheet.create({
  pagina: { padding: 16, gap: 14, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  nombre: { ...rotulo(34), color: c.texto },
  plan: { color: c.texto, fontSize: tam(15), fontWeight: '700' },
  detalle: { color: c.suave, fontSize: tam(15), lineHeight: tam(21) },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  idea: { minHeight: 44, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.acentoSuave, borderWidth: 1, borderColor: c.oro },
  ideaTexto: { color: c.texto, fontSize: tam(15), fontWeight: '700' },
  etiqueta: { color: c.suave, fontSize: tam(15) },
  numero: { width: 62, textAlign: 'center' },
  quitar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
import { ComponentRef, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { avisar } from './Avisos';
import { Comida as ItemComida, Datos, aCantidad, aNumero, claveDia, nuevoId, formatoNum } from './datos';
import { metaAgua as aguaDelDia } from './dia';
import { ALIMENTOS } from './reglas';
import { Despensa, Menu, Recetas, aplicar, useRecordado } from './Cocina';
import { Barra, Campo, Encabezado, Pildora, Seccion, Tarjeta, Titulo, c, rotulo, tam } from './ui';
import { FotoPlato } from './IA';
import { metaDia, textoMetaDia } from './calculos';
import { iaActiva } from './nube';

type Vista = 'hoy' | 'despensa' | 'recetas' | 'menu';

export function Comida({ datos, onActualizar }: {
  datos: Datos;
  onCambio?: (dia: string, items: ItemComida[]) => void; // ya no hace falta: todo pasa por `onActualizar`, que parte de lo último guardado
  onActualizar: (f: (d: Datos) => Datos) => void;
}) {
  const [vista, setVista] = useRecordado<Vista>('comida.vista', 'hoy');
  const opciones: [Vista, string][] = [['hoy', 'Hoy'], ['despensa', 'Despensa'], ['recetas', 'Recetas'], ['menu', 'Menú']];
  return (
    <View style={{ flex: 1 }}>
      <View style={e.segmento} role="tablist" aria-label="Secciones de comida">
        {opciones.map(([v, texto]) => (
          <Pressable
            key={v}
            accessibilityRole="tab"
            aria-selected={v === vista}
            onPress={() => setVista(v)}
            style={[e.opcion, v === vista && { backgroundColor: c.campo }]}
          >
            <Text style={[e.opcionTexto, v === vista && { color: c.oro }]}>{texto}</Text>
          </Pressable>
        ))}
      </View>
      {vista === 'hoy' ? (
        <Hoy datos={datos} onActualizar={onActualizar} />
      ) : vista === 'despensa' ? (
        <Despensa datos={datos} onActualizar={onActualizar} />
      ) : vista === 'recetas' ? (
        <Recetas datos={datos} onActualizar={onActualizar} onVolverAlMenu={() => setVista('menu')} />
      ) : (
        <Menu datos={datos} onActualizar={onActualizar} onCocinar={() => setVista('recetas')} />
      )}
    </View>
  );
}

// El mediodía de un día guardado como AAAA-MM-DD (a mediodía, los cambios de hora no lo mueven de fecha).
function fechaDe(dia: string) {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(a, m - 1, d, 12);
}
function masDias(dia: string, n: number) {
  const f = fechaDe(dia);
  f.setDate(f.getDate() + n);
  return claveDia(f.getTime());
}

function Hoy(p: { datos: Datos; onActualizar: (f: (d: Datos) => Datos) => void }) {
  const [nombre, setNombre] = useRecordado('hoy.nombre', '');
  const [proteina, setProteina] = useRecordado('hoy.proteina', '');
  const [kcal, setKcal] = useRecordado('hoy.kcal', '');
  const [elegido, setElegido] = useState<string | null>(null); // un día anterior; `null` = hoy, sea el que sea en cada momento
  const [todas, setTodas] = useState(false);
  const d = p.datos;
  // App.tsx vuelve a dibujar al cambiar de día o al volver a la app; al pulsar se mira otra vez (`diaAhora`), por si pasa la medianoche.
  const hoy = claveDia();
  const dia = elegido ?? hoy;
  const diaAhora = () => elegido ?? claveDia();
  const esHoy = dia === hoy;
  const fecha = fechaDe(dia);
  const items = d.comida[dia] ?? [];
  const meta = metaDia(d, fecha.getTime());
  const totalP = items.reduce((n, x) => n + x.proteina, 0);
  const totalK = items.reduce((n, x) => n + x.kcal, 0);
  const faltan = meta ? meta.proteina - totalP : 0;
  const agua = d.agua[dia] ?? 0;
  const metaAgua = aguaDelDia(d);

  const semana = Array.from({ length: 7 }, (_, k) => d.comida[masDias(hoy, -k)] ?? []).filter((x) => x.length);
  const mediaP = semana.length ? semana.reduce((n, x) => n + x.reduce((t, y) => t + y.proteina, 0), 0) / semana.length : 0;
  const mediaK = semana.length ? semana.reduce((n, x) => n + x.reduce((t, y) => t + y.kcal, 0), 0) / semana.length : 0;
  const cumplidos = meta ? semana.filter((x) => x.reduce((t, y) => t + y.proteina, 0) >= meta.proteina).length : 0;

  // La lista de lo comido está encima de los botones de añadir: al crecer, los empujaría y el dedo caería en otro. Se corrige la
  // altura para que lo que acabas de tocar siga en su sitio.
  const pantalla = useRef<ComponentRef<typeof ScrollView>>(null);
  const formularios = useRef<ComponentRef<typeof View>>(null);
  const estaba = useRef<number | null>(null);
  const altura = () => (Platform.OS === 'web' && formularios.current ? (formularios.current as unknown as HTMLElement).getBoundingClientRect().top : null);
  useLayoutEffect(() => {
    const antes = estaba.current;
    const ahora = antes === null ? null : altura();
    estaba.current = null;
    if (antes !== null && ahora !== null) (pantalla.current as unknown as HTMLElement).scrollTop += ahora - antes;
  }, [d.comida]);

  // Apunta algo en el día que se está viendo y dice qué ha apuntado, porque los totales pueden quedar fuera de la vista.
  const apuntar = (x: Omit<ItemComida, 'id'>, cambio: (y: Datos) => Datos = (y) => y) => {
    const cuando = diaAhora();
    const id = nuevoId();
    estaba.current = altura();
    const deshacer = aplicar(p.onActualizar, (y) => cambio({ ...y, comida: { ...y.comida, [cuando]: [{ ...x, id }, ...(y.comida[cuando] ?? [])] } }));
    const donde = cuando === claveDia() ? '' : ` al ${fechaDe(cuando).toLocaleDateString('es', { weekday: 'long', day: 'numeric' }).replace(',', '')}`;
    avisar(`Añadido${donde}: ${x.nombre} · ${x.proteina > 0 ? `${formatoNum(x.proteina)} g de proteína` : `${formatoNum(x.kcal)} kcal`}`, deshacer);
  };
  const quitar = (x: ItemComida) =>
    avisar(`Quitado: ${x.nombre}`, aplicar(p.onActualizar, (y) => ({ ...y, comida: { ...y.comida, [dia]: (y.comida[dia] ?? []).filter((z) => z.id !== x.id) } })));
  const cambiarAgua = (ml: number) => {
    const cuando = diaAhora();
    p.onActualizar((x) => ({ ...x, agua: { ...x.agua, [cuando]: Math.max(0, (x.agua[cuando] ?? 0) + ml) } }));
  };
  const valido = aNumero(proteina) > 0 || aCantidad(kcal) > 0;
  const cortada = items.length > 5 && !todas;

  return (
    <ScrollView ref={pantalla} style={e.sinAnclaje} contentContainerStyle={e.pagina} keyboardShouldPersistTaps="handled">
      <Titulo>{esHoy ? 'Comida de hoy' : fecha.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' })}</Titulo>
      <View style={e.entre}>
        <Pildora chica tipo="neutro" texto="‹ Día anterior" onPress={() => setElegido(masDias(dia, -1))} />
        {!esHoy ? <Pildora chica tipo="neutro" texto="Día siguiente ›" onPress={() => setElegido(masDias(dia, 1) < claveDia() ? masDias(dia, 1) : null)} /> : null}
      </View>

      <Tarjeta>
        <View style={e.entre}>
          <Text style={e.rotulo}>Proteína</Text>
          <Text style={e.de}><Text style={[e.cifra, { color: c.proteina }]}>{Math.round(totalP)}</Text>{meta ? ` / ${meta.proteina}` : ''} g</Text>
        </View>
        <Barra etiqueta="Progreso de proteína" valor={totalP} max={meta?.proteina ?? 0} alto={14} color={c.proteina} />
        <View style={e.entre}>
          <Text style={e.rotulo}>Calorías</Text>
          <Text style={e.de}><Text style={e.cifra}>{Math.round(totalK)}</Text>{meta ? ` / ${meta.kcal}` : ''} kcal</Text>
        </View>
        <Barra etiqueta="Progreso de calorías" valor={totalK} max={meta?.kcal ?? 0} alto={14} color={c.texto} />
        {meta ? <Text style={{ color: c.texto, fontSize: tam(15), lineHeight: tam(21) }}>{meta.tipo === 'descanso' ? '😴 ' : meta.tipo === 'pierna' ? '🦵 ' : '💪 '}{textoMetaDia(meta)}</Text> : null}
        <Text style={e.sub}>
          {!meta
            ? 'Completa tu perfil en Coach para ver tus metas.'
            : faltan > 0
              ? `Te faltan ${Math.round(faltan)} g: son unos ${Math.round((faltan / 31) * 100)} g de pollo.`
              : '¡Meta de proteína cumplida!'}
        </Text>
        {semana.length ? (
          <Text style={e.sub}>
            Últimos 7 días: media de {Math.round(mediaP)} g y {Math.round(mediaK)} kcal.{meta ? ` Meta de proteína cumplida ${cumplidos} de ${semana.length} días.` : ''}
          </Text>
        ) : null}
      </Tarjeta>

      {items.length ? (
        <Tarjeta>
          <Encabezado estilo={e.titulo}>{esHoy ? 'Hoy has comido' : 'Ese día comiste'}</Encabezado>
          <View>
            {(cortada ? items.slice(0, 4) : items).map((x) => (
              <View key={x.id} style={e.comido}>
                <View style={{ flex: 1 }}>
                  <Text style={e.alimentoNombre}>{x.nombre}</Text>
                  <Text style={e.sub}>{Math.round(x.proteina)} g · {Math.round(x.kcal)} kcal</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${x.nombre}`} style={e.quitar} onPress={() => quitar(x)}>
                  <Text style={{ color: c.rojo, fontSize: tam(22), fontWeight: '800' }}>×</Text>
                </Pressable>
              </View>
            ))}
          </View>
          {items.length > 5 ? <Pildora chica tipo="neutro" texto={cortada ? `Ver todo (${items.length})` : 'Ver menos'} onPress={() => setTodas(!todas)} /> : null}
        </Tarjeta>
      ) : null}

      <Tarjeta>
        <View style={e.entre}>
          <Text style={e.rotulo}>Agua</Text>
          <Text aria-live="polite" style={e.de}><Text style={[e.cifra, { color: c.agua }]}>{formatoNum(agua / 1000)}</Text> / {formatoNum(metaAgua / 1000)} l</Text>
        </View>
        <Barra etiqueta="Progreso de agua" valor={agua} max={metaAgua} alto={14} color={c.agua} />
        <View style={e.fila}>
          <View style={{ flexGrow: 1 }}><Pildora chica tipo="neutro" texto="+ 250 ml" onPress={() => cambiarAgua(250)} /></View>
          <View style={{ flexGrow: 1 }}><Pildora chica tipo="neutro" texto="+ 500 ml" onPress={() => cambiarAgua(500)} /></View>
          <Pildora chica tipo="neutro" texto="− 250" deshabilitado={agua <= 0} onPress={() => cambiarAgua(-250)} />
        </View>
      </Tarjeta>

      {iaActiva && Platform.OS === 'web' ? <FotoPlato onAnadir={(x) => apuntar(x)} /> : null}

      {esHoy && d.sobras.length ? <Seccion>Sobras</Seccion> : null}
      {esHoy
        ? d.sobras.map((s) => (
            <View key={s.id} style={e.item}>
              <View style={{ flex: 1 }}>
                <Text style={e.alimentoNombre}>{s.titulo}</Text>
                <Text style={e.sub}>{s.raciones} {s.raciones === 1 ? 'ración' : 'raciones'} · {Math.round(s.proteina)} g · {Math.round(s.kcal)} kcal</Text>
                {(() => {
                  const dias = Math.floor((Date.now() - s.fecha) / 86400000);
                  return dias >= 4 ? (
                    <Text style={{ color: c.rojo, fontSize: tam(14), fontWeight: '700' }}>Hecho hace {dias} días: si no lo congelaste, mejor tíralo</Text>
                  ) : dias === 3 ? (
                    <Text style={{ color: c.oro, fontSize: tam(14), fontWeight: '700' }}>Hecho hace 3 días: cómelo hoy</Text>
                  ) : null;
                })()}
              </View>
              <Pildora
                chica
                texto="Comer"
                etiqueta={`Comer ${s.titulo}`}
                onPress={() =>
                  apuntar({ nombre: `${s.titulo} (sobras)`, proteina: s.proteina, kcal: s.kcal }, (x) => ({
                    ...x,
                    sobras: x.sobras.flatMap((y) => (y.id !== s.id ? [y] : y.raciones > 1 ? [{ ...y, raciones: y.raciones - 1 }] : [])),
                  }))
                }
              />
              <Pressable accessibilityRole="button" accessibilityLabel={`Tirar ${s.titulo}`} style={e.quitar} onPress={() => avisar(`Quitado de Sobras: ${s.titulo}`, aplicar(p.onActualizar, (x) => ({ ...x, sobras: x.sobras.filter((y) => y.id !== s.id) })))}>
                <Text style={{ color: c.rojo, fontSize: tam(22), fontWeight: '800' }}>×</Text>
              </Pressable>
            </View>
          ))
        : null}

      <View ref={formularios}><Seccion>Añadir rápido</Seccion></View>
      <View style={e.rejilla}>
        {ALIMENTOS.map((a) => (
          <Pressable
            key={a.nombre}
            accessibilityRole="button"
            accessibilityLabel={`Añadir ${a.nombre}`}
            onPress={() => apuntar(a)}
            style={({ pressed }) => [e.alimento, pressed && { opacity: 0.6 }]}
          >
            <Text style={e.alimentoNombre}>{a.nombre}</Text>
            <Text style={e.sub}>{a.proteina} g · {a.kcal} kcal</Text>
          </Pressable>
        ))}
      </View>
      <Text style={e.nota}>Valores aproximados.</Text>

      <Seccion>Otro alimento</Seccion>
      <Tarjeta>
        <Campo accessibilityLabel="Nombre del alimento" placeholder="Nombre (opcional)" value={nombre} onChangeText={setNombre} />
        <View style={e.fila}>
          <Campo accessibilityLabel="Gramos de proteína" style={e.dato} keyboardType="decimal-pad" placeholder="Proteína (g)" value={proteina} onChangeText={setProteina} />
          <Campo accessibilityLabel="Calorías" style={e.dato} keyboardType="number-pad" placeholder="Calorías" value={kcal} onChangeText={setKcal} />
        </View>
        <Pildora
          chica
          texto="Añadir"
          deshabilitado={!valido}
          onPress={() => {
            apuntar({ nombre: nombre.trim() || 'Otro alimento', proteina: aNumero(proteina), kcal: aCantidad(kcal) });
            setNombre('');
            setProteina('');
            setKcal('');
          }}
        />
      </Tarjeta>
    </ScrollView>
  );
}

const e = StyleSheet.create({
  // Cada pestaña ocupa lo que mide su texto y se reparte lo que sobra; con letra muy grande, la que no cabe baja de línea.
  segmento: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, paddingHorizontal: 12, paddingTop: 10, maxWidth: 720, width: '100%', alignSelf: 'center' },
  opcion: { flexGrow: 1, minHeight: 44, paddingHorizontal: 8, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  opcionTexto: { color: c.suave, fontSize: tam(14), fontWeight: '800' },
  pagina: { padding: 16, gap: 14, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  sinAnclaje: { overflowAnchor: 'none' } as object, // la altura ya se corrige a mano (Safari no lo hace solo): dos veces sería demasiado
  sub: { color: c.suave, fontSize: tam(14), lineHeight: tam(20) },
  entre: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 10, rowGap: 4 },
  rotulo: { color: c.texto, fontSize: tam(16), fontWeight: '800' },
  cifra: { ...rotulo(40), color: c.texto },
  de: { color: c.suave, fontSize: tam(16), fontWeight: '700' },
  titulo: { ...rotulo(26), color: c.texto },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  alimento: { backgroundColor: c.tarjeta, borderRadius: 16, padding: 12, flexBasis: '48%', flexGrow: 1, minHeight: 66, justifyContent: 'center' },
  alimentoNombre: { color: c.texto, fontSize: tam(15), fontWeight: '800' },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  dato: { flex: 1, minWidth: tam(110) },
  item: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.tarjeta, borderRadius: 16, paddingLeft: 14, paddingVertical: 8 },
  comido: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginRight: -12 },
  quitar: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  nota: { color: c.suave, fontSize: tam(13) },
});

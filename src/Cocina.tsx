// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
import { ComponentRef, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Datos, Stock, aCantidad, aNumero, claveDia, formatoNum, nuevoId } from './datos';
import {
  ALERGIAS, DelMenu, Preferencias, Receta, Tipo, Unidad, buscarIngrediente, cocinarReceta, crearAlimento, diasDeProteina, diasParaCaducar, fechaEscrita,
  generarMenu, generarReceta, leerTextoTicket, listaCompra, parsearFecha, porId, prohibidos, revertir, seAcaba, sugerirIngredientes, textoCantidad,
} from './alimentos';
import { NOMBRE_DIA, diaHoy, nutricion } from './reglas';
import { compartirTexto, elegirArchivo, leerTicket } from './web';
import { LineaTicket, leerTicketIA, recetaIA, textoError } from './IA';
import { iaActiva, usuarioActual } from './nube';
import { metaDia, rankingProteina } from './calculos';
import { avisar } from './Avisos';
import { useAtras } from './atras';
import { BotonRedondo, Campo, Chip, Dialogo, Encabezado, Pildora, Seccion, Tarjeta, c, elegido, tam } from './ui';

type Actualizar = (f: (d: Datos) => Datos) => void;
type Preset = DelMenu & { variante: number };

// ---------- Borradores ----------
// Lo que estás escribiendo, la receta abierta y por dónde ibas se conservan al cambiar de pestaña mientras la app siga abierta (App.tsx
// desmonta la pantalla). No se guarda en el dispositivo ni viaja a la nube.
const memoria = new Map<string, unknown>();
const oyentes = new Set<() => void>();
const oir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
const recordar = (clave: string, valor: unknown) => {
  memoria.set(clave, valor);
  oyentes.forEach((f) => f());
};
// Al cerrar la sesión: lo que escribió una persona no se le enseña a la siguiente.
export const olvidarBorradores = () => {
  memoria.clear();
  oyentes.forEach((f) => f());
};
// Algo que se perdería al recargar la página: un alimento a medio escribir, un ticket leyéndose o por revisar, la receta abierta.
const A_MEDIAS = ['hoy.nombre', 'hoy.proteina', 'hoy.kcal', 'despensa.nombre', 'despensa.cantidad', 'despensa.nuevo', 'despensa.estado', 'despensa.revision', 'recetas.texto', 'recetas.noGusta', 'recetas.activos', 'recetas.pensando', 'recetas.deIA'];
export const hayBorrador = () => A_MEDIAS.some((k) => { const v = memoria.get(k); return Array.isArray(v) ? v.length > 0 : !!v; });
// Como `useState`, pero sobrevive al cambio de pestaña. `inicial` tiene que ser siempre el mismo valor (texto, número o constante).
export function useRecordado<T>(clave: string, inicial: T) {
  const valor = useSyncExternalStore(oir, () => (memoria.has(clave) ? (memoria.get(clave) as T) : inicial));
  return [valor, (x: T) => recordar(clave, x)] as const;
}
// Vuelve a la altura de la pantalla en la que estabas.
function useAltura(clave: string) {
  const pantalla = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    const y = memoria.get(clave) as number | undefined;
    if (y) pantalla.current?.scrollTo({ y, animated: false });
  }, [clave]);
  return {
    ref: pantalla,
    scrollEventThrottle: 100,
    onScroll: (ev: { nativeEvent: { contentOffset: { y: number } } }) => {
      if (pantalla.current) memoria.set(clave, ev.nativeEvent.contentOffset.y); // el último aviso puede llegar con la pantalla ya quitada
    },
  };
}

// Hace un cambio en los datos y devuelve cómo deshacer justo ese cambio (para `avisar(texto, deshacer)`).
export function aplicar(onActualizar: Actualizar, cambio: (d: Datos) => Datos) {
  let antes: Datos | null = null;
  let despues: Datos | null = null;
  onActualizar((d) => {
    antes = d;
    despues = cambio(d);
    return despues;
  });
  return () => onActualizar((d) => (antes && despues ? revertir(d, antes, despues) : d));
}

const sumar = (despensa: Stock[], ing: string, cantidad: number) =>
  despensa.some((s) => s.ing === ing)
    ? despensa.map((s) => (s.ing === ing ? { ...s, cantidad: s.cantidad + cantidad } : s))
    : [...despensa, { ing, cantidad }];

function Chips<T extends string>(p: { opciones: [T, string][]; activo: (v: T) => boolean; onPulsar: (v: T) => void }) {
  return (
    <View style={e.chips}>
      {p.opciones.map(([v, texto]) => <Chip key={v} texto={texto} activo={p.activo(v)} onPress={() => p.onPulsar(v)} />)}
    </View>
  );
}

function FilaStock(p: { s: Stock; onCantidad: (n: number) => void; onCaduca: (f?: string) => void; onQuitar: () => void }) {
  const ing = porId(p.s.ing);
  // Lo que se está escribiendo; `null` = se ve lo guardado.
  const [cantidad, setCantidad] = useState<string | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [fechaMala, setFechaMala] = useState(false);
  if (!ing) return null;
  const dias = diasParaCaducar(p.s);
  const aviso = dias === null ? null : dias < 0 ? 'Caducado' : dias === 0 ? 'Caduca hoy' : dias <= 3 ? `Caduca en ${dias} ${dias === 1 ? 'día' : 'días'}` : null;
  return (
    <View style={e.itemColumna}>
      <View style={e.fila}>
        <View style={{ flex: 1 }}>
          <Text style={e.nombre}>{ing.nombre}</Text>
          {aviso ? <Text style={{ color: c.rojo, fontSize: tam(13), fontWeight: '700' }}>{aviso}</Text> : null}
          {seAcaba(p.s) ? <Text style={{ color: c.oro, fontSize: tam(13), fontWeight: '700' }}>Se está acabando</Text> : null}
        </View>
        <Campo
          accessibilityLabel={`Cantidad de ${ing.nombre}`}
          style={e.cantidad}
          keyboardType="decimal-pad"
          value={cantidad ?? formatoNum(p.s.cantidad)}
          onChangeText={setCantidad}
          onBlur={() => {
            if (cantidad?.trim()) p.onCantidad(aCantidad(cantidad));
            setCantidad(null);
          }}
        />
        <Text style={e.unidad}>{ing.unidad}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${ing.nombre}`} style={e.quitar} onPress={p.onQuitar}>
          <Text style={{ color: c.rojo, fontSize: tam(22), fontWeight: '800' }}>×</Text>
        </Pressable>
      </View>
      <View style={e.fila}>
        <Text style={e.sub}>Caduca</Text>
        <Campo
          accessibilityLabel={`Caducidad de ${ing.nombre}`}
          {...({ 'aria-invalid': fechaMala } as object)}
          style={[e.fecha, fechaMala && { borderWidth: 1.5, borderColor: c.rojo }]}
          placeholder="dd/mm"
          value={fecha ?? (p.s.caduca ? fechaEscrita(p.s.caduca) : '')}
          onChangeText={(t) => {
            setFecha(t);
            setFechaMala(false);
          }}
          onBlur={() => {
            if (fecha === null) return;
            const f = parsearFecha(fecha) ?? undefined;
            if (fecha.trim() && !f) return setFechaMala(true); // se queda escrita para poder corregirla
            p.onCaduca(f);
            setFecha(null);
          }}
        />
      </View>
      {fechaMala ? (
        <Text role="alert" style={[e.error, { paddingRight: 14 }]}>
          «{fecha?.trim()}» no es una fecha válida. Escribe el día y el mes (28/02) o añade también el año (28/02/27).
        </Text>
      ) : null}
    </View>
  );
}

const TIPOS: [Tipo, string][] = [['proteina', 'Proteína'], ['carbo', 'Carbohidrato'], ['verdura', 'Verdura'], ['fruta', 'Fruta'], ['lacteo', 'Lácteo'], ['grasa', 'Grasa']];
const UNIDADES: [Unidad, string][] = [['g', 'Gramos'], ['ml', 'Mililitros'], ['ud', 'Unidades']];
const SIN_VALORES = { de: '', p: '', kcal: '', h: '', g: '' }; // `de`: de qué alimento son

export function Despensa({ datos: d, onActualizar }: { datos: Datos; onActualizar: Actualizar }) {
  const altura = useAltura('despensa.altura');
  const [estado, setEstado] = useRecordado<string | null>('despensa.estado', null); // el ticket se sigue leyendo aunque cambies de pestaña
  const [error, setError] = useRecordado('despensa.error', '');
  const [revision, setRevision] = useRecordado<{ items: LineaTicket[]; ignoradas: number; ia?: boolean } | null>('despensa.revision', null);
  const [nombre, setNombre] = useRecordado('despensa.nombre', '');
  const [cantidad, setCantidad] = useRecordado('despensa.cantidad', '');
  const [nuevo, setNuevo] = useRecordado<string | null>('despensa.nuevo', null);
  const [tipo, setTipo] = useRecordado<Tipo>('despensa.tipo', 'proteina');
  const [unidad, setUnidad] = useRecordado<Unidad>('despensa.unidad', 'g');
  const [valores, setValores] = useRecordado('despensa.valores', SIN_VALORES);
  const meta = d.perfil ? nutricion(d.perfil).proteina : 0;
  const dias = diasDeProteina(d.despensa, meta);
  const orden = [...d.despensa].sort((a, b) => (diasParaCaducar(a) ?? 9999) - (diasParaCaducar(b) ?? 9999));

  const escanear = async () => {
    setError('');
    const f = await elegirArchivo('image/*');
    if (!f) return;
    // Con cuenta: lo lee la IA (entiende cualquier producto). Si falla, el lector del móvil.
    if (iaActiva && (await usuarioActual())) {
      setEstado('La IA está leyendo tu ticket…');
      try {
        const items = await leerTicketIA(f);
        if (items.length) {
          setRevision({ items, ignoradas: 0, ia: true });
          setEstado(null);
          return;
        }
      } catch (err) {
        if (err === 'limite') setError(textoError(err) + ' Lo intento con el lector del móvil.');
      }
    }
    setEstado('Preparando el lector…');
    try {
      const texto = await leerTicket(f, (x) => setEstado(`Leyendo el ticket… ${Math.round(x * 100)} %`));
      const r = leerTextoTicket(texto);
      if (!r.items.length) setError('No reconocí ningún alimento. Prueba con una foto recta, con buena luz y el ticket entero.');
      else setRevision({ ignoradas: r.ignoradas, items: r.items.map((x) => ({ ing: x.ing, cantidad: String(x.cantidad) })) });
    } catch {
      setError('No pude leer el ticket. La primera vez necesita internet para preparar el lector.');
    }
    setEstado(null);
  };

  const anadir = () => {
    const ing = buscarIngrediente(nombre);
    if (!ing) {
      // Los valores a medias solo valen para el alimento con el que se escribieron.
      if (valores.de !== nombre.trim()) setValores({ ...SIN_VALORES, de: nombre.trim() });
      setNuevo(nombre.trim());
      return;
    }
    const n = aCantidad(cantidad) || ing.compra;
    avisar(`Añadido: ${ing.nombre}, ${textoCantidad(n, ing.unidad)}`, aplicar(onActualizar, (x) => ({ ...x, despensa: sumar(x.despensa, ing.id, n) })));
    setNombre('');
    setCantidad('');
  };

  const guardarNuevo = () => {
    const ing = crearAlimento(nuevo ?? '', tipo, unidad, [aNumero(valores.p), aCantidad(valores.kcal), aNumero(valores.h), aNumero(valores.g)]);
    const n = aCantidad(cantidad) || ing.compra;
    avisar(`Creado y añadido: ${ing.nombre}`, aplicar(onActualizar, (x) => ({ ...x, misAlimentos: [...x.misAlimentos, ing], despensa: sumar(x.despensa, ing.id, n) })));
    setNuevo(null);
    setNombre('');
    setCantidad('');
    setValores(SIN_VALORES);
  };

  return (
    <ScrollView {...altura} contentContainerStyle={e.pagina} keyboardShouldPersistTaps="handled">
      {Platform.OS === 'web' ? (
        <Tarjeta>
          <Encabezado estilo={e.titulo}>Escanea tu ticket</Encabezado>
          <Text style={e.sub}>{iaActiva ? 'Foto recta y con buena luz. Con cuenta la lee la IA y reconoce cualquier producto; sin cuenta se lee en tu móvil.' : 'Foto recta y con buena luz. La imagen se lee en tu móvil y no se envía a ningún sitio.'}</Text>
          <Pildora texto={estado ?? 'Hacer foto del ticket'} deshabilitado={!!estado} onPress={escanear} />
          {error ? <Text role="alert" style={e.error}>{error}</Text> : null}
        </Tarjeta>
      ) : null}

      <Tarjeta>
        <Encabezado estilo={e.titulo}>Añadir a mano</Encabezado>
        <Campo accessibilityLabel="Alimento" placeholder="Alimento (ej. pollo)" value={nombre} onChangeText={setNombre} />
        <View style={e.fila}>
          <Campo accessibilityLabel="Cantidad" style={{ flex: 1 }} keyboardType="decimal-pad" placeholder="Cantidad (g, ml o ud)" value={cantidad} onChangeText={setCantidad} />
          <Pildora chica texto="Añadir" deshabilitado={!nombre.trim()} onPress={anadir} />
        </View>
      </Tarjeta>

      <Seccion>Mi despensa</Seccion>
      {meta > 0 && d.despensa.length ? (
        <Text style={e.sub}>Tienes proteína para unos {formatoNum(Math.round(dias * 10) / 10)} días de tu meta.</Text>
      ) : null}
      {!d.despensa.length ? <Text style={e.sub}>Vacía. Escanea un ticket o añade algo a mano.</Text> : null}
      {(() => {
        const r = rankingProteina(d);
        if (!r.length) return null;
        const semana = meta * 7;
        return (
          <Tarjeta>
            <Encabezado nivel={3} estilo={e.titulo}>💶 Tu proteína más barata</Encabezado>
            {r.slice(0, 5).map((x, k) => (
              <View key={x.id} style={e.entre}>
                <Text style={e.linea}>{k + 1}. {x.nombre}</Text>
                <Text style={{ color: k === 0 ? c.verde : c.texto, fontSize: tam(15), fontWeight: '700' }}>{x.eur100.toFixed(2).replace('.', ',')} € / 100 g prot.</Text>
              </View>
            ))}
            {semana > 0 ? (
              <Text style={e.sub}>
                Tu proteína de la semana ({semana} g) solo con {r[0].nombre.toLowerCase()} costaría unos {((r[0].eur100 * semana) / 100).toFixed(0)} €
                {r.length > 1 ? `; con ${r[r.length - 1].nombre.toLowerCase()}, ${((r[r.length - 1].eur100 * semana) / 100).toFixed(0)} €` : ''}.
              </Text>
            ) : null}
            <Text style={e.nota}>Con los precios de tus tickets escaneados.</Text>
          </Tarjeta>
        );
      })()}
      {orden.map((s) => (
        <FilaStock
          key={s.ing}
          s={s}
          onCantidad={(n) => onActualizar((x) => ({ ...x, despensa: x.despensa.map((y) => (y.ing === s.ing ? { ...y, cantidad: n } : y)) }))}
          onCaduca={(f) => onActualizar((x) => ({ ...x, despensa: x.despensa.map((y) => (y.ing === s.ing ? { ...y, caduca: f } : y)) }))}
          onQuitar={() => avisar(`Quitado de tu despensa: ${porId(s.ing)?.nombre}`, aplicar(onActualizar, (x) => ({ ...x, despensa: x.despensa.filter((y) => y.ing !== s.ing) })))}
        />
      ))}

      {nuevo !== null ? (
        <Dialogo
          titulo={`Crear "${nuevo}"`}
          mensaje="Mira la etiqueta del producto. Es la primera vez que lo guardas."
          si="Guardar alimento"
          no="Cancelar"
          onSi={guardarNuevo}
          onNo={() => setNuevo(null)}
        >
          <Chips opciones={TIPOS} activo={(v) => v === tipo} onPulsar={setTipo} />
          <Chips opciones={UNIDADES} activo={(v) => v === unidad} onPulsar={setUnidad} />
          <Text style={e.sub}>Valores por {unidad === 'ud' ? 'unidad' : `100 ${unidad}`}</Text>
          <View style={e.fila}>
            <Campo accessibilityLabel="Proteína del alimento" style={{ flex: 1 }} keyboardType="decimal-pad" placeholder="Proteína" value={valores.p} onChangeText={(p) => setValores({ ...valores, p })} />
            <Campo accessibilityLabel="Calorías del alimento" style={{ flex: 1 }} keyboardType="decimal-pad" placeholder="Calorías" value={valores.kcal} onChangeText={(kcal) => setValores({ ...valores, kcal })} />
          </View>
          <View style={e.fila}>
            <Campo accessibilityLabel="Carbohidratos del alimento" style={{ flex: 1 }} keyboardType="decimal-pad" placeholder="Carbos" value={valores.h} onChangeText={(h) => setValores({ ...valores, h })} />
            <Campo accessibilityLabel="Grasa del alimento" style={{ flex: 1 }} keyboardType="decimal-pad" placeholder="Grasa" value={valores.g} onChangeText={(g) => setValores({ ...valores, g })} />
          </View>
        </Dialogo>
      ) : null}

      {revision ? (
        <Dialogo
          titulo="Revisa tu compra"
          mensaje={`${revision.ia ? 'Leído por la IA. ' : ''}Corrige lo que haga falta (pon 0 para quitar algo).${revision.ignoradas ? ` Líneas sin reconocer: ${revision.ignoradas}.` : ''}`}
          si="Guardar en la despensa"
          no="Descartar"
          onSi={() => {
            const validos = revision.items.filter((it) => aCantidad(it.cantidad) > 0);
            onActualizar((x) => ({
              ...x,
              misAlimentos: [...x.misAlimentos, ...validos.flatMap((it) => (it.nuevo && !x.misAlimentos.some((m) => m.id === it.ing) ? [it.nuevo] : []))],
              precios: validos.reduce(
                (acc, it) => (it.euros ? { ...acc, [it.ing]: { euros: it.euros, cantidad: aCantidad(it.cantidad), fecha: Date.now() } } : acc),
                x.precios ?? {},
              ),
              despensa: validos.reduce((acc, it) => {
                const sumado = sumar(acc, it.ing, aCantidad(it.cantidad));
                return it.caduca ? sumado.map((st) => (st.ing === it.ing && !st.caduca ? { ...st, caduca: it.caduca } : st)) : sumado;
              }, x.despensa),
            }));
            avisar(`Guardado en tu despensa: ${validos.length} ${validos.length === 1 ? 'producto' : 'productos'}`);
            setRevision(null);
          }}
          onNo={() => {
            avisar('Ticket descartado', () => setRevision(revision));
            setRevision(null);
          }}
        >
          {revision.items.map((it, k) => (
            <View key={it.ing} style={e.fila}>
              <Text style={[e.nombre, { flex: 1 }]}>{porId(it.ing)?.nombre ?? it.nuevo?.nombre}{it.nuevo ? ' (nuevo)' : ''}</Text>
              <Campo
                accessibilityLabel={`Cantidad comprada de ${porId(it.ing)?.nombre ?? it.nuevo?.nombre}`}
                style={e.cantidad}
                keyboardType="decimal-pad"
                value={it.cantidad}
                onChangeText={(t) => setRevision({ ...revision, items: revision.items.map((y, n) => (n === k ? { ...y, cantidad: t } : y)) })}
              />
              <Text style={e.unidad}>{porId(it.ing)?.unidad ?? it.nuevo?.unidad}</Text>
              {it.euros ? <Text style={[e.unidad, { width: 52, textAlign: 'right' }]}>{it.euros.toFixed(2).replace('.', ',')} €</Text> : null}
            </View>
          ))}
        </Dialogo>
      ) : null}
    </ScrollView>
  );
}

function PanelPreferencias({ pref, onCambio }: { pref: Preferencias; onCambio: (p: Preferencias) => void }) {
  const [texto, setTexto] = useRecordado('recetas.noGusta', '');
  const [aviso, setAviso] = useState('');
  return (
    <View style={{ gap: 10 }}>
      <Encabezado nivel={3} estilo={e.nombre}>Dieta</Encabezado>
      <Chips
        opciones={[['todo', 'Como de todo'], ['vegetariana', 'Vegetariana'], ['vegana', 'Vegana']]}
        activo={(v) => v === pref.dieta}
        onPulsar={(dieta) => onCambio({ ...pref, dieta })}
      />
      <Encabezado nivel={3} estilo={e.nombre}>Alergias</Encabezado>
      <Chips
        opciones={Object.keys(ALERGIAS).map((g): [string, string] => [g, g])}
        activo={(g) => pref.grupos.includes(g)}
        onPulsar={(g) => onCambio({ ...pref, grupos: pref.grupos.includes(g) ? pref.grupos.filter((x) => x !== g) : [...pref.grupos, g] })}
      />
      <Encabezado nivel={3} estilo={e.nombre}>No me gusta</Encabezado>
      <View style={e.fila}>
        <Campo accessibilityLabel="Alimento que no te gusta" style={{ flex: 1 }} placeholder="Ej. cebolla" value={texto} onChangeText={setTexto} />
        <Pildora
          chica
          tipo="neutro"
          texto="Añadir"
          deshabilitado={!texto.trim()}
          onPress={() => {
            const ing = buscarIngrediente(texto);
            if (!ing) return setAviso(`No conozco "${texto.trim()}".`);
            setAviso('');
            setTexto('');
            if (!pref.noGusta.includes(ing.id)) onCambio({ ...pref, noGusta: [...pref.noGusta, ing.id] });
          }}
        />
      </View>
      {aviso ? <Text role="alert" style={e.error}>{aviso}</Text> : null}
      {pref.noGusta.length ? (
        <View style={e.chips}>
          {pref.noGusta.map((id) => {
            const como = porId(id)?.nombre ?? id;
            return <Chip key={id} texto={`${como} ×`} etiqueta={`Quitar ${como} de lo que no te gusta`} onPress={() => onCambio({ ...pref, noGusta: pref.noGusta.filter((x) => x !== id) })} />;
          })}
        </View>
      ) : null}
      <Text style={e.nota}>Si tienes una alergia, revisa siempre las etiquetas: esto solo filtra los ingredientes de la app.</Text>
    </View>
  );
}

const NADA: string[] = [];
const sinMovimiento = () => Platform.OS === 'web' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// Abre en Recetas un plato del menú (`Recetas` lo lee al dibujarse).
function abrirDelMenu(x: Preset) {
  recordar('recetas.marcados', x.ids);
  recordar('recetas.activos', x.ids);
  recordar('recetas.variante', x.variante);
  recordar('recetas.raciones', 1);
  recordar('recetas.origen', x);
  recordar('recetas.deIA', null);
  recordar('recetas.aviso', '');
  recordar('recetas.mirar', 'receta');
}

export function Recetas({ datos: d, onActualizar, onVolverAlMenu }: { datos: Datos; onActualizar: Actualizar; onVolverAlMenu: () => void }) {
  const altura = useAltura('recetas.altura');
  const pantalla = altura.ref;
  const tarjeta = useRef<ComponentRef<typeof View>>(null);
  const [texto, setTexto] = useRecordado('recetas.texto', '');
  const [marcados, setMarcados] = useRecordado('recetas.marcados', NADA);
  const [activos, setActivos] = useRecordado('recetas.activos', NADA);
  const [variante, setVariante] = useRecordado('recetas.variante', 0);
  const [raciones, setRaciones] = useRecordado('recetas.raciones', 1);
  const [aviso, setAviso] = useRecordado('recetas.aviso', '');
  const [origen, setOrigen] = useRecordado<Preset | null>('recetas.origen', null);
  const [verPref, setVerPref] = useRecordado('recetas.verPref', false);
  const [hecha, setHecha] = useState<{ receta: Receta; deshacer: () => void } | null>(null);
  const [deIA, setDeIA] = useRecordado<Receta | null>('recetas.deIA', null);
  const [pensando, setPensando] = useRecordado('recetas.pensando', false);
  // A dónde llevar la vista en cuanto se dibuje: a la receta que se acaba de abrir o a la lista que había antes de abrirla.
  const [mirar, setMirar] = useRecordado<'' | 'receta' | 'lista'>('recetas.mirar', '');
  const meta = metaDia(d);
  const hoy = claveDia();
  const prohibido = prohibidos(d.preferencias);
  const permitidas = activos.filter((x) => !prohibido.has(x));
  const plantilla = generarReceta({
    ids: permitidas,
    despensa: d.despensa,
    metaProteina: meta?.proteina ?? null,
    metaKcal: meta?.kcal ?? null,
    proteinaHoy: (d.comida[hoy] ?? []).reduce((n, x) => n + x.proteina, 0),
    variante,
    raciones,
  });
  // La receta de la IA se escala si cambias las raciones.
  const receta: Receta | null = deIA
    ? {
        ...deIA,
        raciones,
        lineas: deIA.lineas.map((l) => {
          const pedido = (l.cantidad / deIA.raciones) * raciones;
          const stock = d.despensa.find((s) => s.ing === l.ing)?.cantidad ?? 0;
          return { ...l, cantidad: stock > 0 ? Math.min(pedido, stock) : pedido, enStock: stock > 0 };
        }),
      }
    : plantilla;
  const abierta = !!receta;

  const irALaReceta = () => {
    if (!abierta) recordar('recetas.alturaLista', memoria.get('recetas.altura') ?? 0);
    setMirar('receta');
  };
  const cerrar = () => {
    setActivos(NADA);
    setDeIA(null);
    setAviso('');
    if (!origen) return setMirar('lista');
    setOrigen(null);
    setMarcados(NADA);
    onVolverAlMenu();
  };
  useAtras(abierta ? cerrar : null);

  useEffect(() => {
    if (!mirar) return;
    recordar('recetas.mirar', '');
    if (mirar === 'lista') return pantalla.current?.scrollTo({ y: memoria.get('recetas.alturaLista') as number, animated: false });
    const t = tarjeta.current;
    t?.measure((_x, y) => pantalla.current?.scrollTo({ y: Math.max(0, y - 10), animated: !sinMovimiento() }));
    // El lector de pantalla también va a la receta (y se cierra el teclado).
    if (Platform.OS === 'web') (t as unknown as HTMLElement | null)?.focus({ preventScroll: true });
  }, [mirar, pantalla]);

  const conIA = async (extra?: string) => {
    setAviso('');
    setPensando(true);
    const escritos = texto.split(/,|;|\n|\sy\s/).map((x) => x.trim()).filter(Boolean);
    const ids = [...new Set([...marcados, ...escritos.flatMap((x) => buscarIngrediente(x)?.id ?? [])])].filter((x) => !prohibido.has(x));
    const libres = escritos.filter((x) => !buscarIngrediente(x));
    try {
      const taper = raciones >= 4 ? 'receta de meal prep que aguante bien 4 días en la nevera y se pueda recalentar (nada de lechuga ni fritos)' : '';
      setDeIA(await recetaIA({ d, ids, raciones, prohibido, pedido: [taper, extra, ...libres].filter(Boolean).join(', ') || undefined }));
      setOrigen(null);
      irALaReceta();
    } catch (err) {
      setAviso(textoError(err));
      if (abierta) irALaReceta(); // el aviso sale arriba de la receta
    }
    setPensando(false);
  };

  const crear = () => {
    setDeIA(null);
    const escritos = texto.split(/,|;|\n|\sy\s/).map((x) => x.trim()).filter(Boolean);
    const encontrados = escritos.flatMap((x) => buscarIngrediente(x)?.id ?? []);
    const raros = escritos.filter((x) => !buscarIngrediente(x));
    const ids = [...new Set([...marcados, ...encontrados])];
    const evitados = ids.filter((x) => prohibido.has(x)).map((x) => porId(x)?.nombre);
    setAviso(
      [raros.length ? `No conozco: ${raros.join(', ')}.` : '', evitados.length ? `Quitado por tus preferencias: ${evitados.join(', ')}.` : '', !ids.length && !raros.length ? 'Elige o escribe al menos un ingrediente.' : '']
        .filter(Boolean)
        .join(' '),
    );
    setActivos(ids);
    setVariante(0);
    setOrigen(null);
    irALaReceta();
  };

  const sugerir = () => {
    setDeIA(null);
    const v = variante + 1;
    const ids = sugerirIngredientes(d.despensa.filter((s) => !prohibido.has(s.ing)), v);
    setAviso(ids.length ? '' : 'Tu despensa está vacía o no encaja con tus preferencias.');
    setMarcados(ids);
    setActivos(ids);
    setVariante(v);
    setOrigen(null);
    irALaReceta();
  };

  const cocinar = (r: Receta) => {
    const x = { dia: claveDia(), variante, delMenu: origen, ahora: Date.now(), ids: [nuevoId(), nuevoId(), nuevoId()] as [string, string, string] };
    setHecha({ receta: r, deshacer: aplicar(onActualizar, (y) => cocinarReceta(y, r, x)) });
    setActivos(NADA);
    setMarcados(NADA);
    setTexto('');
    setOrigen(null);
    setDeIA(null);
    setAviso('');
  };

  return (
    <ScrollView {...altura} contentContainerStyle={e.pagina} keyboardShouldPersistTaps="handled">
      <Tarjeta>
        <Encabezado estilo={e.titulo}>¿Qué cocinamos?</Encabezado>
        {d.despensa.some((s) => !prohibido.has(s.ing)) ? (
          <Chips
            opciones={d.despensa.filter((s) => !prohibido.has(s.ing)).map((s): [string, string] => [s.ing, porId(s.ing)?.nombre ?? s.ing])}
            activo={(id) => marcados.includes(id)}
            onPulsar={(id) => setMarcados(marcados.includes(id) ? marcados.filter((x) => x !== id) : [...marcados, id])}
          />
        ) : null}
        <Campo accessibilityLabel="Ingredientes" placeholder="O escribe: pollo, arroz, tomate" value={texto} onChangeText={setTexto} />
        <Pildora texto="Crear receta" onPress={crear} />
        <Pildora texto="Sorpréndeme con mi despensa" tipo="neutro" onPress={sugerir} />
        <Pildora
          chica
          tipo="neutro"
          texto={raciones >= 4 ? '🥡 Modo táper activado (4 raciones)' : '🥡 Modo táper: cocinar para 4 días'}
          onPress={() => setRaciones(raciones >= 4 ? 1 : 4)}
        />
        {iaActiva ? <Pildora texto={pensando ? 'La IA está cocinando…' : '✨ Receta con IA'} tipo="neutro" deshabilitado={pensando} onPress={() => conIA()} /> : null}
        {aviso && !abierta ? <Text role="alert" style={e.error}>{aviso}</Text> : null}
        <Pildora chica tipo="neutro" texto={verPref ? 'Ocultar alergias y gustos' : 'Alergias y gustos'} onPress={() => setVerPref(!verPref)} />
        {verPref ? <PanelPreferencias pref={d.preferencias} onCambio={(preferencias) => onActualizar((x) => ({ ...x, preferencias }))} /> : null}
      </Tarjeta>

      {receta ? (
        <View ref={tarjeta} role="region" tabIndex={-1} aria-label={receta.titulo} style={e.sinContorno}>
          <Tarjeta>
            <View style={[e.fila, { alignItems: 'flex-start' }]}>
              <View style={{ flex: 1 }}>
                <Encabezado estilo={e.receta}>{receta.titulo}</Encabezado>
                <Text style={e.sub}>{deIA ? `✨ Idea de la IA · ${receta.sabor}` : `Con ${receta.sabor}`}</Text>
              </View>
              <BotonRedondo etiqueta={origen ? 'Cerrar la receta y volver al menú' : 'Cerrar la receta'} onPress={cerrar} texto="✕" />
            </View>
            {aviso ? <Text role="alert" style={e.error}>{aviso}</Text> : null}
            <View style={e.macros}>
              <Macro valor={Math.round(receta.kcal)} texto="kcal" />
              <Macro valor={Math.round(receta.p)} texto="proteína" />
              <Macro valor={Math.round(receta.h)} texto="carbos" />
              <Macro valor={Math.round(receta.g)} texto="grasa" />
            </View>
            <Text style={e.sub}>Por ración{receta.raciones > 1 ? ` · las cantidades son para ${receta.raciones}` : ''}</Text>
            {receta.nota ? <Text style={{ color: c.oro, fontSize: tam(15), lineHeight: tam(21) }}>{receta.nota}</Text> : null}

            <View style={e.raciones}>
              <Text style={[e.nombre, { flexGrow: 1 }]}>Raciones</Text>
              <View style={e.chips}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    accessibilityRole="button"
                    accessibilityLabel={n === 1 ? '1 ración' : `${n} raciones`}
                    {...elegido(n === raciones)}
                    onPress={() => setRaciones(n)}
                    style={[e.racion, n === raciones && { backgroundColor: c.oro }]}
                  >
                    <Text style={[e.racionTexto, n === raciones && { color: c.sobreOro }]}>{n}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {raciones >= 4 ? (
              <Text style={e.sub}>🥡 Modo táper: cocinas hoy y quedan {raciones - 1} tápers en Sobras. Aguantan unos 4 días en la nevera (o congélalos).</Text>
            ) : null}

            <Encabezado nivel={3} estilo={e.titulo}>Ingredientes</Encabezado>
            {receta.lineas.map((l) => (
              <View key={l.ing} style={e.entre}>
                <Text style={e.linea}>{l.nombre}</Text>
                <Text style={{ color: l.enStock ? c.verde : c.rojo, fontSize: tam(15), fontWeight: '700' }}>
                  {textoCantidad(l.cantidad, l.unidad)}{l.enStock ? '' : ' · te falta'}
                </Text>
              </View>
            ))}

            <Encabezado nivel={3} estilo={e.titulo}>Pasos</Encabezado>
            {receta.pasos.map((x, k) => (
              <Text key={k} style={e.paso}>{k + 1}. {x}</Text>
            ))}

            <Pildora texto="La hago" onPress={() => cocinar(receta)} />
            <Pildora
              texto={deIA ? (pensando ? 'Pensando…' : 'Otra idea de la IA') : 'Otra idea'}
              tipo="neutro"
              deshabilitado={pensando}
              onPress={() => {
                if (deIA) return void conIA(`algo distinto a "${deIA.titulo}"`);
                setVariante(variante + 1);
                irALaReceta();
              }}
            />
            <Text style={e.nota}>
              Al pulsar «La hago» se descuenta de tu despensa y se apunta una ración en tu comida de hoy.
              {receta.raciones > 1 ? ' El resto queda en Sobras.' : ''}
            </Text>
          </Tarjeta>
        </View>
      ) : null}

      {d.recetasHechas.length ? <Seccion>Repetir</Seccion> : null}
      {d.recetasHechas.map((r) => (
        <Pressable
          key={r.id}
          accessibilityRole="button"
          style={e.item}
          onPress={() => {
            setMarcados(r.ids);
            setActivos(r.ids);
            setVariante(r.variante);
            setOrigen(null);
            setDeIA(null);
            setAviso('');
            irALaReceta();
          }}
        >
          <Text style={[e.nombre, { flex: 1, paddingVertical: 12 }]}>{r.titulo}</Text>
        </Pressable>
      ))}

      {hecha ? (
        <Dialogo
          titulo="¡Buen provecho!"
          mensaje={`Apuntado: ${Math.round(hecha.receta.kcal)} kcal y ${Math.round(hecha.receta.p)} g de proteína.${hecha.receta.raciones > 1 ? ` Raciones guardadas en Sobras: ${hecha.receta.raciones - 1}.` : ''}`}
          si="Listo"
          onSi={() => setHecha(null)}
        >
          {hecha.receta.lineas.filter((l) => l.enStock).map((l) => (
            <Text key={l.ing} style={e.linea}>− {textoCantidad(l.cantidad, l.unidad)} de {l.nombre.toLowerCase()}</Text>
          ))}
          {/* Aquí y no como «no» del diálogo: así «atrás» y Escape equivalen a «Listo» y no borran lo que acabas de apuntar. */}
          <Pildora
            texto="Deshacer"
            tipo="neutro"
            onPress={() => {
              hecha.deshacer();
              setHecha(null);
            }}
          />
        </Dialogo>
      ) : null}
    </ScrollView>
  );
}

export function Menu({ datos: d, onActualizar, onCocinar }: { datos: Datos; onActualizar: Actualizar; onCocinar: () => void }) {
  const altura = useAltura('menu.altura');
  const [aviso, setAviso] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const meta = d.perfil ? nutricion(d.perfil) : null;
  const compra = d.menu ? listaCompra(d.menu, d.despensa) : [];

  const crear = () => {
    const menu = generarMenu({
      despensa: d.despensa,
      metaProteina: meta?.proteina ?? null,
      metaKcal: meta?.kcal ?? null,
      prohibido: prohibidos(d.preferencias),
      semilla: Math.floor(Date.now() / 1000) % 12,
      desde: diaHoy(),
    });
    if (!menu.length) return setAviso('Con tus preferencias actuales no puedo montar un menú completo.');
    setAviso('');
    onActualizar((x) => ({ ...x, menu }));
  };

  const textoLista = compra.map((x) => `- ${porId(x.ing)?.nombre}: ${textoCantidad(x.comprar, porId(x.ing)!.unidad)}`).join('\n');

  return (
    <ScrollView {...altura} contentContainerStyle={e.pagina} keyboardShouldPersistTaps="handled">
      <Tarjeta>
        <Encabezado estilo={e.titulo}>Menú de la semana</Encabezado>
        <Text style={e.sub}>Usa primero lo que tienes y respeta tus alergias y gustos.</Text>
        <Pildora texto={d.menu ? 'Hacer otro menú' : 'Crear mi menú'} onPress={() => (d.menu ? setConfirmar(true) : crear())} />
        {aviso ? <Text role="alert" style={e.error}>{aviso}</Text> : null}
      </Tarjeta>

      {d.menu?.map((m, i) => (
        <Tarjeta key={i}>
          <Encabezado nivel={3} estilo={{ ...e.titulo, ...(m.dia === diaHoy() && { color: c.oro }) }}>{NOMBRE_DIA[m.dia]}{m.dia === diaHoy() ? ' · hoy' : ''}</Encabezado>
          {m.comidas.map((x, j) => (
            <View key={j} style={e.fila}>
              <View style={{ flex: 1 }}>
                <Text style={e.sub}>{x.momento} · {Math.round(x.kcal)} kcal · {Math.round(x.p)} g</Text>
                <Text style={[e.linea, { fontWeight: '700' }]}>{x.titulo}</Text>
              </View>
              {x.hecha ? (
                <Text style={{ color: c.verde, fontSize: tam(15), fontWeight: '800' }}>Hecho ✓</Text>
              ) : (
                <Pildora
                  chica
                  tipo="neutro"
                  texto="Ver"
                  etiqueta={`Ver ${x.titulo}`}
                  onPress={() => {
                    abrirDelMenu({ ids: x.ids, variante: x.variante, dia: i, comida: j });
                    onCocinar();
                  }}
                />
              )}
            </View>
          ))}
        </Tarjeta>
      ))}

      {d.menu ? <Seccion>Lista de la compra</Seccion> : null}
      {d.menu && !compra.length ? <Text style={e.sub}>Tienes todo lo necesario para este menú.</Text> : null}
      {compra.map((x) => (
        <View key={x.ing} style={e.item}>
          <View style={{ flex: 1 }}>
            <Text style={e.nombre}>{porId(x.ing)?.nombre}</Text>
            <Text style={e.sub}>Comprar {textoCantidad(x.comprar, porId(x.ing)!.unidad)}</Text>
          </View>
          <View style={{ paddingRight: 8 }}>
            <Pildora
              chica
              tipo="neutro"
              texto="Comprado"
              etiqueta={`Comprado: ${porId(x.ing)?.nombre}`}
              onPress={() =>
                avisar(
                  `En tu despensa: ${porId(x.ing)?.nombre}, ${textoCantidad(x.comprar, porId(x.ing)!.unidad)}`,
                  aplicar(onActualizar, (y) => ({ ...y, despensa: sumar(y.despensa, x.ing, x.comprar) })),
                )
              }
            />
          </View>
        </View>
      ))}
      {compra.length && Platform.OS === 'web' ? (
        <Pildora
          chica
          tipo="neutro"
          texto="Compartir lista"
          onPress={async () => {
            const r = await compartirTexto(`Lista de la compra\n${textoLista}`);
            if (r === 'copiado') avisar('Lista copiada');
          }}
        />
      ) : null}

      {confirmar ? (
        <Dialogo
          titulo="¿Hacer otro menú?"
          mensaje="Sustituye el menú actual y su lista de la compra."
          si="Hacer otro"
          no="Cancelar"
          onSi={() => {
            setConfirmar(false);
            crear();
          }}
          onNo={() => setConfirmar(false)}
        />
      ) : null}
    </ScrollView>
  );
}

const Macro = ({ valor, texto }: { valor: number; texto: string }) => (
  <View style={{ flexGrow: 1, minWidth: '20%', alignItems: 'center' }}>
    <Text style={e.valor}>{valor}</Text>
    <Text style={e.sub}>{texto}</Text>
  </View>
);

const e = StyleSheet.create({
  sinContorno: { outlineWidth: 0 },
  pagina: { padding: 16, gap: 14, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  sub: { color: c.suave, fontSize: tam(14), lineHeight: tam(20) },
  error: { color: c.rojo, fontSize: tam(15), lineHeight: tam(21) },
  titulo: { color: c.texto, fontSize: tam(18), fontWeight: '800' },
  receta: { color: c.texto, fontSize: tam(24), fontWeight: '900' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entre: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.tarjeta, borderRadius: 16, paddingLeft: 14, paddingVertical: 6 },
  itemColumna: { backgroundColor: c.tarjeta, borderRadius: 16, paddingLeft: 14, paddingVertical: 8, gap: 6 },
  nombre: { color: c.texto, fontSize: tam(16), fontWeight: '800' },
  cantidad: { width: 78, textAlign: 'center' },
  fecha: { width: tam(112), textAlign: 'center' },
  unidad: { color: c.suave, fontSize: tam(14), width: 24 },
  quitar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  raciones: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6 },
  racion: { backgroundColor: c.campo, borderRadius: 999, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  racionTexto: { color: c.texto, fontSize: tam(15), fontWeight: '700' },
  macros: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 4, marginVertical: 4 },
  valor: { color: c.oro, fontSize: tam(24), fontWeight: '900' },
  linea: { color: c.texto, fontSize: tam(15), lineHeight: tam(21), flexShrink: 1 },
  paso: { color: c.texto, fontSize: tam(16), lineHeight: tam(23) },
  nota: { color: c.suave, fontSize: tam(13), lineHeight: tam(18) },
});

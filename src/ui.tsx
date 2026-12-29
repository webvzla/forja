// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
import { ReactNode, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, Vibration } from 'react-native';

import { useAtras } from './atras';
import { c, radio, rotulo, tam } from './tema';
export { c, rotulo, tam };

// Marco de foco con el color del tema, y solo para quien se mueve con el teclado (public/index.html).
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const raiz = document.documentElement;
  raiz.style.setProperty('--acento', c.oro);
  document.addEventListener('keydown', (ev) => ev.key === 'Tab' && raiz.classList.add('teclado'), true);
  document.addEventListener('pointerdown', () => raiz.classList.remove('teclado'), true);
}

// react-native-web no traduce `accessibilityState`: sin `aria-…`, VoiceOver y TalkBack no dicen qué opción está elegida. Para
// casillas y opciones se usa `aria-checked`, para pestañas `aria-selected` y para botones que se quedan marcados, esto:
export const elegido = (si: boolean) => ({ accessibilityState: { selected: si }, 'aria-pressed': si });

// Distancia al borde de abajo respetando la barra del iPhone (en nativo la pone SafeAreaView).
export const sobreElBorde = (n: number) => (Platform.OS === 'web' ? (`calc(${n}px + env(safe-area-inset-bottom, 0px))` as unknown as number) : n);

// Cuánto tapa el teclado del móvil (Safari no encoge la página: solo la parte visible).
export function useTeclado() {
  const [tapado, setTapado] = useState(0);
  useEffect(() => {
    const v = Platform.OS === 'web' && typeof window !== 'undefined' ? window.visualViewport : null;
    if (!v) return;
    const medir = () => setTapado(v.scale > 1.05 ? 0 : Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)));
    v.addEventListener('resize', medir);
    v.addEventListener('scroll', medir);
    return () => {
      v.removeEventListener('resize', medir);
      v.removeEventListener('scroll', medir);
    };
  }, []);
  return tapado;
}

export const Encabezado = ({ children, nivel = 2, estilo }: { children: ReactNode; nivel?: 1 | 2 | 3; estilo: object }) => (
  <Text role="heading" {...({ 'aria-level': nivel } as object)} style={estilo}>{children}</Text>
);

// Pantalla completa que se abre encima (Ajustes, Novedades, Academy…): título, ✕ y todo por debajo de la hora del iPhone.
export function Pantalla(p: { titulo: string; cerrar: string; onCerrar: () => void; children: ReactNode; boton?: ReactNode }) {
  useAtras(p.onCerrar);
  return (
    <Modal animationType="slide" visible onRequestClose={p.onCerrar} aria-label={p.titulo}>
      <SafeAreaView style={e.pantalla}>
        <View style={e.cabecera}>
          <View style={{ flex: 1 }}>
            <Encabezado nivel={1} estilo={e.pantallaTitulo}>{p.titulo}</Encabezado>
          </View>
          {p.boton}
          <BotonRedondo etiqueta={p.cerrar} onPress={p.onCerrar} texto="✕" />
        </View>
        {p.children}
      </SafeAreaView>
    </Modal>
  );
}

export const BotonRedondo = (p: { etiqueta: string; onPress: () => void; texto?: string; children?: ReactNode }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={p.etiqueta} onPress={p.onPress} style={({ pressed }) => [e.redondo, pressed && { opacity: 0.6 }]} hitSlop={8}>
    {p.children ?? <Text style={e.redondoTexto}>{p.texto}</Text>}
  </Pressable>
);

type PropsPildora = {
  texto: string;
  etiqueta?: string; // lo que lee el lector de pantalla, si `texto` se repite en la lista («Ver», «Comer»…)
  onPress: () => void;
  tipo?: 'oro' | 'neutro' | 'peligro';
  deshabilitado?: boolean;
  chica?: boolean;
};

export function Pildora({ texto, etiqueta = texto, onPress, tipo = 'oro', deshabilitado, chica }: PropsPildora) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      disabled={deshabilitado}
      onPress={onPress}
      style={({ pressed }) => [
        e.pildora,
        chica && e.pildoraChica,
        tipo === 'oro' && { backgroundColor: c.oro },
        tipo === 'neutro' && { backgroundColor: c.campo },
        tipo === 'peligro' && { backgroundColor: 'transparent', borderWidth: 1, borderColor: c.rojo },
        (pressed || deshabilitado) && { opacity: 0.55 },
      ]}
    >
      <Text
        style={[
          e.pildoraTexto,
          chica && { fontSize: tam(15) },
          { color: tipo === 'oro' ? c.sobreOro : tipo === 'peligro' ? c.rojo : c.texto },
        ]}
      >
        {texto}
      </Text>
    </Pressable>
  );
}

export const Campo = (p: TextInputProps) => (
  <TextInput placeholderTextColor={c.placeholder} {...p} style={[e.campo, p.multiline && { paddingVertical: 12 }, p.style]} />
);

export const Titulo = ({ children }: { children: ReactNode }) => <Encabezado nivel={1} estilo={e.titulo}>{children}</Encabezado>;
export const Tarjeta = ({ children, destacada }: { children: ReactNode; destacada?: boolean }) => (
  <View style={[e.tarjeta, destacada && { borderColor: c.oro, borderWidth: 1.5 }]}>{children}</View>
);

// ---------- Componentes del sistema de diseño ----------
export const Seccion = ({ children }: { children: ReactNode }) => <Encabezado estilo={e.seccion}>{children}</Encabezado>;

export function Chip(p: { texto: string; activo?: boolean; onPress?: () => void; etiqueta?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p.etiqueta ?? p.texto}
      {...elegido(!!p.activo)}
      onPress={p.onPress}
      style={({ pressed }) => [e.chip, p.activo && { backgroundColor: c.oro }, pressed && { opacity: 0.7 }]}
    >
      <Text style={[e.chipTexto, p.activo && { color: c.sobreOro }]}>{p.texto}</Text>
    </Pressable>
  );
}

// Selector de una opción con aspecto de pestañas (Semanal | Mensual…)
export function Segmentos<T extends string>(p: { valor: T; opciones: [T, string][]; onCambio: (v: T) => void; etiqueta?: string }) {
  return (
    <View style={e.segmentos} accessibilityRole="tablist" accessibilityLabel={p.etiqueta}>
      {p.opciones.map(([v, t]) => (
        <Pressable
          key={v}
          accessibilityRole="tab"
          aria-selected={v === p.valor}
          onPress={() => p.onCambio(v)}
          style={[e.segmento, v === p.valor && { backgroundColor: c.tarjeta }]}
        >
          <Text style={[e.segmentoTexto, v === p.valor && { color: c.texto }]}>{t}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Barra(p: { valor: number; max: number; color?: string; alto?: number; etiqueta?: string }) {
  const pct = p.max > 0 ? Math.max(0, Math.min(1, p.valor / p.max)) : 0;
  return (
    <View
      style={[e.barra, { height: p.alto ?? 10 }]}
      accessibilityRole="progressbar"
      accessibilityLabel={p.etiqueta}
      aria-valuemin={0}
      aria-valuemax={p.max}
      aria-valuenow={Math.min(p.valor, p.max)}
    >
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: p.color ?? c.oro }} />
    </View>
  );
}

// Avatar con iniciales y un color estable a partir del nombre.
const TONOS = ['#6C8CFF', '#FF8A65', '#4DB6AC', '#BA68C8', '#FFB74D', '#4FC3F7', '#AED581', '#F06292'];
export function Avatar({ nombre, tam: t = 44, borde }: { nombre: string; tam?: number; borde?: string }) {
  const iniciales = nombre.trim().split(/\s+/).slice(0, 2).map((x) => x[0]?.toUpperCase() ?? '').join('') || '?';
  const tono = TONOS[[...nombre].reduce((a, ch) => a + ch.charCodeAt(0), 0) % TONOS.length];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: t, height: t, borderRadius: t / 2, backgroundColor: tono, alignItems: 'center', justifyContent: 'center', borderWidth: borde ? 3 : 0, borderColor: borde }}
    >
      <Text style={{ color: '#111', fontWeight: '900', fontSize: Math.round(t * 0.38) }}>{iniciales}</Text>
    </View>
  );
}

// Insignia circular para logros y medallas.
export function Insignia({ icono, conseguida, tam: t = 56 }: { icono: string; conseguida: boolean; tam?: number }) {
  return (
    <View
      style={{
        width: t, height: t, borderRadius: t / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: conseguida ? c.acentoSuave : c.campo, borderWidth: 2, borderColor: conseguida ? c.oro : c.borde,
        opacity: conseguida ? 1 : 0.55,
      }}
    >
      <Text style={{ fontSize: Math.round(t * 0.46) }}>{conseguida ? icono : '🔒'}</Text>
    </View>
  );
}

export function Vacio({ icono, titulo, texto, accion }: { icono: string; titulo: string; texto: string; accion?: ReactNode }) {
  return (
    <View style={e.vacio}>
      <Text style={{ fontSize: tam(40) }}>{icono}</Text>
      <Text style={e.vacioTitulo}>{titulo}</Text>
      <Text style={e.vacioTexto}>{texto}</Text>
      {accion}
    </View>
  );
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <View style={{ gap: 8 }} accessibilityLabel={texto} accessibilityRole="progressbar">
      {[0.9, 0.7, 0.5].map((w, i) => (
        <View key={i} style={{ height: 14, width: `${w * 100}%`, borderRadius: radio.s, backgroundColor: c.campo }} />
      ))}
    </View>
  );
}

export function Aviso({ tipo = 'info', texto }: { tipo?: 'ok' | 'error' | 'info'; texto: string }) {
  const color = tipo === 'ok' ? c.verde : tipo === 'error' ? c.rojo : c.texto;
  return (
    <View style={[e.aviso, { borderColor: tipo === 'info' ? c.borde : color }]} accessibilityRole={tipo === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite">
      <Text style={{ color, fontSize: tam(15), lineHeight: tam(21), fontWeight: '600' }}>{tipo === 'ok' ? '✓ ' : tipo === 'error' ? '⚠️ ' : 'ℹ️ '}{texto}</Text>
    </View>
  );
}

export function Dialogo(p: {
  titulo: string;
  mensaje?: string;
  si: string;
  no?: string;
  peligro?: boolean;
  tipoSi?: 'oro' | 'neutro'; // «neutro» cuando el único botón es Cancelar o Cerrar
  onSi: () => void;
  onNo?: () => void;
  onAtras?: () => void; // «atrás» y Escape, si `onNo` hace algo más que cancelar (p. ej. borrar): nunca se decide eso sin tocar un botón
  children?: ReactNode;
}) {
  const cerrar = p.onAtras ?? p.onNo ?? p.onSi;
  const teclado = useTeclado();
  useAtras(cerrar);
  return (
    <Modal transparent animationType="fade" visible onRequestClose={cerrar} aria-label={p.titulo}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.velo }}>
        <View style={[e.velo, { paddingBottom: 16 + teclado }]}>
          <View style={e.dialogo}>
            <Encabezado estilo={e.dialogoTitulo}>{p.titulo}</Encabezado>
            {p.mensaje || p.children ? (
              <ScrollView style={e.dialogoCuerpo} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
                {p.mensaje ? <Text style={e.dialogoMensaje}>{p.mensaje}</Text> : null}
                {p.children}
              </ScrollView>
            ) : null}
            <View style={{ gap: 10, marginTop: 8 }}>
              <Pildora texto={p.si} tipo={p.peligro ? 'peligro' : (p.tipoSi ?? 'oro')} onPress={p.onSi} />
              {p.no && p.onNo ? <Pildora texto={p.no} tipo="neutro" onPress={p.onNo} /> : null}
            </View>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

let audio: any = null;

// iPhone solo deja sonar si el audio se activó con un toque del usuario.
export function prepararSonido() {
  if (Platform.OS !== 'web') return;
  const w = window as any;
  const Contexto = w.AudioContext || w.webkitAudioContext;
  if (!audio && Contexto) audio = new Contexto();
  audio?.resume?.();
}

export function avisoFinDescanso() {
  if (Platform.OS !== 'web') {
    Vibration.vibrate(500);
    return;
  }
  if (!audio) return;
  [0, 0.28, 0.56].forEach((t) => {
    const osc = audio.createOscillator();
    const vol = audio.createGain();
    osc.frequency.value = 880;
    vol.gain.value = 0.25;
    osc.connect(vol).connect(audio.destination);
    osc.start(audio.currentTime + t);
    osc.stop(audio.currentTime + t + 0.18);
  });
}

const e = StyleSheet.create({
  pildora: {
    minHeight: 50,
    paddingHorizontal: 24,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pildoraChica: { minHeight: 44, paddingHorizontal: 18 },
  pildoraTexto: { fontSize: tam(17), fontWeight: '800', textAlign: 'center' },
  campo: {
    backgroundColor: c.campo,
    color: c.texto,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    minWidth: 0,
    fontSize: Math.max(16, tam(16)), // con menos de 16, Safari amplía la pantalla al tocar el campo
  },
  titulo: { ...rotulo(42), color: c.texto },
  tarjeta: { backgroundColor: c.tarjeta, borderRadius: 22, padding: 18, gap: 12, borderWidth: c.oscuro ? 0 : 1, borderColor: c.borde },
  seccion: { ...rotulo(28), color: c.texto, marginTop: 12 },
  chip: { paddingHorizontal: 14, minHeight: 44, borderRadius: radio.pildora, justifyContent: 'center', backgroundColor: c.campo },
  chipTexto: { color: c.texto, fontSize: tam(14), fontWeight: '700' },
  segmentos: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: c.campo, borderRadius: radio.m, padding: 4, gap: 4 },
  segmento: { flexGrow: 1, flexBasis: 'auto', minHeight: 44, borderRadius: radio.s, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentoTexto: { color: c.suave, fontSize: tam(15), fontWeight: '800', textAlign: 'center' },
  barra: { width: '100%', backgroundColor: c.campo, borderRadius: 3, overflow: 'hidden' }, // lo que mide es metal: esquinas vivas
  vacio: { alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 12 },
  vacioTitulo: { ...rotulo(26), color: c.texto, textAlign: 'center' },
  vacioTexto: { color: c.suave, fontSize: tam(15), lineHeight: tam(21), textAlign: 'center' },
  aviso: { borderWidth: 1, borderRadius: radio.m, padding: 12, backgroundColor: c.campo },
  pantalla: { flex: 1, backgroundColor: c.fondo },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8, maxWidth: 680, width: '100%', alignSelf: 'center' },
  pantallaTitulo: { ...rotulo(36), color: c.texto },
  redondo: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.campo, alignItems: 'center', justifyContent: 'center' },
  redondoTexto: { color: c.texto, fontSize: tam(20), fontWeight: '900' },
  velo: { flex: 1, justifyContent: 'center', padding: 16 },
  dialogo: { backgroundColor: c.tarjeta, borderRadius: 24, padding: 22, gap: 10, maxWidth: 440, maxHeight: '100%', width: '100%', alignSelf: 'center' },
  dialogoCuerpo: { flexGrow: 0, flexShrink: 1 },
  dialogoTitulo: { ...rotulo(28), color: c.texto },
  dialogoMensaje: { color: c.suave, fontSize: tam(16), lineHeight: tam(22) },
});

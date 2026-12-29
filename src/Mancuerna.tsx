// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// La mancuerna del día: el icono de FORJA hecho progreso. Cada pareja de discos es una meta y se pone al rojo, de abajo arriba, según lo que
// llevas apuntado. Lo que mide es metal (esquinas vivas); lo que se toca es redondo.
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Datos, formatoNum } from './datos';
import { resumenDia } from './dia';
import { c, rotulo, tam } from './tema';

type Disco = { id: string; fraccion: number; color: string };

// Lo último que se vio de cada disco: al volver a Coach tras apuntar algo, sube desde ahí y se nota qué ha cambiado.
const vistos: Record<string, number> = {};
const seMueve = () => Platform.OS === 'web' && typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Brillo del acero visto de canto, más claro hacia el centro.
const ACERO = Platform.OS === 'web' ? ({ backgroundImage: `linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,${c.oscuro ? 0.1 : 0.4}) 45%, rgba(255,255,255,0))` } as object) : null;

const FORMA = [
  { ancho: 38, alto: 1 }, // entreno, el grande de dentro
  { ancho: 38, alto: 0.76 }, // proteína
  { ancho: 26, alto: 0.46 }, // agua, el de fuera
];

function Plato({ d, i, alto }: { d: Disco; i: number; alto: number }) {
  const [visto, setVisto] = useState(vistos[d.id] ?? 0);
  const f = seMueve() ? visto : d.fraccion;
  useEffect(() => {
    vistos[d.id] = d.fraccion;
    const t = setTimeout(() => setVisto(d.fraccion), 60 + i * 90); // un instante después de pintarse, para que se vea subir
    return () => clearTimeout(t);
  }, [d.id, d.fraccion, i]);
  const lleno = d.fraccion >= 1;
  return (
    <View style={[e.plato, ACERO, { flex: FORMA[i].ancho, height: alto * FORMA[i].alto }, lleno && (Platform.OS === 'web' ? ({ boxShadow: `0 0 20px ${d.color}4D` } as object) : null)]}>
      <View
        style={[
          { width: '100%', height: `${f * 100}%`, backgroundColor: d.color },
          Platform.OS === 'web' ? ({ backgroundImage: `linear-gradient(to top, rgba(0,0,0,${c.oscuro ? 0.34 : 0.16}), rgba(0,0,0,0) 70%)`, transition: 'height .8s cubic-bezier(.2,.8,.2,1)' } as object) : null,
          f > 0 && f < 1 && e.filo,
        ]}
      />
    </View>
  );
}

export function Mancuerna({ discos, alto = 136, forjado, etiqueta }: { discos: Disco[]; alto?: number; forjado?: boolean; etiqueta: string }) {
  const lado = discos.map((d, i) => <Plato key={d.id} d={d} i={i} alto={alto} />);
  return (
    <View role="img" accessibilityLabel={etiqueta} style={e.mancuerna}>
      {[...lado].reverse()}
      <View style={[e.barra, { height: alto * 0.13 }, forjado && { backgroundColor: c.oro }]} />
      {lado}
    </View>
  );
}

function Meta({ nombre, valor, de, color, onPress, lector }: { nombre: string; valor: string; de: string; color: string; onPress?: () => void; lector: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={lector} onPress={onPress} disabled={!onPress} style={({ pressed }) => [e.meta, pressed && { opacity: 0.6 }]}>
      <Text style={e.nombre}>{nombre}</Text>
      <Text style={[e.valor, { color }]}>{valor}</Text>
      <Text style={e.de}>{de}</Text>
    </Pressable>
  );
}

const litros = (ml: number) => formatoNum(Math.round(ml / 10) / 100);

export function MancuernaDelDia({ d, onComida, onEntreno }: { d: Datos; onComida: () => void; onEntreno: () => void }) {
  const { height } = useWindowDimensions();
  const { entreno, proteina, agua, forjado } = resumenDia(d);
  const g = Math.round(proteina.hecho);
  const series = `${entreno.hecho} ${entreno.hecho === 1 ? 'serie' : 'series'}`;
  const textos = {
    entreno: entreno.descanso ? 'Entreno: hoy descansas' : `Entreno: ${entreno.meta ? `${entreno.hecho} de ${entreno.meta} series` : series}`,
    proteina: `Proteína: ${g}${proteina.meta ? ` de ${proteina.meta}` : ''} gramos`,
    agua: `Agua: ${litros(agua.hecho)} de ${litros(agua.meta ?? 0)} litros`,
  };
  return (
    <View style={{ gap: 16 }}>
      <Mancuerna
        alto={Math.max(84, Math.min(136, Math.round(height * 0.16)))} // en un móvil bajo encoge, para que «Empezar» siga a la vista
        etiqueta={`Tu día. ${textos.entreno}. ${textos.proteina}. ${textos.agua}.`}
        forjado={forjado}
        discos={[
          { id: 'entreno', fraccion: entreno.fraccion, color: c.oro },
          { id: 'proteina', fraccion: proteina.fraccion, color: c.proteina },
          { id: 'agua', fraccion: agua.fraccion, color: c.agua },
        ]}
      />
      {forjado ? (
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Text style={e.forjado}>Día forjado</Text>
          <Text style={[e.de, { textAlign: 'center' }]}>{entreno.descanso ? 'Proteína y agua cumplidas, y hoy tocaba descansar.' : 'Entreno, proteína y agua: lo has cumplido todo.'}</Text>
        </View>
      ) : null}
      <View style={e.metas}>
        {entreno.descanso ? (
          <Meta nombre="Entreno" valor="Libre" de="hoy descansas" color={c.texto} onPress={onEntreno} lector={`${textos.entreno}. Ver tus rutinas`} />
        ) : (
          <Meta nombre="Entreno" valor={String(entreno.hecho)} de={entreno.meta ? `de ${entreno.meta} series` : entreno.hecho === 1 ? 'serie' : 'series'} color={c.oro} onPress={onEntreno} lector={`${textos.entreno}. Ver tus rutinas`} />
        )}
        <Meta nombre="Proteína" valor={String(g)} de={proteina.meta ? `de ${proteina.meta} g` : 'gramos'} color={c.proteina} onPress={onComida} lector={`${textos.proteina}. Apuntar en Comida`} />
        <Meta nombre="Agua" valor={litros(agua.hecho)} de={`de ${litros(agua.meta ?? 0)} l`} color={c.agua} onPress={onComida} lector={`${textos.agua}. Apuntar en Comida`} />
      </View>
    </View>
  );
}

const e = StyleSheet.create({
  mancuerna: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, width: '100%', maxWidth: 460, alignSelf: 'center', paddingHorizontal: 8 },
  plato: { backgroundColor: c.acero, borderRadius: 5, overflow: 'hidden', justifyContent: 'flex-end' },
  filo: { borderTopWidth: 2, borderTopColor: c.oscuro ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.9)' },
  barra: { flex: 104, backgroundColor: c.acero, marginHorizontal: -6 }, // el agarre entra por dentro de los discos grandes, como en el icono
  metas: { flexDirection: 'row', gap: 8 },
  meta: { flex: 1, minHeight: 44, alignItems: 'center' },
  nombre: { color: c.texto, fontSize: tam(14), fontWeight: '700', textAlign: 'center' },
  valor: { ...rotulo(42), textAlign: 'center' },
  de: { color: c.suave, fontSize: tam(14), lineHeight: tam(19), textAlign: 'center' },
  forjado: { ...rotulo(30), color: c.oro, textAlign: 'center' },
});

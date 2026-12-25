// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Avisos breves «Hecho · Deshacer» encima de la barra de pestañas. Se llaman desde cualquier pantalla con `avisar(…)`.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { c, tam } from './ui';

type AvisoBreve = { id: number; texto: string; deshacer?: () => void };
let numero = 0;
let mostrar: (a: AvisoBreve) => void = () => {};

export const avisar = (texto: string, deshacer?: () => void) => mostrar({ id: ++numero, texto, deshacer });

export function Avisos({ abajo }: { abajo: number }) {
  const [aviso, setAviso] = useState<AvisoBreve | null>(null);
  useEffect(() => {
    mostrar = setAviso;
    return () => {
      mostrar = () => {};
    };
  }, []);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.deshacer ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [aviso]);
  // El contenedor está siempre, aunque vacío: así los lectores de pantalla anuncian lo que aparece dentro.
  return (
    <View role="status" aria-live="polite" style={[e.sitio, { bottom: abajo }]} pointerEvents="box-none">
      {aviso ? (
        <View style={e.aviso}>
          <Text style={e.texto}>{aviso.texto}</Text>
          {aviso.deshacer ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Deshacer: ${aviso.texto}`}
              onPress={() => {
                aviso.deshacer?.();
                setAviso(null);
              }}
              style={({ pressed }) => [e.boton, pressed && { opacity: 0.6 }]}
            >
              <Text style={e.botonTexto}>Deshacer</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const e = StyleSheet.create({
  sitio: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 40 },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 520, width: '100%', minHeight: 52, backgroundColor: c.campo, borderRadius: 16, borderWidth: 1, borderColor: c.borde, paddingLeft: 16, paddingRight: 6, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  texto: { color: c.texto, fontSize: tam(15), lineHeight: tam(20), fontWeight: '700', flex: 1, paddingVertical: 10 },
  boton: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  botonTexto: { color: c.oro, fontSize: tam(15), fontWeight: '900' },
});

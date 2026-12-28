// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Piezas de la beta: etiqueta BETA, «Qué hay de nuevo», bienvenida y aviso de versión nueva.
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PRUEBAS } from './config';
import { Dialogo, Pantalla, Pildora, Tarjeta, c, tam } from './ui';
import { NOVEDADES, VERSION, marcarNovedadesVistas } from './version';

export const EtiquetaBeta = () => (
  <View style={[e.beta, PRUEBAS && { backgroundColor: '#FFB020' }]} accessibilityLabel={PRUEBAS ? 'Entorno de pruebas' : 'Versión beta'}>
    <Text style={[e.betaTexto, PRUEBAS && { color: '#111111' }]}>{PRUEBAS ? 'PRUEBAS' : 'BETA'}</Text>
  </View>
);

const ICONO = { nuevo: '✨', mejora: '⬆️', arreglo: '🔧' } as const;
const NOMBRE = { nuevo: 'Nuevo', mejora: 'Mejora', arreglo: 'Arreglo' } as const;

export function Novedades({ onCerrar }: { onCerrar: () => void }) {
  useEffect(() => {
    void marcarNovedadesVistas();
  }, []);
  return (
    <Pantalla titulo="Qué hay de nuevo" cerrar="Cerrar novedades" onCerrar={onCerrar}>
      <ScrollView contentContainerStyle={e.pagina}>
        <Text style={e.nota}>Estás usando FORJA BETA {VERSION}. Mejoramos la app cada pocas semanas con vuestras opiniones.</Text>
        {PRUEBAS ? <Text style={e.nota}>Esto es el entorno de pruebas. Usa otra base de datos: aquí no están tus datos ni tu cuenta de forjagym.app, y lo que hagas no les afecta.</Text> : null}
        {NOVEDADES.map((n) => (
          <Tarjeta key={n.version} destacada={n.version === VERSION}>
            <Text style={e.version}>{n.version} · {n.fecha}</Text>
            <Text style={e.nombre}>{n.titulo}</Text>
            {n.cambios.map((x) => (
              <Text key={x.texto} style={e.cambio}>{ICONO[x.tipo]} <Text style={{ fontWeight: '800' }}>{NOMBRE[x.tipo]}:</Text> {x.texto}</Text>
            ))}
          </Tarjeta>
        ))}
      </ScrollView>
    </Pantalla>
  );
}

// Primera apertura con la beta. Si ya había datos, se explica la copia automática que se guardó antes de tocar nada.
export function Bienvenida({ conDatos, onCopia, onCerrar }: { conDatos: boolean; onCopia: () => void; onCerrar: () => void }) {
  return (
    <Dialogo
      titulo="Bienvenido a FORJA BETA"
      si={conDatos ? 'Descargar copia ahora' : 'Entendido'}
      no={conDatos ? 'Entendido' : undefined}
      onSi={conDatos ? onCopia : onCerrar}
      onNo={conDatos ? onCerrar : undefined}
    >
      <Text style={e.cambio}>
        {conDatos
          ? 'Tus datos siguen aquí tal como los dejaste. Antes de nada hemos guardado una copia de seguridad dentro de este dispositivo (Ajustes → FORJA BETA). '
          : ''}
        Esta es una versión de pruebas: puede tener errores y la mejoramos cada pocas semanas con vuestras opiniones. Cuéntanos qué falla o qué te falta desde Ajustes → Ayuda y opiniones, y haz una copia de seguridad de vez en cuando.
      </Text>
    </Dialogo>
  );
}

export function BannerVersion({ obligatoria, onActualizar }: { obligatoria: boolean; onActualizar: () => void }) {
  return (
    <View style={[e.banner, obligatoria && { borderColor: c.oro }]} accessibilityRole="alert">
      <Text style={e.bannerTexto}>{obligatoria ? 'Esta versión de FORJA BETA ya no es compatible.' : 'Hay una versión nueva de FORJA BETA.'}</Text>
      <Pildora chica texto="Actualizar" onPress={onActualizar} />
    </View>
  );
}

const e = StyleSheet.create({
  beta: { backgroundColor: c.oro, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  betaTexto: { color: c.sobreOro, fontSize: tam(11), fontWeight: '900', letterSpacing: 1 },
  pagina: { padding: 16, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  nota: { color: c.suave, fontSize: tam(14), lineHeight: tam(20) },
  version: { color: c.suave, fontSize: tam(13), fontWeight: '800' },
  nombre: { color: c.texto, fontSize: tam(20), fontWeight: '900' },
  cambio: { color: c.texto, fontSize: tam(15), lineHeight: tam(22) },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: c.tarjeta, borderBottomWidth: 1, borderColor: c.borde },
  bannerTexto: { color: c.texto, fontSize: tam(14), fontWeight: '700', flex: 1 },
});

// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Botón para instalar Forja como app (Chrome en Android y ordenador) y guía para iPhone.
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Dialogo, Pildora, Tarjeta, c, tam } from './ui';

const yaInstalada = () =>
  Platform.OS !== 'web' || window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
// El iPad se presenta como un Mac: se distingue porque tiene pantalla táctil.
const esIphone = () => Platform.OS === 'web' && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

export function Instalar({ conCuenta, onCopia }: { conCuenta: boolean; onCopia: () => void }) {
  const [puede, setPuede] = useState(() => Platform.OS === 'web' && !!(window as any).__instalar);
  const [guia, setGuia] = useState(false);
  const [oculto, setOculto] = useState(() => {
    try {
      return yaInstalada() || localStorage.getItem('forja:no-instalar') === '1';
    } catch {
      return yaInstalada();
    }
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const listo = () => setPuede(true);
    const hecha = () => setOculto(true);
    window.addEventListener('forja-instalable', listo);
    window.addEventListener('appinstalled', hecha);
    return () => {
      window.removeEventListener('forja-instalable', listo);
      window.removeEventListener('appinstalled', hecha);
    };
  }, []);

  if (oculto || (!puede && !esIphone())) return null;

  const instalar = async () => {
    const ev = (window as any).__instalar;
    if (!ev) return setGuia(true);
    ev.prompt();
    const r = await ev.userChoice.catch(() => null);
    if (r?.outcome === 'accepted') setOculto(true);
    (window as any).__instalar = null;
    setPuede(false);
  };

  return (
    <Tarjeta>
      <Text style={e.titulo}>📲 Instala Forja en tu móvil</Text>
      <Text style={e.sub}>Con su icono, a pantalla completa y sin internet.</Text>
      <View style={e.botones}>
        <View style={{ flexGrow: 1 }}>
          <Pildora chica texto={esIphone() ? 'Cómo instalarla' : 'Instalar Forja'} onPress={esIphone() ? () => setGuia(true) : instalar} />
        </View>
        <Pildora
          chica
          tipo="neutro"
          texto="Ahora no"
          onPress={() => {
            try {
              localStorage.setItem('forja:no-instalar', '1');
            } catch {}
            setOculto(true);
          }}
        />
      </View>
      {guia ? (
        <Dialogo titulo="Instalar en iPhone" si="Entendido" onSi={() => setGuia(false)}>
          <Text style={e.paso}>1. Pulsa el botón Compartir (el cuadrado con la flecha hacia arriba ⬆️). En Safari está abajo; si no lo ves, abre antes el menú de esa barra (••• o ≡). En Chrome, arriba a la derecha.</Text>
          <Text style={e.paso}>2. Baja y elige «Añadir a pantalla de inicio». Si no sale, toca antes «Ver más».</Text>
          <Text style={e.paso}>3. Pulsa «Añadir». Forja aparecerá con su icono junto al resto de tus apps.</Text>
          <Text style={e.paso}>
            {conCuenta
              ? 'La primera vez que la abras desde el icono, entra con tu cuenta: tus datos aparecerán solos.'
              : '⚠️ En el iPhone, la app instalada guarda sus datos aparte de los de Safari: al abrirla la verás vacía. Antes de instalarla, crea una cuenta o guarda una copia aquí y restáurala después en la app (Coach → Copia de seguridad).'}
          </Text>
          {conCuenta ? null : <Pildora chica tipo="neutro" texto="Guardar una copia ahora" onPress={onCopia} />}
        </Dialogo>
      ) : null}
    </Tarjeta>
  );
}

const e = StyleSheet.create({
  titulo: { color: c.texto, fontSize: tam(19), fontWeight: '900' },
  sub: { color: c.suave, fontSize: tam(15), lineHeight: tam(21) },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  paso: { color: c.texto, fontSize: tam(16), lineHeight: tam(23) },
});

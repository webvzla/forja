// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Red de seguridad de toda la app: si algo inesperado falla al dibujar, en vez de una pantalla en blanco se ofrece volver a
// cargar y guardar una copia de los datos de este dispositivo. No envía nada a ningún sitio.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Component, ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { CLAVE } from './datos';
import { Aviso, Pildora, Titulo, c, tam } from './ui';
import { VERSION } from './version';
import { exportarCopia } from './web';

type Estado = { fallo: string | null; aviso: string | null };

export class RedDeSeguridad extends Component<{ children: ReactNode }, Estado> {
  state: Estado = { fallo: null, aviso: null };

  static getDerivedStateFromError(x: unknown): Partial<Estado> {
    return { fallo: x instanceof Error ? x.message : String(x) };
  }

  recargar = () => {
    if (Platform.OS === 'web') window.location.reload();
    else this.setState({ fallo: null, aviso: null });
  };

  copia = async () => {
    try {
      const datos = await AsyncStorage.getItem(CLAVE);
      if (!datos) return this.setState({ aviso: 'En este dispositivo no hay datos guardados.' });
      await exportarCopia(datos);
    } catch {
      this.setState({ aviso: 'No se ha podido guardar la copia. Vuelve a intentarlo.' });
    }
  };

  render() {
    const { fallo, aviso } = this.state;
    if (fallo === null) return this.props.children;
    return (
      <View style={e.raiz} accessibilityRole="alert">
        <View style={e.caja}>
          <Titulo>Algo ha fallado</Titulo>
          <Text style={e.texto}>FORJA se ha encontrado con un error y no puede seguir. Lo que habías registrado sigue guardado en este dispositivo.</Text>
          <Pildora texto="Volver a cargar" onPress={this.recargar} />
          {Platform.OS === 'web' ? <Pildora tipo="neutro" texto="Guardar una copia de mis datos" onPress={this.copia} /> : null}
          {aviso ? <Aviso texto={aviso} /> : null}
          <Text style={e.detalle} selectable>
            {VERSION} · {fallo.slice(0, 200)}
          </Text>
        </View>
      </View>
    );
  }
}

const e = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: c.fondo, justifyContent: 'center', padding: 20 },
  caja: { gap: 14, maxWidth: 440, width: '100%', alignSelf: 'center' },
  texto: { color: c.suave, fontSize: tam(16), lineHeight: tam(23) },
  detalle: { color: c.suave, fontSize: tam(13), lineHeight: tam(18) },
});

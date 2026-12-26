// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Botón o gesto «atrás» del móvil y del navegador: cierra lo último que se abrió (un diálogo, una pantalla) o vuelve a la pestaña
// de inicio, en vez de salir de la app.
//
// Cómo: mientras haya algo que cerrar, en el historial del navegador hay UNA entrada de más («centinela»). «Atrás» la gasta, se
// cierra lo de encima y, si queda algo, se vuelve a poner. Si ya no queda nada que cerrar, se sale de verdad.
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

// Lo que devuelve quien cierra: 'salir' = «si vuelves a ir atrás enseguida, sal de la app» (p. ej. en mitad de un entreno).
type Cerrar = () => void | 'salir';
const capas: Cerrar[] = [];
const enWeb = Platform.OS === 'web' && typeof window !== 'undefined' && !!window.history?.pushState;
const esCentinela = (estado: unknown) => !!estado && typeof estado === 'object' && (estado as { forja?: string }).forja === 'atras';
let puesto = enWeb && esCentinela(window.history.state); // al recargar la página, la entrada sigue en el historial

function poner() {
  if (!enWeb || puesto) return;
  window.history.pushState({ forja: 'atras' }, '');
  puesto = true;
}

if (enWeb)
  window.addEventListener('popstate', (e) => {
    if (esCentinela(e.state)) {
      puesto = true; // «adelante» del navegador
      return;
    }
    if (!puesto) return;
    puesto = false;
    const capa = capas[capas.length - 1];
    if (!capa) return window.history.back();
    // Se vuelve a poner cuando React ya ha quitado lo que se cerró.
    setTimeout(() => capas.length && poner(), capa() === 'salir' ? 3000 : 60);
  });

// `cerrar` es lo que pasa al ir atrás mientras el componente esté en pantalla; con `null` no hace nada.
export function useAtras(cerrar: Cerrar | null) {
  const ultima = useRef(cerrar);
  useEffect(() => {
    ultima.current = cerrar;
  });
  const activa = cerrar !== null;
  useEffect(() => {
    if (!activa || !enWeb) return;
    const capa = () => ultima.current?.();
    capas.push(capa);
    poner();
    return () => {
      capas.splice(capas.indexOf(capa), 1);
    };
  }, [activa]);
}

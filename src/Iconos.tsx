// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Iconos de línea propios (dibujados para FORJA, rejilla de 24). Son decorativos: el nombre lo pone siempre quien los usa.
import Svg, { Path } from 'react-native-svg';

const TRAZOS = {
  coach: 'M3.5 11.2 12 4l8.5 7.2M5.8 9.6V19a1 1 0 0 0 1 1h10.4a1 1 0 0 0 1-1V9.6M9.7 20v-5.2h4.6V20',
  rutinas: 'M3 12h18M6.8 7v10M17.2 7v10M4.4 9v6M19.6 9v6',
  comida: 'M7 3.5v17M4.2 3.5v4.7a2.8 2.8 0 0 0 5.6 0V3.5M17.2 20.5v-7M17.2 13.5c-2 0-3.2-1.6-3.2-4.6 0-3.2 1.4-5.4 3.2-5.4z',
  arena: 'M7.5 4h9v5.3a4.5 4.5 0 0 1-9 0zM7.5 5.8H4.2v1.4a3 3 0 0 0 3.5 3M16.5 5.8h3.3v1.4a3 3 0 0 1-3.5 3M12 13.8V17M8.3 20h7.4M9.5 20c0-1.8 1-3 2.5-3s2.5 1.2 2.5 3',
  progreso: 'M4 4v15a1 1 0 0 0 1 1h15M7.8 15.5l3.7-4.2 3 2.6 4.7-6M15.8 7.9h3.4v3.4',
  ajustes: 'M4 7h9.5M18.5 7H20M4 17h1.5M10.5 17H20M16 4.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8zM8 14.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8z',
} as const;

export type NombreIcono = keyof typeof TRAZOS;

export const Icono = ({ nombre, color, tam: t = 24 }: { nombre: NombreIcono; color: string; tam?: number }) => (
  <Svg width={t} height={t} viewBox="0 0 24 24" fill="none" aria-hidden>
    <Path d={TRAZOS[nombre]} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Datos INVENTADOS que necesitan las pruebas de navegador (antes eran archivos .json hechos a mano que no estaban en el repositorio).
import { claveDia, datosIniciales } from '../../src/datos.ts';
import { datosDemo } from '../../src/demo.ts';
import { generarPlan } from '../../src/reglas.ts';
import { lunesDeSemana } from '../../src/xp.ts';

const DIA = 86400000;
const perfil = {
  sexo: 'h', edad: 30, altura: 178, peso: 80, objetivo: 'musculo', objetivo2: null, dias: 3, diasSemana: [0, 2, 4], descargaHasta: null,
  nivel: 'intermedio', dificultad: 'intermedio', dificultadConfirmada: true, equipo: 'gym', enfasis: 'ninguno', ajusteKcal: 0, ultimaRevision: null,
};
const plan = (p = perfil) => generarPlan(p);
const base = (extra = {}) => ({ ...datosIniciales(), perfil, rutinas: plan(), ...extra });

// La demo sin nada hecho HOY: con el entreno y la proteína ya cumplidos no salen los botones de las misiones, y las pruebas
// fallaban según el día de la semana en que se ejecutaran. Se genera una vez: los identificadores no cambian entre peticiones.
const demo = (() => {
  const d = datosDemo();
  const hoy = claveDia();
  const { [hoy]: _hoy, ...comida } = d.comida;
  return { ...d, comida, sesiones: d.sesiones.filter((s) => claveDia(s.fecha) !== hoy) };
})();
// Seis días de entreno: hay baterías que hacen varios entrenos seguidos y Coach solo ofrece «Empezar» en los que faltan.
const seisDias = { ...perfil, dias: 6, diasSemana: [0, 1, 2, 3, 4, 5] };

// `semanas` semanas completas con `porSemana` entrenos; el peso sube en cada uno para que no parezcan estancados.
function historia(semanas, porSemana, sensacion) {
  const ejercicios = plan()[0].ejercicios.slice(0, 3).map((e) => e.nombre);
  const sesiones = [];
  for (let w = 1; w <= semanas; w++)
    for (let k = 0; k < porSemana; k++) {
      const t = new Date(lunesDeSemana(w) + k * 2 * DIA);
      t.setHours(12, 0, 0, 0);
      const peso = 40 + (semanas - w) * porSemana + k;
      sesiones.push({
        id: `prueba-${w}-${k}`, rutinaNombre: 'Cuerpo completo A', fecha: t.getTime(), minutos: 50, ...(sensacion ? { sensacion } : {}),
        ejercicios: ejercicios.map((nombre, i) => ({ nombre, series: Array.from({ length: 3 }, () => ({ peso: peso + i * 10, reps: 8 })) })),
      });
    }
  return sesiones.sort((a, b) => b.fecha - a.fecha);
}

export const escenarios = {
  demo: () => demo,
  // Un dispositivo con perfil y sin historial. En «dispositivos» lleva el mismo plan que la cuenta (es su segundo móvil).
  vacio: (bateria) => (bateria === 'dispositivos' ? { ...datosIniciales(), perfil: demo.perfil, rutinas: demo.rutinas } : base({ perfil: seisDias, rutinas: plan(seisDias) })),
  subir: () => base({ sesiones: historia(4, 3, 'facil') }),
  dolor: () => base({ sesiones: historia(4, 3, 'bien').map((s, i) => (i === 0 ? { ...s, dolor: true } : s)) }),
  bajar: () => base({ sesiones: historia(4, 3, 'duro') }),
  mantener: () => base({ sesiones: historia(4, 3) }),
  sin: () => base({ sesiones: historia(1, 2) }),
};

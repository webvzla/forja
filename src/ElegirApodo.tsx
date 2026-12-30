// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// El apodo de Arena: se pide al entrar a quien aún tiene el automático («Atleta-1A2B») y se puede cambiar desde el ranking y desde Amigos.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { e } from './Arena';
import { AYUDA_APODO, type PedirApodo, apodoAutomatico, apodoPreguntado, errorApodo, guardarApodo, mirarApodo } from './apodos';
import { apodoValido } from './competicion';
import { Aviso, Avatar, Campo, Cargando, Dialogo, Encabezado, Pildora, Tarjeta, c } from './ui';

// Lo que hay que enseñar antes de Arena: 'mirando' mientras se pregunta al servidor, los datos para pedirlo, o null (nada).
export function useApodo(conCuenta: boolean, enElMovil: string) {
  const [estado, setEstado] = useState<PedirApodo | 'mirando' | null>(conCuenta ? 'mirando' : null);
  useEffect(() => {
    if (!conCuenta) return;
    let vivo = true;
    const seguir = (x: PedirApodo | null) => vivo && setEstado((y) => (y === 'mirando' ? x : y));
    const t = setTimeout(() => seguir(null), 4000); // con mala cobertura no se hace esperar: ya se preguntará otro día
    mirarApodo(enElMovil).then(seguir, () => seguir(null)).finally(() => clearTimeout(t));
    return () => { vivo = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conCuenta]);
  return [estado, () => setEstado(null)] as const;
}

function useFormulario(inicial: string, errorInicial: string, onGuardado: (apodo: string) => void) {
  const [texto, setTexto] = useState(inicial);
  const [error, setError] = useState(errorInicial);
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    const a = texto.trim().replace(/\s+/g, ' ');
    if (guardando) return;
    if (!a) return setError('Escribe tu apodo.');
    if (!apodoValido(a)) return setError(AYUDA_APODO);
    setGuardando(true);
    try {
      await guardarApodo(a);
      onGuardado(a);
    } catch (x) {
      setError(errorApodo(x));
      setGuardando(false);
    }
  };
  return { texto, error, guardando, guardar, escribir: (x: string) => { setTexto(x); setError(''); } };
}

const Casilla = ({ f }: { f: ReturnType<typeof useFormulario> }) => (
  <>
    <Campo
      accessibilityLabel="Tu apodo en Arena"
      placeholder="Escribe tu apodo"
      maxLength={24}
      autoCorrect={false}
      autoCapitalize="words"
      autoComplete="off"
      returnKeyType="done"
      value={f.texto}
      onChangeText={f.escribir}
      onSubmitEditing={f.guardar}
    />
    {f.error ? <Aviso tipo="error" texto={f.error} /> : null}
  </>
);

export const MirandoApodo = () => <Tarjeta><Cargando texto="Entrando en Arena…" /></Tarjeta>;

// Pantalla «Elige tu apodo», en lugar de Arena.
export function ElegirApodo({ pedir, onElegido, onAhoraNo }: { pedir: PedirApodo; onElegido: (apodo: string) => void; onAhoraNo: () => void }) {
  const f = useFormulario(pedir.sugerido, pedir.error, onElegido);
  return (
    <Tarjeta>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
        <Avatar nombre={f.texto.trim() || '?'} tam={88} borde={c.oro} />
        <Encabezado estilo={[e.titulo, { textAlign: 'center' }]}>Elige tu apodo</Encabezado>
        <Text style={[e.sub, { textAlign: 'center' }]}>Así te verán los demás en Arena. No hace falta que sea tu nombre real, y tu correo no lo ve nadie.</Text>
      </View>
      <Casilla f={f} />
      <Pildora texto={f.guardando ? 'Guardando…' : 'Guardar apodo'} deshabilitado={f.guardando} onPress={f.guardar} />
      <Pildora chica tipo="neutro" texto="Ahora no" onPress={() => { void apodoPreguntado(); onAhoraNo(); }} />
      <Text style={[e.nota, { textAlign: 'center' }]}>Si no eliges ninguno, te verán como {pedir.actual}. Podrás cambiarlo cuando quieras aquí, en Arena.</Text>
    </Tarjeta>
  );
}

// «Te ven como Ana · Cambiar».
export function FilaApodo({ yo, onCambiado }: { yo: { id: string; apodo: string }; onCambiado: (apodo: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const automatico = apodoAutomatico(yo);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar nombre={yo.apodo} tam={42} />
        <View style={{ flex: 1 }}>
          <Text style={e.detalle}>Te ven como</Text>
          <Text style={e.nombre} numberOfLines={1}>{yo.apodo}</Text>
        </View>
        <Pildora chica tipo={automatico ? 'oro' : 'neutro'} texto={automatico ? 'Elegir apodo' : 'Cambiar'} etiqueta={automatico ? 'Elegir apodo' : 'Cambiar apodo'} onPress={() => setAbierto(true)} />
      </View>
      {abierto ? <CambiarApodo inicial={automatico ? '' : yo.apodo} onCerrar={() => setAbierto(false)} onCambiado={(a) => { setAbierto(false); onCambiado(a); }} /> : null}
    </>
  );
}

function CambiarApodo({ inicial, onCerrar, onCambiado }: { inicial: string; onCerrar: () => void; onCambiado: (apodo: string) => void }) {
  const f = useFormulario(inicial, '', onCambiado);
  return (
    <Dialogo titulo="¿Cómo quieres que te vean?" mensaje="Así te verán los demás en Arena. No hace falta que sea tu nombre real." si={f.guardando ? 'Guardando…' : 'Guardar'} no="Cancelar" onSi={f.guardar} onNo={onCerrar}>
      <Casilla f={f} />
    </Dialogo>
  );
}

"""Genera la voz grabada del coach: public/voz/coach-N.mp3 y src/vozPiezas.ts (dónde empieza y acaba cada pieza).

Solo hace falta si se añade un ejercicio al catálogo o una frase nueva a src/voz.ts. No se usa al compilar.

  pip install "sherpa-onnx<2" soundfile numpy        (y ffmpeg)
  Voz:    kokoro-multi-lang-v1_0.tar.bz2             de las publicaciones «tts-models» de k2-fsa/sherpa-onnx (Apache 2.0), locutor em_alex
  Oído:   sherpa-onnx-whisper-base.tar.bz2           de las publicaciones «asr-models» (comprueba que se entiende)
  node --import ./scripts/pruebas/registrar.mjs scripts/voz/ejercicios.mjs > ejercicios.json
  python scripts/voz/generar.py <carpeta con las dos cosas> ejercicios.json <número de versión>

Al cambiar las piezas, sube el número: el nombre del archivo es lo que hace que los móviles bajen la voz nueva.
"""
import difflib, json, pathlib, re, subprocess, sys, unicodedata
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import sherpa_onnx
import soundfile as sf

ALEX = 29  # locutor español de Kokoro 1.0
RAIZ = pathlib.Path(__file__).resolve().parents[2]
U = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve']
D = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']
numero = lambda n: U[n] if n < 30 else D[n // 10] + (f' y {U[n % 10]}' if n % 10 else '')
entero = lambda n: re.sub('[uú]n$', 'uno', numero(n)) if n % 10 == 1 and n != 11 else numero(n)
femenino = lambda n: re.sub('[uú]n$', 'una', numero(n)) if n % 10 == 1 and n != 11 else numero(n)


def piezas(ejercicios):
    p = {
        'activado': 'Cóuch por voz activado. Te aviso al acabar cada descanso.',
        'fin': 'Fin del descanso.', 'hecha': 'Serie hecha. Descansa,', 'todo': 'Has terminado todas las series. ¡Buen trabajo!',
        'siguiente': 'Siguiente ejercicio.', 'minuto': 'un minuto.', 'minutos': 'minutos.', 'segundos': 'segundos.',
        'k1': 'un kilo.', 'kilos': 'kilos.', 'd25': 'coma veinticinco kilos.', 'd5': 'coma cinco kilos.', 'd75': 'coma setenta y cinco kilos.',
        'coma': 'coma,', 'cero': 'cero,', 'repeticiones': 'repeticiones.', 'serie': 'Serie,', 'r1': 'Una repetición.',
        'c1': 'ciento,', 'cien': 'cien,',
    }
    for i, t in enumerate(['doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos']):
        p[f'c{i + 2}'] = t + ','
    for n in range(1, 100):
        p[f'n{n}'] = numero(n) + ','
        if n % 10 == 1 and n != 11:
            p[f'u{n}'], p[f'f{n}'] = entero(n) + ',', femenino(n) + ','
    # Enteras suenan mejor que por partes: lo que más se dice va grabado de una vez.
    for n in range(2, 101):
        p[f'k{n}'] = ('Cien' if n == 100 else numero(n).capitalize()) + ' kilos.'
    for n in range(15, 300, 15):
        if n % 60:
            p[f'sg{n}'] = ' '.join([['', 'ciento', 'doscientos'][n // 100], numero(n % 100)]).strip() + ' segundos.'
    for n in range(2, 6):
        p[f'm{n}'] = numero(n) + ' minutos.'
    for n in range(1, 13):
        p[f's{n}'] = f'Serie {entero(n)}.'
    for n in range(2, 31):
        p[f'r{n}'] = f'{femenino(n).capitalize()} repeticiones.'
    dicho = {'press': 'pres', 'curl': 'curl', 'crunch': 'cranch', 'dead bug': 'ded bag', 'goblet': 'góblet', 'pullover': 'pulóver'}
    for e in ejercicios:
        t = e['nombre']
        for a, b in dicho.items():
            t = re.sub(a, b, t, flags=re.I)
        p['e:' + e['clave']] = t[0].upper() + t[1:] + '.'
    return p


def llano(t):
    t = unicodedata.normalize('NFD', t.lower())
    t = ''.join(x for x in t if not unicodedata.combining(x))
    return re.sub('[^a-z0-9 ]', '', t).strip()


def tomas(trabajo):
    """Varias tomas de cada pieza; se queda la que mejor entiende el reconocedor de voz."""
    base, lote = trabajo
    v = next(pathlib.Path(base).rglob('voices.bin')).parent
    w = next(pathlib.Path(base).rglob('base-encoder.int8.onnx')).parent
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=str(v / 'model.onnx'), voices=str(v / 'voices.bin'), tokens=str(v / 'tokens.txt'), lexicon='', data_dir=str(v / 'espeak-ng-data'), dict_dir='', lang='es'), num_threads=1)))
    oido = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=str(w / 'base-encoder.int8.onnx'), decoder=str(w / 'base-decoder.int8.onnx'), tokens=str(w / 'base-tokens.txt'), language='es', num_threads=1)
    def suena(texto, velocidad):
        a = tts.generate(texto, sid=ALEX, speed=velocidad)
        x = np.array(a.samples, dtype=np.float32)
        i = np.where(np.abs(x) > 0.012)[0]
        x = x[max(0, i[0] - 500):i[-1] + 1000]
        return x / np.abs(x).max() * 0.92, a.sample_rate

    antes, hz = suena('Fin del descanso.', 1.0)  # el reconocedor necesita algo delante: una palabra suelta es muy corta
    sale = []
    for clave, texto in lote:
        mejor = (-1.0, None, '')
        espera = llano(texto)
        cifra = re.fullmatch(r'(?:sg|[nufrskm])(\d+)', clave)
        for intento in range(3):
            x, _ = suena(texto, 1.0 - 0.07 * intento)
            s = oido.create_stream()
            hueco = np.zeros(int(hz * 0.25), np.float32)
            s.accept_waveform(hz, np.concatenate([hueco, antes, hueco, x, hueco, hueco]))
            oido.decode_stream(s)
            oye = re.sub(r'^fin\w* (de|del|el|de el) ?descanso ?', '', llano(s.result.text))
            oye = re.sub(r'\b(\d)0 y (un|uno|una|\d)\b', lambda m: m[1] + (m[2] if m[2].isdigit() else '1'), oye)
            nota = difflib.SequenceMatcher(None, espera, oye).ratio()
            if cifra and re.search(rf'\b{cifra[1]}\b', oye):
                nota = 1.0
            if nota > mejor[0]:
                mejor = (nota, x, oye)
            if nota > 0.93:
                break
        sale.append((clave, texto, mejor[0], mejor[2], mejor[1], hz))
    return sale


if __name__ == '__main__':
    base, ejercicios, version = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
    p = list(piezas(ejercicios).items())
    partes = 4
    with ProcessPoolExecutor(partes) as ex:
        hechas = {t[0]: t for r in ex.map(tomas, [(base, p[i::partes]) for i in range(partes)]) for t in r}
    hz = hechas['fin'][5]
    hueco = np.zeros(int(hz * 0.3), np.float32)  # el MP3 desplaza el sonido unas centésimas: con hueco no se cuela la pieza de al lado
    trozos, sitio, t = [hueco], {}, len(hueco)
    for clave, _ in p:
        x = hechas[clave][4]
        sitio[clave] = [round(t / hz, 3), round((t + len(x)) / hz, 3)]
        trozos += [x, hueco]
        t += len(x) + len(hueco)
    destino = RAIZ / 'public' / 'voz'
    destino.mkdir(exist_ok=True)
    wav = pathlib.Path(base) / 'coach.wav'
    sf.write(wav, np.concatenate(trozos), hz)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-ac', '1', '-ar', '16000', '-b:a', '24k', str(destino / f'coach-{version}.mp3')], check=True)
    (RAIZ / 'src' / 'vozPiezas.ts').write_text(
        '// Generado por scripts/voz/generar.py: no lo cambies a mano. Segundos en los que empieza y acaba cada pieza de la voz grabada.\n'
        f"export const ARCHIVO_VOZ = 'voz/coach-{version}.mp3';\n"
        f'export const PIEZAS: Record<string, [number, number]> = {json.dumps(sitio, ensure_ascii=False, separators=(",", ":"))};\n', encoding='utf8')
    print(f'{len(p)} piezas, {t / hz:.0f} s, {(destino / f"coach-{version}.mp3").stat().st_size // 1024} KB')
    for clave, texto, nota, oye, _, _ in sorted(hechas.values(), key=lambda x: x[2]):
        if nota < 0.8:
            print(f'  {nota:.2f} {clave}: {texto} -> {oye}')

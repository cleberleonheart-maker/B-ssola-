import fs from 'fs';
import path from 'path';

const RAIZ = path.join(__dirname, '..');
const KOTLIN_DIR = path.join(
  RAIZ,
  'android',
  'app',
  'src',
  'main',
  'java',
  'com',
  'bussola',
  'app',
);

const ler = (arquivo: string): string =>
  fs.readFileSync(path.join(KOTLIN_DIR, arquivo), 'utf8');

const corpo = (
  fonte: string,
  assinatura: RegExp,
  limite: RegExp,
): string => {
  const inicio = fonte.search(assinatura);
  if (inicio < 0) {
    throw new Error(`Não encontrei a assinatura ${assinatura} no ficheiro Kotlin`);
  }
  const resto = fonte.slice(inicio);
  const fim = resto.search(limite);
  if (fim < 0) {
    throw new Error(`Não encontrei o fim do método de ${assinatura}`);
  }
  return resto.slice(0, fim);
};

const live = ler('LiveTrackingModule.kt');
const sos = ler('SosAlertService.kt');
const photo = ler('PhotoModule.kt');
const notes = fs.readFileSync(
  path.join(RAIZ, 'src', 'services', 'notesService.ts'),
  'utf8',
);
const tracks = fs.readFileSync(
  path.join(RAIZ, 'src', 'services', 'trackService.ts'),
  'utf8',
);

describe('o rumo do rastreio nos aparelhos com sensor geomagnético', () => {
  const sensorChanged = corpo(live, /override fun onSensorChanged\(/, /\n {2}\}/);

  it('o startCompass regista também o sensor geomagnético', () => {
    const compass = corpo(live, /private fun startCompass\(/, /\n {2}\}/);
    expect(compass).toContain('Sensor.TYPE_ROTATION_VECTOR');
    expect(compass).toContain('Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR');
    expect(compass).toContain('sm.registerListener(this, sensor,');
  });

  it('o onSensorChanged aceita os dois tipos de evento', () => {
    expect(sensorChanged).toContain('Sensor.TYPE_ROTATION_VECTOR');
    expect(sensorChanged).toContain('Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR');
    expect(sensorChanged).toContain(
      'SensorManager.getRotationMatrixFromVector(rotationMatrix, event.values)',
    );
  });

  it('o filtro exclui os outros sensores sem descartar o geomagnético', () => {
    const filtro = sensorChanged.match(/if \(([\s\S]*?)\) return/);
    expect(filtro).not.toBeNull();
    expect(filtro?.[1]).toContain('event.sensor.type != Sensor.TYPE_ROTATION_VECTOR');
    expect(filtro?.[1]).toContain(
      'event.sensor.type != Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR',
    );
    expect(filtro?.[1]).toContain('&&');
  });
});

describe('a contagem do SOS reentregue', () => {
  const comando = corpo(sos, /override fun onStartCommand\(/, /\n {2}\}/);

  it('cancela os ticks anteriores antes de repor a contagem', () => {
    const remover = comando.indexOf('handler.removeCallbacks(tick)');
    const repor = comando.indexOf('remaining = COUNTDOWN_SECONDS');
    const agendar = comando.indexOf('handler.postDelayed(tick, 1000L)');
    expect(remover).toBeGreaterThan(-1);
    expect(repor).toBeGreaterThan(remover);
    expect(agendar).toBeGreaterThan(repor);
  });

  it('mantém a promessa de 10 segundos', () => {
    expect(sos).toMatch(/const val COUNTDOWN_SECONDS = 10\b/);
    expect(comando).toContain('handler.postDelayed(tick, 1000L)');
  });
});

describe('as fotos das notas e das trilhas', () => {
  it('a câmara grava em filesDir e não em cacheDir', () => {
    const takePhoto = corpo(photo, /fun takePhoto\(/, /\n {2}\}/);
    expect(takePhoto).toContain('File(reactContext.filesDir, "photos")');
    expect(photo).not.toContain('cacheDir');
  });

  it('os serviços continuam a aceitar caminhos antigos e novos sem os filtrar', () => {
    for (const fonte of [notes, tracks]) {
      expect(fonte).toMatch(/photoPath: string \| null/);
      expect(fonte).not.toMatch(/photoPath[^;]*startsWith/);
    }
    expect(notes).toContain('photoPath: string | null');
    expect(tracks).toContain('photoPath: string | null');
    expect(tracks).toContain('pois: track.pois');
  });
});

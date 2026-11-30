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
const RES_DIR = path.join(RAIZ, 'android', 'app', 'src', 'main', 'res');

const ler = (p: string) => fs.readFileSync(p, 'utf8');

const corpoDe = (fonte: string, assinatura: RegExp): string => {
  const inicio = fonte.search(assinatura);
  if (inicio < 0) {
    throw new Error(`Não encontrei a assinatura ${assinatura} no ficheiro Kotlin`);
  }
  const resto = fonte.slice(inicio);
  const fim = resto.search(/\n {2}\}/);
  if (fim < 0) {
    throw new Error(`Não encontrei o fim do corpo de ${assinatura}`);
  }
  return resto.slice(0, fim);
};

const live = ler(path.join(KOTLIN_DIR, 'LiveTrackingModule.kt'));
const geofence = ler(path.join(KOTLIN_DIR, 'GeofenceModule.kt'));
const photo = ler(path.join(KOTLIN_DIR, 'PhotoModule.kt'));
const sos = ler(path.join(KOTLIN_DIR, 'SosAlertService.kt'));

describe('agentC — contratos nativos por leitura', () => {
  it('o rastreio aceita os dois sensores de rotação e não duplica o relógio de expiração', () => {
    expect(live).toContain('Sensor.TYPE_ROTATION_VECTOR');
    expect(live).toContain('Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR');

    const onSensorChanged = corpoDe(live, /override fun onSensorChanged\(/);
    expect(onSensorChanged).toContain('Sensor.TYPE_ROTATION_VECTOR');
    expect(onSensorChanged).toContain('Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR');

    const remove = live.indexOf('handler.removeCallbacks(expiryTick)');
    const post = live.indexOf(
      'handler.postDelayed(expiryTick, LiveTracking.EXPIRY_CHECK_MS)',
    );
    expect(remove).toBeGreaterThanOrEqual(0);
    expect(post).toBeGreaterThan(remove);
    expect(live).toContain('START_REDELIVER_INTENT');
  });

  it('a notificação do rastreio vem dos recursos de texto', () => {
    expect(live).toContain('R.string.live_active_text');
    for (const idioma of ['values', 'values-en', 'values-es']) {
      const xml = ler(path.join(RES_DIR, idioma, 'strings.xml'));
      expect(xml).toMatch(/<string name="live_active_text">/);
    }
  });

  it('a geocerca usa intenção imutável, verifica permissão e remove com removeProximityAlert', () => {
    expect(geofence).toContain('Manifest.permission.ACCESS_FINE_LOCATION');
    expect(geofence).toContain('Manifest.permission.ACCESS_COARSE_LOCATION');
    expect(geofence).toContain('PendingIntent.getBroadcast');
    expect(geofence).toContain('PendingIntent.FLAG_IMMUTABLE');
    expect(geofence).toContain('lm.removeProximityAlert(pi)');
    expect(geofence).not.toMatch(
      /@SuppressLint\("MissingPermission"\)\s*@ReactMethod\s*fun removeGeofence/,
    );
  });

  it('o texto da geocerca e o nome por omissão vêm dos recursos nos três idiomas', () => {
    expect(geofence).toContain('R.string.geofence_arrived_text');
    expect(geofence).toContain('R.string.geofence_generic_waypoint');
    for (const idioma of ['values', 'values-en', 'values-es']) {
      const xml = ler(path.join(RES_DIR, idioma, 'strings.xml'));
      expect(xml).toMatch(/<string name="geofence_arrived_text">/);
      expect(xml).toMatch(/<string name="geofence_generic_waypoint">/);
    }
  });

  it('a câmara usa FileProvider com permissão de escrita e limpa o pedido pendente', () => {
    expect(photo).toContain('File(reactContext.filesDir, "photos")');
    expect(photo).toContain('FileProvider.getUriForFile');
    expect(photo).toContain('Intent.FLAG_GRANT_WRITE_URI_PERMISSION');
    expect(photo).toContain('pendingPhotoFileRef.getAndSet(null)');
    expect(photo).toContain('private const val CAMERA_REQUEST = 4901');
    expect(photo).toContain('reactContext.addActivityEventListener');
    expect(photo).toContain('reactContext.removeActivityEventListener');
  });

  it('o SOS cancela o tick ao parar, espera 10 s e verifica SEND_SMS antes do envio', () => {
    const onStartCommand = corpoDe(sos, /override fun onStartCommand\(/);
    expect(onStartCommand).toContain('ACTION_CANCEL');
    expect(onStartCommand.indexOf('handler.removeCallbacks(tick)')).toBeLessThan(
      onStartCommand.indexOf('handler.postDelayed(tick, 1000L)'),
    );

    const parar = corpoDe(sos, /private fun parar\(/);
    expect(parar).toContain('handler.removeCallbacks(tick)');

    const enviar = corpoDe(sos, /private fun enviar\(/);
    expect(enviar.indexOf('temPermissaoSms()')).toBeLessThan(
      enviar.indexOf('SmsManager.getDefault().sendTextMessage'),
    );
    expect(sos).toContain('Manifest.permission.SEND_SMS');
    expect(sos).toContain('const val COUNTDOWN_SECONDS = 10');
    expect(sos).toContain('PendingIntent.FLAG_IMMUTABLE');
  });
});

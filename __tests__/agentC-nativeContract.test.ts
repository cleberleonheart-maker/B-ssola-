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

  it('a geocerca usa Play Services, intenção mutável e permissões completas', () => {
    expect(geofence).toContain('GeofencingClient');
    expect(geofence).toContain('GeofencingRequest.Builder');
    expect(geofence).toContain('client.addGeofences');
    expect(geofence).toContain('client.removeGeofences');
    expect(geofence).toContain('fun syncGeofences');
    expect(geofence).toContain('Manifest.permission.ACCESS_FINE_LOCATION');
    expect(geofence).toContain('Manifest.permission.ACCESS_BACKGROUND_LOCATION');
    expect(geofence).not.toContain('.addProximityAlert(');

    const pending = corpoDe(geofence, /fun pendingIntent\(context: Context\)/);
    expect(pending).toContain('PendingIntent.FLAG_MUTABLE');
    expect(pending).toContain('PendingIntent.FLAG_IMMUTABLE');
  });

  it('a geocerca valida as coordenadas antes de mexer no registo do Android', () => {
    const parse = corpoDe(geofence, /private fun parseItems\(/);
    expect(parse).toContain('latitude < -90.0');
    expect(parse).toContain('latitude > 90.0');
    expect(parse).toContain('longitude < -180.0');
    expect(parse).toContain('longitude > 180.0');
    expect(parse).toContain('radius <= 0f');

    const sync = corpoDe(geofence, /fun syncGeofences\(/);
    expect(sync).toContain('promise.reject("invalid_waypoint"');
  });

  it('a geocerca traduz o código do Android numa palavra que o app entende', () => {
    const codigo = corpoDe(geofence, /private fun codigoDoErro\(/);
    expect(codigo).toContain('GeofenceStatusCodes.GEOFENCE_TOO_MANY_GEOFENCES');
    expect(codigo).toContain('GeofenceStatusCodes.GEOFENCE_INSUFFICIENT_LOCATION_PERMISSION');
    expect(codigo).toContain('GeofenceStatusCodes.GEOFENCE_REQUEST_TOO_FREQUENT');
    expect(codigo).toContain('GeofenceStatusCodes.GEOFENCE_NOT_AVAILABLE');
    expect(codigo).toContain('"too_many"');
    expect(codigo).toContain('"no_permission"');
    expect(codigo).toContain('"too_frequent"');
    expect(codigo).toContain('"geofence_not_available"');
  });

  it('a sincronização é diferencial: só regista as cercas novas ou mudadas', () => {
    const sync = corpoDe(geofence, /fun syncGeofences\(/);
    expect(sync).toContain('val toAdd = desired.filter');
    expect(sync).toContain('previous.latitude != item.latitude');
    expect(sync).toContain('val stale = stored.map');
    expect(sync).toContain('client.removeGeofences(stale)');
    // Nada a fazer: não chama o Android.
    expect(sync).toContain('if (toAdd.isEmpty() && stale.isEmpty())');
  });

  it('as operações com o Android passam por uma fila, uma de cada vez', () => {
    expect(geofence).toContain('fun runExclusive(');
    expect(geofence).toContain('Executors.newSingleThreadExecutor');
    const add = corpoDe(geofence, /fun addGeofence\(/);
    expect(add).toContain('GeofenceBridge.runExclusive');
    const sync = corpoDe(geofence, /fun syncGeofences\(/);
    expect(sync).toContain('GeofenceBridge.runExclusive');
  });

  it('o registo do Android espera pelo intervalo mínimo entre pedidos', () => {
    expect(geofence).toContain('MIN_REQUEST_GAP_MS');
    expect(geofence).toContain('fun slotDelayMs');
    const sync = corpoDe(geofence, /fun syncGeofences\(/);
    expect(sync).toContain('GeofenceBridge.slotDelayMs');
    expect(sync).toContain('postDelayed');
  });

  it('o app sabe se o canal de notificações do aviso está bloqueado', () => {
    expect(geofence).toContain('fun notificationChannelEnabled');
    expect(geofence).toContain('NotificationManager.IMPORTANCE_NONE');
  });

  it('a geocerca avisa também à saída e cala-se fora da janela de horário', () => {
    // As transições ENTRAR e SAIR são as duas que o registo aceita (#137);
    // a janela aplíca-se na hora do disparo, porque o Play Services não tem
    // agendadores — fora dela a cerca não avisa e não regista.
    expect(geofence).toContain('Geofence.GEOFENCE_TRANSITION_EXIT');
    expect(geofence).toContain('fun inWindow(');
    expect(geofence).toContain('R.string.geofence_left_title');
    expect(geofence).toContain('R.string.geofence_left_text');

    const onReceive = corpoDe(geofence, /override fun onReceive\(/);
    expect(onReceive).toContain('Geofence.GEOFENCE_TRANSITION_ENTER');
    expect(onReceive).toContain('Geofence.GEOFENCE_TRANSITION_EXIT');
    expect(onReceive).toContain('GeofenceBridge.inWindow');
    expect(onReceive).toContain('GeofenceBridge.notifyDeparture');

    for (const idioma of ['values', 'values-en', 'values-es']) {
      const xml = ler(path.join(RES_DIR, idioma, 'strings.xml'));
      expect(xml).toMatch(/<string name="geofence_left_title">/);
      expect(xml).toMatch(/<string name="geofence_left_text">/);
    }
  });

  it('o histórico de chegadas regista precisão e bateria, com teto', () => {
    // O receptor corre com a app fechada: o registo é em disco, limitado aos
    // mais recentes, e traz a precisão do último fix e a bateria da hora (#138).
    expect(geofence).toContain('fun logEvent(');
    expect(geofence).toContain('HISTORY_MAX');
    expect(geofence).toContain('fun lastKnownAccuracy(');
    expect(geofence).toContain('BATTERY_PROPERTY_CAPACITY');
    expect(geofence).toContain('fun historyJson(');
    expect(geofence).toContain('fun getGeofenceHistory(');

    const onReceive = corpoDe(geofence, /override fun onReceive\(/);
    expect(onReceive).toContain('GeofenceBridge.logEvent');
  });

  it('mudar o aviso de saída obriga a voltar a registar a cerca', () => {
    // As transições ficam no registo do Play Services: radius/lat/lon já
    // re-registravam; `notifyExit` também tem de re-registar (#137).
    const sync = corpoDe(geofence, /fun syncGeofences\(/);
    expect(sync).toContain('previous.notifyExit != item.notifyExit');
  });

  it('a geocerca recupera depois do arranque e quando deixa de estar disponível', () => {
    expect(geofence).toContain('class GeofenceBootReceiver');
    expect(geofence).toContain('Intent.ACTION_BOOT_COMPLETED');
    expect(geofence).toContain('Intent.ACTION_MY_PACKAGE_REPLACED');
    expect(geofence).toContain('GeofenceStatusCodes.GEOFENCE_NOT_AVAILABLE');

    const manifest = ler(
      path.join(RAIZ, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
    );
    expect(manifest).toContain('android.permission.RECEIVE_BOOT_COMPLETED');
    expect(manifest).toContain('android:name=".GeofenceBootReceiver"');
    expect(manifest).toContain('android.intent.action.MY_PACKAGE_REPLACED');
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

  it('a foto lê e grava bytes em base64 para a nuvem, sanitizando o nome (ideia #113)', () => {
    expect(photo).toContain('import android.util.Base64');
    expect(photo).toContain('fun readPhoto(');
    expect(photo).toContain('fun writePhoto(');
    expect(photo).toContain('fun photoExists(');

    const read = corpoDe(photo, /fun readPhoto\(/);
    expect(read).toContain('removePrefix("file://")');
    expect(read).toContain('Base64.encodeToString');
    expect(read).toContain('Base64.NO_WRAP');
    expect(read).toContain('photo_not_found');

    const write = corpoDe(photo, /fun writePhoto\(/);
    expect(write).toContain('Base64.decode');
    expect(write).toContain('File(reactContext.filesDir, "photos")');
    // O nome vem da rede: tem de ficar dentro de photos, sem `../` nem path
    // traversal — daí o regex de sanitização e o teto de comprimento.
    expect(write).toContain('Regex("[^A-Za-z0-9._-]")');
    expect(write).toContain('.take(100)');
    expect(write).toContain('photo_write_error');

    // O download só corre quando a foto falta; existe para não reler bytes só
    // para decidir (ideia #113).
    const exists = corpoDe(photo, /fun photoExists\(/);
    expect(exists).toContain('.exists()');
    expect(exists).toContain('promise.resolve(false)');
  });

  it('a central de privacidade apaga só ficheiros de filesDir/photos (ideia #139)', () => {
    const clear = corpoDe(photo, /fun clearPhotos\(/);
    expect(clear).toContain('File(reactContext.filesDir, "photos")');
    expect(clear).toContain('it.isFile');
    expect(clear).toContain('file.delete()');
    expect(clear).toContain('photo_clear_error');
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

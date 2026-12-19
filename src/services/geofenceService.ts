import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

export type GeofenceInput = {
  id: string;
  name: string;
  title: string;
  latitude: number;
  longitude: number;
  radius: number;
  /** Avisa também quando se sai da cerca, não só quando se entra (#137). */
  notifyExit?: boolean;
  /** Corpo próprio da notificação, já traduzido em JS; vazio = padrão nativo. */
  text?: string | null;
  /** Janela de horário em minutos desde a meia-noite; null = 24 horas. */
  windowStartMin?: number | null;
  windowEndMin?: number | null;
};

/** O que o nativo grava no registo em disco de cada cerca. */
const paraPayload = (geo: GeofenceInput) => ({
  id: String(geo.id),
  name: String(geo.name),
  title: String(geo.title),
  latitude: geo.latitude,
  longitude: geo.longitude,
  radius: geo.radius,
  notifyExit: geo.notifyExit === true,
  text: geo.text ?? '',
  windowStart: geo.windowStartMin ?? -1,
  windowEnd: geo.windowEndMin ?? -1,
});

export const geofenceSupported = Platform.OS === 'android' && !!NativeModules.Geofence;

export const MAX_GEOFENCES = 100;

/**
 * O pedido nativo pode ficar à espera do intervalo entre registos (e de uma
 * operação anterior na fila do lado do Android). Passado esse tempo, a
 * promessa resolve como falha em vez de ficar pendurada para sempre.
 */
const NATIVE_TIMEOUT_MS = 120000;

let filaSync: Promise<void> = Promise.resolve();

export type GeofenceFailure =
  | 'unsupported'
  | 'no_play_services'
  | 'no_permission'
  | 'no_background_permission'
  | 'notification_denied'
  | 'notification_blocked'
  | 'too_many'
  | 'too_many_no_fix'
  | 'too_frequent'
  | 'geofence_not_available'
  | 'invalid_waypoint'
  | 'timeout'
  | 'native_error';

export type GeofenceResult =
  | { ok: true }
  | { ok: false; reason: GeofenceFailure; detail?: string };

export type GeofenceReadiness = {
  fineLocation: boolean;
  backgroundLocation: boolean;
  notifications: boolean;
  /** O canal de notificações do aviso de chegada não está bloqueado. */
  channel: boolean;
};

/** O que aconteceu quando o app pediu a localização em segundo plano. */
export type BackgroundLocationOutcome = 'granted' | 'denied' | 'settings';

const RAZAO_POR_CODIGO: Record<string, GeofenceFailure> = {
  no_play_services: 'no_play_services',
  no_permission: 'no_permission',
  no_background_permission: 'no_background_permission',
  too_many: 'too_many',
  too_frequent: 'too_frequent',
  geofence_not_available: 'geofence_not_available',
  invalid_waypoint: 'invalid_waypoint',
  timeout: 'timeout',
};

const codigoDoErro = (error: unknown): string | null => {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return null;
};

const erroComoResultado = (error: unknown): GeofenceResult => {
  const codigo = codigoDoErro(error);
  const razao = codigo ? RAZAO_POR_CODIGO[codigo] ?? 'native_error' : 'native_error';
  return {
    ok: false,
    reason: razao,
    detail: error instanceof Error ? error.message : String(error),
  };
};

type AndroidPermission = Parameters<typeof PermissionsAndroid.check>[0];

const temPermissao = async (permission: AndroidPermission): Promise<boolean> => {
  try {
    return await PermissionsAndroid.check(permission);
  } catch {
    return false;
  }
};

/**
 * O pedido nativo pode ficar pendurado — o nativo espera o intervalo entre
 * registos antes de falar com o Android. Passado esse tempo, a promessa
 * resolve como falha em vez de ficar pendurada para sempre.
 */
const comTempo = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        Object.assign(new Error('O pedido ao Android demorou demasiado tempo'), {
          code: 'timeout',
        }),
      );
    }, ms);
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

export const getGeofenceReadiness = async (): Promise<GeofenceReadiness> => {
  if (Platform.OS !== 'android') {
    return {
      fineLocation: false,
      backgroundLocation: false,
      notifications: false,
      channel: false,
    };
  }
  const fineLocation = await temPermissao(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  );
  const backgroundLocation =
    Platform.Version < 29
      ? fineLocation
      : await temPermissao(PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION);
  const notifications =
    Platform.Version < 33
      ? true
      : await temPermissao(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  let channel = true;
  try {
    if (typeof NativeModules.Geofence?.notificationChannelEnabled === 'function') {
      channel = await NativeModules.Geofence.notificationChannelEnabled();
    }
  } catch {
    channel = true;
  }
  return { fineLocation, backgroundLocation, notifications, channel };
};

export const requestNotificationPermission = async (): Promise<boolean> => {
  if (!geofenceSupported) return true;
  if (Platform.OS === 'android' && Platform.Version < 33) return true;
  try {
    const status = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    return status === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
};

/**
 * Pede a localização em segundo plano.
 *
 * Do Android 11 em diante o sistema não mostra diálogo nenhum: o utilizador
 * tem de ir às definições da app e escolher "Permitir sempre". Por isso o
 * resultado distingue esse caso — o app tem de o levar lá em vez de insistir
 * num pedido que não aparece.
 */
export const requestBackgroundLocation = async (): Promise<BackgroundLocationOutcome> => {
  if (Platform.OS !== 'android') return 'denied';
  if (Platform.Version < 29) return 'granted';
  const permission = PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION;
  try {
    if (await PermissionsAndroid.check(permission)) return 'granted';
    const status = await PermissionsAndroid.request(permission);
    if (status === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
    if (Platform.Version >= 30) return 'settings';
    return 'denied';
  } catch {
    return 'denied';
  }
};

export const addGeofence = async (geo: GeofenceInput): Promise<GeofenceResult> => {
  if (!geofenceSupported) return { ok: false, reason: 'unsupported' };
  try {
    await comTempo(
      NativeModules.Geofence.addGeofence(
        String(geo.id),
        String(geo.name),
        String(geo.title),
        geo.latitude,
        geo.longitude,
        geo.radius,
        geo.notifyExit === true,
        geo.text ?? '',
        geo.windowStartMin ?? -1,
        geo.windowEndMin ?? -1,
      ),
      NATIVE_TIMEOUT_MS,
    );
    return { ok: true };
  } catch (error) {
    return erroComoResultado(error);
  }
};

export const syncGeofences = (
  geofences: GeofenceInput[],
): Promise<GeofenceResult> => {
  const run = filaSync.then(async (): Promise<GeofenceResult> => {
    if (!geofenceSupported) return { ok: false, reason: 'unsupported' };
    if (geofences.length > MAX_GEOFENCES) {
      return { ok: false, reason: 'too_many' };
    }
    try {
      await comTempo(
        NativeModules.Geofence.syncGeofences(geofences.map(paraPayload)),
        NATIVE_TIMEOUT_MS,
      );
      return { ok: true };
    } catch (error) {
      return erroComoResultado(error);
    }
  });
  filaSync = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
};

export const removeGeofence = async (id: string): Promise<void> => {
  if (!geofenceSupported) return;
  await NativeModules.Geofence.removeGeofence(String(id));
};

/** Entrou ou saiu de uma cerca (ideia #138). */
export type GeofenceEventType = 'enter' | 'exit';

/**
 * Um evento do histórico de chegadas, gravado pelo receptor nativo quando a
 * cerca dispara — mesmo com a app fechada. Vive no registo em disco do
 * Android, limitado aos mais recentes, e só se lê daqui.
 */
export type GeofenceEvent = {
  id: string;
  name: string;
  type: GeofenceEventType;
  /** Epoch ms do disparo. */
  at: number;
  /** Precisão do último fix conhecido, em metros; null quando se ignora. */
  accuracy: number | null;
  /** Bateria do aparelho na hora (0–100); null quando se ignora. */
  battery: number | null;
};

const eventoComo = (item: unknown): GeofenceEvent | null => {
  if (!item || typeof item !== 'object') return null;
  const e = item as Record<string, unknown>;
  const at = typeof e.at === 'number' && Number.isFinite(e.at) ? e.at : 0;
  if (at <= 0) return null;
  const accuracy =
    typeof e.accuracy === 'number' && Number.isFinite(e.accuracy) && e.accuracy > 0
      ? e.accuracy
      : null;
  const battery =
    typeof e.battery === 'number' &&
    Number.isInteger(e.battery) &&
    e.battery >= 0 &&
    e.battery <= 100
      ? e.battery
      : null;
  return {
    id: typeof e.id === 'string' ? e.id : '',
    name: typeof e.name === 'string' ? e.name : '',
    type: e.type === 'exit' ? 'exit' : 'enter',
    at,
    accuracy,
    battery,
  };
};

/**
 * O histórico de chegadas, do mais recente para o mais antigo. Vazio fora do
 * Android ou quando o módulo nativo não responde — é um extra, não pode
 * partir o ecrã que o mostra.
 */
export const getGeofenceHistory = async (): Promise<GeofenceEvent[]> => {
  if (!geofenceSupported) return [];
  try {
    const raw = await NativeModules.Geofence.getGeofenceHistory();
    if (!Array.isArray(raw)) return [];
    return raw
      .map(eventoComo)
      .filter((e): e is GeofenceEvent => e !== null);
  } catch {
    return [];
  }
};

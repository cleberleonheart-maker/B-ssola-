import Geolocation, {
  type GeolocationOptions,
} from '@react-native-community/geolocation';
import { PermissionsAndroid, Platform, Linking } from 'react-native';
import { createTranslator, type Lang, type Translator } from '../i18n/strings';
import { migrateKey } from '../utils/storage';
import { cacheFix } from './sosSender';

export type PermissionStatus = 'granted' | 'denied';

const LANG_KEY = '@bussola/kefera/lang';
const LEGACY_LANG_KEY = '@bussola/virgin/lang';

const LOCATION_PERMISSIONS = [
  PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
];

const translatorFor = async (t?: Translator): Promise<Translator> => {
  if (t) return t;
  try {
    const stored = await migrateKey(LEGACY_LANG_KEY, LANG_KEY);
    if (stored) return createTranslator(stored as Lang);
  } catch {
    return createTranslator('pt');
  }
  return createTranslator('pt');
};

const localized = (t: Translator, key: string, fallback: string): string => {
  const text = t(key);
  return text === key ? t(fallback) : text;
};

export const checkLocationPermission = async (): Promise<PermissionStatus> => {
  if (Platform.OS !== 'android') return 'granted';
  try {
    for (const permission of LOCATION_PERMISSIONS) {
      if (await PermissionsAndroid.check(permission)) return 'granted';
    }
    return 'denied';
  } catch {
    return 'denied';
  }
};

export const requestLocationPermission = async (
  t?: Translator,
): Promise<PermissionStatus> => {
  if (Platform.OS !== 'android') return 'granted';
  const translate = await translatorFor(t);
  const rationale = {
    title: translate('locgate_need_title'),
    message: translate('locgate_need_body'),
    buttonNeutral: localized(translate, 'locgate_later', 'ui_locgate_again'),
    buttonNegative: localized(translate, 'locgate_cancel', 'ui_wp_cancel'),
    buttonPositive: translate('locgate_allow'),
  };
  try {
    for (const permission of LOCATION_PERMISSIONS) {
      const result = await PermissionsAndroid.request(permission, rationale);
      if (result === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
    }
    return 'denied';
  } catch {
    return 'denied';
  }
};

export const openLocationSettings = () => {
  void Linking.openSettings();
};

export type LocationFix = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  altitude: number | null;
  speed: number | null;
  provider: string | null;
  updatedAt: number | null;
  /** Rumo sobre o solo em graus do norte verdadeiro, quando o GPS informa. */
  heading: number | null;
};

export type LocationMode = 'satellite' | 'network' | 'tower';

export type WatchOptions = {
  mode: LocationMode;
  distanceFilter?: number;
  relaxed?: boolean;
};

/**
 * A posição que o módulo de geolocalização devolve.
 *
 * O tipo oficial (`GeolocationResponse`) não declara `provider`, mas o
 * payload pode trazê-lo; aqui fica opcional para não perder esse dado.
 */
type GeolocationPosition = {
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    altitude: number | null;
    speed: number | null;
    heading: number | null;
    provider?: string | null;
  };
  timestamp: number;
};

const toFix = (position: GeolocationPosition): LocationFix => ({
  latitude: position.coords.latitude,
  longitude: position.coords.longitude,
  accuracy: position.coords.accuracy ?? null,
  altitude: position.coords.altitude ?? null,
  speed: position.coords.speed ?? null,
  provider: position.coords.provider ?? null,
  updatedAt: position.timestamp ?? Date.now(),
  heading:
    typeof position.coords.heading === 'number' && position.coords.heading >= 0
      ? position.coords.heading
      : null,
});

const buildOptions = (opts: WatchOptions): GeolocationOptions => {
  const sat = opts.mode === 'satellite';
  const tower = opts.mode === 'tower';
  const relaxed = !!opts.relaxed;
  return {
    enableHighAccuracy: sat,
    distanceFilter:
      opts.distanceFilter ?? (relaxed ? (sat ? 20 : 50) : sat ? 1 : 10),
    timeout: tower ? 8000 : 15000,
    maximumAge: tower ? 30000 : sat ? 1000 : 5000,
    interval: relaxed ? (sat ? 20000 : tower ? 40000 : 30000) : sat ? 5000 : tower ? 15000 : 10000,
  };
};

export const watchLocation = (
  opts: WatchOptions,
  onFix: (fix: LocationFix) => void,
  onError: (error: Error) => void,
): (() => void) => {
  const watchId = Geolocation.watchPosition(
    position => {
      const fix = toFix(position);
      // O modo de assalto (ideia #107) dispara o aviso com a app fechada: o
      // nativo precisa da última posição conhecida.
      void cacheFix(fix);
      onFix(fix);
    },
    error => onError(new Error(error.message)),
    buildOptions(opts),
  );

  return () => Geolocation.clearWatch(watchId);
};

export const getLocationOnce = (
  opts: WatchOptions,
  onFix: (fix: LocationFix) => void,
  onError: (error: Error) => void,
) => {
  Geolocation.getCurrentPosition(
    position => {
      const fix = toFix(position);
      void cacheFix(fix);
      onFix(fix);
    },
    error => onError(new Error(error.message)),
    buildOptions(opts),
  );
};
import AsyncStorage from '@react-native-async-storage/async-storage';
import { cacheEmergencyContact } from './sosSender';
import { DEFAULT_DECLINATION, type Declination } from '../utils/declination';
import {
  FIX_STALE_DEFAULT_MIN,
  clampFixStaleMinutes,
} from '../utils/fixQuality';
import {
  DEFAULT_CHECK_IN_INTERVAL_MINUTES,
  clampCheckInInterval,
} from '../utils/checkIn';
import type { UnitSystem } from '../utils/units';
import type { AxisConfirmation } from '../utils/sensorDiagnostics';

export type AppMode = 'full' | 'minimal' | 'adventure';
export type DisplayMode =
  | 'compass'
  | 'level'
  | 'ar'
  | 'camera'
  | 'metal'
  | 'theodolite'
  | 'emf'
  | 'sun'
  | 'wind'
  | 'track'
  | 'map'
  | 'notes'
  | 'height'
  | 'car'
  | 'tri'
  | 'odometer'
  | 'selftest'
  | 'diag'
  | 'cadence'
  | 'clinometer';

export type WindCal = { zero: number; strong: number };

/** Todos os modos de ecrã, pela ordem em que o menu os mostra. */
export const DISPLAY_MODES: DisplayMode[] = [
  'compass',
  'level',
  'ar',
  'camera',
  'metal',
  'theodolite',
  'emf',
  'sun',
  'wind',
  'track',
  'map',
  'notes',
  'height',
  'car',
  'tri',
  'odometer',
  'selftest',
  'diag',
  'cadence',
  'clinometer',
];

const DECLINATION_KEY = '@bussola/declination';
const APP_MODE_KEY = '@bussola/appMode';
const DISPLAY_MODE_KEY = '@bussola/displayMode';
const VOICE_GUIDE_KEY = '@bussola/voiceGuide';
const WIND_CAL_KEY = '@bussola/windCal';
const VIRTUAL_WP_KEY = '@bussola/virtualWp';
const USE_MILS_KEY = '@bussola/useMils';
const UNIT_SYSTEM_KEY = '@bussola/unitSystem';
const CADENCE_BPM_KEY = '@bussola/cadenceBpm';
const CADENCE_MODE_KEY = '@bussola/cadenceMode';
const KEEP_AWAKE_KEY = '@bussola/keepAwake';
const TILT_INVERTED_KEY = '@bussola/tiltInverted';

export const CADENCE_BPM = { min: 90, max: 160, step: 5, fallback: 120 } as const;

export type CadenceMode = 'timer' | 'step';

export const CADENCE_MODE = { fallback: 'timer' } as const;

export const clampBpm = (value: number) =>
  Math.min(
    CADENCE_BPM.max,
    Math.max(CADENCE_BPM.min, Math.round(value / CADENCE_BPM.step) * CADENCE_BPM.step),
  );

export const DEFAULT_WIND_CAL: WindCal = { zero: 0.015, strong: 0.22 };

export const loadDeclination = async (): Promise<Declination> => {
  try {
    const raw = await AsyncStorage.getItem(DECLINATION_KEY);
    if (!raw) return DEFAULT_DECLINATION;
    const parsed = JSON.parse(raw) as Partial<Declination>;
    return {
      enabled: parsed.enabled ?? DEFAULT_DECLINATION.enabled,
      degrees: Number(parsed.degrees ?? DEFAULT_DECLINATION.degrees),
    };
  } catch {
    return DEFAULT_DECLINATION;
  }
};

export const saveDeclination = async (decl: Declination) => {
  await AsyncStorage.setItem(DECLINATION_KEY, JSON.stringify(decl));
};

export const loadAppMode = async (): Promise<AppMode> => {
  try {
    const raw = await AsyncStorage.getItem(APP_MODE_KEY);
    return raw === 'minimal' || raw === 'adventure' ? raw : 'full';
  } catch {
    return 'full';
  }
};

export const saveAppMode = async (mode: AppMode) => {
  await AsyncStorage.setItem(APP_MODE_KEY, mode);
};

export const loadDisplayMode = async (): Promise<DisplayMode> => {
  try {
    const raw = await AsyncStorage.getItem(DISPLAY_MODE_KEY);
    return DISPLAY_MODES.includes(raw as DisplayMode)
      ? (raw as DisplayMode)
      : 'compass';
  } catch {
    return 'compass';
  }
};

export const saveDisplayMode = async (mode: DisplayMode) => {
  await AsyncStorage.setItem(DISPLAY_MODE_KEY, mode);
};

export const loadCadenceBpm = async (): Promise<number> => {
  try {
    const raw = await AsyncStorage.getItem(CADENCE_BPM_KEY);
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampBpm(parsed) : CADENCE_BPM.fallback;
  } catch {
    return CADENCE_BPM.fallback;
  }
};

export const saveCadenceBpm = async (bpm: number) => {
  await AsyncStorage.setItem(CADENCE_BPM_KEY, String(clampBpm(bpm)));
};

export const loadCadenceMode = async (): Promise<CadenceMode> => {
  try {
    const raw = await AsyncStorage.getItem(CADENCE_MODE_KEY);
    return raw === 'step' || raw === 'timer' ? raw : CADENCE_MODE.fallback;
  } catch {
    return CADENCE_MODE.fallback;
  }
};

export const saveCadenceMode = async (mode: CadenceMode) => {
  await AsyncStorage.setItem(CADENCE_MODE_KEY, mode);
};

export const loadVoiceGuide = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(VOICE_GUIDE_KEY)) === '1';
  } catch {
    return false;
  }
};

export const saveVoiceGuide = async (enabled: boolean) => {
  await AsyncStorage.setItem(VOICE_GUIDE_KEY, enabled ? '1' : '0');
};

export const loadTiltInverted = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(TILT_INVERTED_KEY)) === '1';
  } catch {
    return false;
  }
};

export const saveTiltInverted = async (inverted: boolean) => {
  await AsyncStorage.setItem(TILT_INVERTED_KEY, inverted ? '1' : '0');
};

export type TheodoliteMark = { hr: number; vr: number } | null;
export type TheodoliteMarks = { a: TheodoliteMark; b: TheodoliteMark };

const THEODOLITE_MARKS_KEY = '@bussola/theodoliteMarks';

const parseMark = (raw: unknown): TheodoliteMark => {
  if (raw === null || typeof raw !== 'object') return null;
  const m = raw as { hr?: unknown; vr?: unknown };
  return typeof m.hr === 'number' &&
    typeof m.vr === 'number' &&
    Number.isFinite(m.hr) &&
    Number.isFinite(m.vr)
    ? { hr: m.hr, vr: m.vr }
    : null;
};

/**
 * As marcas A/B do teodolito sobrevivem à troca de modo: em campo, ir
 * espreitar a bússola com uma medição feita não pode custar a medição.
 */
export const loadTheodoliteMarks = async (): Promise<TheodoliteMarks> => {
  try {
    const raw = await AsyncStorage.getItem(THEODOLITE_MARKS_KEY);
    if (!raw) return { a: null, b: null };
    const parsed = JSON.parse(raw) as { a?: unknown; b?: unknown };
    return { a: parseMark(parsed.a), b: parseMark(parsed.b) };
  } catch {
    return { a: null, b: null };
  }
};

export const saveTheodoliteMarks = async (
  marks: TheodoliteMarks,
): Promise<void> => {
  try {
    await AsyncStorage.setItem(THEODOLITE_MARKS_KEY, JSON.stringify(marks));
  } catch {
    // persistência é best-effort
  }
};

export const loadWindCal = async (): Promise<WindCal> => {
  try {
    const raw = await AsyncStorage.getItem(WIND_CAL_KEY);
    if (!raw) return DEFAULT_WIND_CAL;
    const parsed = JSON.parse(raw) as Partial<WindCal>;
    return {
      zero: Number(parsed.zero ?? DEFAULT_WIND_CAL.zero),
      strong: Number(parsed.strong ?? DEFAULT_WIND_CAL.strong),
    };
  } catch {
    return DEFAULT_WIND_CAL;
  }
};

export const saveWindCal = async (cal: WindCal) => {
  await AsyncStorage.setItem(WIND_CAL_KEY, JSON.stringify(cal));
};

export const loadVirtualWp = async (): Promise<string | null> => {
  try {
    const raw = await AsyncStorage.getItem(VIRTUAL_WP_KEY);
    return raw || null;
  } catch {
    return null;
  }
};

export const saveVirtualWp = async (id: string | null) => {
  if (id == null) {
    await AsyncStorage.removeItem(VIRTUAL_WP_KEY);
  } else {
    await AsyncStorage.setItem(VIRTUAL_WP_KEY, id);
  }
};

export const loadUseMils = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(USE_MILS_KEY)) === '1';
  } catch {
    return false;
  }
};

export const saveUseMils = async (enabled: boolean) => {
  await AsyncStorage.setItem(USE_MILS_KEY, enabled ? '1' : '0');
};

export const loadUnitSystem = async (): Promise<UnitSystem> => {
  try {
    return (await AsyncStorage.getItem(UNIT_SYSTEM_KEY)) === 'imperial'
      ? 'imperial'
      : 'metric';
  } catch {
    return 'metric';
  }
};

export const saveUnitSystem = async (units: UnitSystem) => {
  await AsyncStorage.setItem(UNIT_SYSTEM_KEY, units);
};

export const loadKeepAwake = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(KEEP_AWAKE_KEY)) === '1';
  } catch {
    return false;
  }
};

export const saveKeepAwake = async (enabled: boolean) => {
  await AsyncStorage.setItem(KEEP_AWAKE_KEY, enabled ? '1' : '0');
};

const LIVE_DURATION_KEY = '@bussola/liveDuration';

/**
 * Opções de duração do rastreio ao vivo, em minutos.
 *
 * O rastreio era fixo em 30 min. Uma trilha longa precisa de mais, e um recado
 * rápido não precisa de manter a posição exposta meia hora. O mínimo é o que
 * `startLiveShare` já aceita (`Math.max(5, minutes)`).
 */
export const LIVE_DURATION_OPTIONS = [15, 30, 60, 120] as const;
export type LiveDuration = (typeof LIVE_DURATION_OPTIONS)[number];
export const DEFAULT_LIVE_DURATION: LiveDuration = 30;

const isLiveDuration = (v: number): v is LiveDuration =>
  (LIVE_DURATION_OPTIONS as readonly number[]).includes(v);

export const loadLiveDuration = async (): Promise<LiveDuration> => {
  try {
    const raw = Number(await AsyncStorage.getItem(LIVE_DURATION_KEY));
    return isLiveDuration(raw) ? raw : DEFAULT_LIVE_DURATION;
  } catch {
    return DEFAULT_LIVE_DURATION;
  }
};

export const saveLiveDuration = async (minutes: LiveDuration) => {
  await AsyncStorage.setItem(LIVE_DURATION_KEY, String(minutes));
};

const LOCK_PIN_KEY = '@bussola/lockPin';

export const loadLockPin = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(LOCK_PIN_KEY);
  } catch {
    return null;
  }
};

export const saveLockPin = async (pin: string) => {
  await AsyncStorage.setItem(LOCK_PIN_KEY, pin);
};

export const clearLockPin = async () => {
  await AsyncStorage.removeItem(LOCK_PIN_KEY);
};

const LOCK_BIOMETRIC_KEY = '@bussola/lockBiometric';

/**
 * A biometria entra ligada: quem define um PIN e tem o telemóvel com digital
 * registada espera é que a impressão destranque o app. Quem não quiser, desliga
 * em Configurações e fica só com o PIN.
 */
export const loadLockBiometric = async (): Promise<boolean> => {
  try {
    const raw = await AsyncStorage.getItem(LOCK_BIOMETRIC_KEY);
    return raw == null ? true : raw === 'true';
  } catch {
    return true;
  }
};

export const saveLockBiometric = async (enabled: boolean) => {
  await AsyncStorage.setItem(LOCK_BIOMETRIC_KEY, enabled ? 'true' : 'false');
};

const EMERG_CONTACT_KEY = '@bussola/emergContact';
const EMERG_BEACON_ENABLED_KEY = '@bussola/emergBeaconEnabled';
const EMERG_BEACON_INTERVAL_KEY = '@bussola/emergBeaconInterval';

export const loadEmergencyContact = async (): Promise<string> => {
  try {
    return (await AsyncStorage.getItem(EMERG_CONTACT_KEY)) || '';
  } catch {
    return '';
  }
};

export const saveEmergencyContact = async (v: string) => {
  await AsyncStorage.setItem(EMERG_CONTACT_KEY, v || '');
  // O modo de assalto (ideia #107) manda o aviso com a app fechada: o nativo
  // precisa de saber para quem avisar. O cache é uma cópia — se esta escrita
  // falhar, o aviso sai pelo caminho com a app aberta, que é o de sempre.
  await cacheEmergencyContact(v || '');
};

export const loadBeaconEnabled = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(EMERG_BEACON_ENABLED_KEY)) === '1';
  } catch {
    return false;
  }
};

export const saveBeaconEnabled = async (enabled: boolean) => {
  await AsyncStorage.setItem(EMERG_BEACON_ENABLED_KEY, enabled ? '1' : '0');
};

export const loadBeaconInterval = async (): Promise<number> => {
  try {
    const raw = Number(await AsyncStorage.getItem(EMERG_BEACON_INTERVAL_KEY));
    return Number.isFinite(raw) && raw >= 5 ? raw : 30;
  } catch {
    return 30;
  }
};

export const saveBeaconInterval = async (m: number) => {
  await AsyncStorage.setItem(EMERG_BEACON_INTERVAL_KEY, String(Math.max(5, Math.round(m))));
};

const CHECK_IN_ENABLED_KEY = '@bussola/checkInEnabled';
const CHECK_IN_INTERVAL_KEY = '@bussola/checkInInterval';

/** Check-in de segurança (ideia #130): desligado por default — é opt-in. */
export const loadCheckInEnabled = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(CHECK_IN_ENABLED_KEY)) === '1';
  } catch {
    return false;
  }
};

export const saveCheckInEnabled = async (enabled: boolean) => {
  await AsyncStorage.setItem(CHECK_IN_ENABLED_KEY, enabled ? '1' : '0');
};

export const loadCheckInInterval = async (): Promise<number> => {
  try {
    const raw = await AsyncStorage.getItem(CHECK_IN_INTERVAL_KEY);
    if (raw === null) return DEFAULT_CHECK_IN_INTERVAL_MINUTES;
    const parsed = Number(raw);
    return Number.isFinite(parsed)
      ? clampCheckInInterval(parsed)
      : DEFAULT_CHECK_IN_INTERVAL_MINUTES;
  } catch {
    return DEFAULT_CHECK_IN_INTERVAL_MINUTES;
  }
};

export const saveCheckInInterval = async (minutes: number) => {
  await AsyncStorage.setItem(
    CHECK_IN_INTERVAL_KEY,
    String(clampCheckInInterval(minutes)),
  );
};

/**
 * Depois de quantos minutos um fix GPS passa a "antigo" (ideia #129). Um
 * valor que não seja número ou caia fora do limite volta ao padrão de dois
 * minutos: um limite partido não pode calar o aviso de fix velho para
 * sempre.
 */
const FIX_STALE_MINUTES_KEY = '@bussola/fixStaleMinutes';

export const loadFixStaleMinutes = async (): Promise<number> => {
  try {
    const raw = Number(await AsyncStorage.getItem(FIX_STALE_MINUTES_KEY));
    return Number.isFinite(raw) ? clampFixStaleMinutes(raw) : FIX_STALE_DEFAULT_MIN;
  } catch {
    return FIX_STALE_DEFAULT_MIN;
  }
};

export const saveFixStaleMinutes = async (minutes: number) => {
  await AsyncStorage.setItem(
    FIX_STALE_MINUTES_KEY,
    String(clampFixStaleMinutes(minutes)),
  );
};

const FALL_DETECT_KEY = '@bussola/fallDetect';
const BEACON_LAST_SENT_KEY = '@bussola/beaconLastSent';
const AXIS_CONFIRMED_KEY = '@bussola/axisConfirmed';

/** Detecção de queda ligada? */
export const loadFallDetectionEnabled = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(FALL_DETECT_KEY)) === '1';
  } catch {
    return false;
  }
};

export const saveFallDetectionEnabled = async (enabled: boolean) => {
  await AsyncStorage.setItem(FALL_DETECT_KEY, enabled ? '1' : '0');
};

const LOW_POWER_KEY = '@bussola/lowPower';

/** Modo bateria fraca (ideia #132): opt-in, desligado por default. */
export const loadLowPowerEnabled = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(LOW_POWER_KEY)) === '1';
  } catch {
    return false;
  }
};

export const saveLowPowerEnabled = async (enabled: boolean) => {
  await AsyncStorage.setItem(LOW_POWER_KEY, enabled ? '1' : '0');
};

/**
 * Instante do último beacon enviado.
 *
 * Sem isto, o ciclo repetiria o aviso a cada minuto desde que a app abriu;
 * com isto, o intervalo conta a partir do último envio.
 */
export const loadBeaconLastSent = async (): Promise<number | null> => {
  try {
    const raw = await AsyncStorage.getItem(BEACON_LAST_SENT_KEY);
    if (raw == null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
};

export const saveBeaconLastSent = async (at: number = Date.now()) => {
  await AsyncStorage.setItem(BEACON_LAST_SENT_KEY, String(Math.round(at)));
};

export const clearBeaconLastSent = async () => {
  await AsyncStorage.removeItem(BEACON_LAST_SENT_KEY);
};

/**
 * Eixo vertical que o utilizador confirmou no aparelho (ideia #64).
 *
 * Fica gravado para que o valor não se perca entre arranques: é a resposta do
 * aparelho à pergunta que a app não pode fazer sozinha.
 */
export const loadAxisConfirmed = async (): Promise<AxisConfirmation> => {
  try {
    const raw = await AsyncStorage.getItem(AXIS_CONFIRMED_KEY);
    return raw === 'x' || raw === 'y' || raw === 'z' ? raw : null;
  } catch {
    return null;
  }
};

export const saveAxisConfirmed = async (axis: AxisConfirmation) => {
  if (axis == null) {
    await AsyncStorage.removeItem(AXIS_CONFIRMED_KEY);
    return;
  }
  await AsyncStorage.setItem(AXIS_CONFIRMED_KEY, axis);
};

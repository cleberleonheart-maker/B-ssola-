import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  METAL_SENS_DEFAULT,
  METAL_SENS_MAX,
  METAL_SENS_MIN,
} from '../utils/metalDetector';

export type MetalCalibration = {
  baseline: number;
  savedAt: number;
};

const STORAGE_KEY = '@bussola/metal_cal';
const SENS_KEY = '@bussola/metal_sens';

export const loadMetalCalibration = async (): Promise<MetalCalibration | null> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MetalCalibration;
    if (typeof parsed.baseline !== 'number' || parsed.baseline <= 0) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const saveMetalCalibration = async (
  cal: MetalCalibration,
): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cal));
  } catch {
    // persistência é best-effort
  }
};

export const clearMetalCalibration = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
};

/** Nível de sensibilidade (1–5); valor corrompido ou ausente cai no padrão. */
export const loadMetalSensitivity = async (): Promise<number> => {
  try {
    const raw = await AsyncStorage.getItem(SENS_KEY);
    if (!raw) {
      return METAL_SENS_DEFAULT;
    }
    const n = Number(raw);
    return Number.isInteger(n) && n >= METAL_SENS_MIN && n <= METAL_SENS_MAX
      ? n
      : METAL_SENS_DEFAULT;
  } catch {
    return METAL_SENS_DEFAULT;
  }
};

export const saveMetalSensitivity = async (level: number): Promise<void> => {
  try {
    await AsyncStorage.setItem(SENS_KEY, String(level));
  } catch {
    // persistência é best-effort
  }
};
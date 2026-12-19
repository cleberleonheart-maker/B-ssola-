import AsyncStorage from '@react-native-async-storage/async-storage';
import { haversine } from '../utils/geo';
import type { CivilAlerts } from './alertsService';

export const ALERTS_CACHE_KEY = '@bussola/alertsCache';

export type AlertsCache = {
  fetchedAt: number;
  lat: number;
  lon: number;
  alerts: CivilAlerts;
  temperature: number | null;
};

export const CACHE_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export const CACHE_MAX_DISTANCE_M = 50_000;

export const QUAKE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const pruneExpired = (alerts: CivilAlerts, now: number): CivilAlerts => ({
  weather: alerts.weather.filter(
    alert => alert.expires === null || alert.expires > now,
  ),
  quakes: alerts.quakes.filter(quake => now - quake.time <= QUAKE_MAX_AGE_MS),
});

export const isCacheUsable = (
  cache: AlertsCache | null,
  latitude: number,
  longitude: number,
  now: number,
): boolean => {
  if (!cache) return false;
  if (now < cache.fetchedAt) return false;
  if (now - cache.fetchedAt > CACHE_MAX_AGE_MS) return false;
  const distance = haversine(latitude, longitude, cache.lat, cache.lon);
  return distance <= CACHE_MAX_DISTANCE_M;
};

const isAlertsCache = (value: unknown): value is AlertsCache => {
  const v = value as AlertsCache | null;
  if (!v || typeof v !== 'object') return false;
  if (typeof v.fetchedAt !== 'number' || !Number.isFinite(v.fetchedAt)) {
    return false;
  }
  if (typeof v.lat !== 'number' || !Number.isFinite(v.lat)) return false;
  if (typeof v.lon !== 'number' || !Number.isFinite(v.lon)) return false;
  if (!v.alerts || !Array.isArray(v.alerts.weather)) return false;
  if (!Array.isArray(v.alerts.quakes)) return false;
  if (v.temperature !== null && typeof v.temperature !== 'number') return false;
  return true;
};

export const loadAlertsCache = async (): Promise<AlertsCache | null> => {
  try {
    const raw = await AsyncStorage.getItem(ALERTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isAlertsCache(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const saveAlertsCache = async (cache: AlertsCache): Promise<void> => {
  try {
    await AsyncStorage.setItem(ALERTS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // cache é um extra: falhar a gravar não pode impedir o app de funcionar
  }
};

export const clearAlertsCache = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(ALERTS_CACHE_KEY);
  } catch {
    // idem
  }
};

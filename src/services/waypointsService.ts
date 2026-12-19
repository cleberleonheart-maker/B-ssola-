import AsyncStorage from '@react-native-async-storage/async-storage';
import { noteDeleted } from './syncTombstones';
import type { WaypointFence } from '../utils/geofence';

export type Waypoint = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  altitude: number | null;
  createdAt: number;
  /**
   * As regras da cerca de chegada deste ponto (ideia #137). Ausente ou
   * `null` é o padrão: 150 m, só entrada, 24 horas, texto do sistema.
   * Viaja na nuvem junto com o ponto (o `data` jsonb leva o objeto inteiro).
   */
  fence?: WaypointFence | null;
};

const STORAGE_KEY = '@bussola/waypoints';

export const loadWaypoints = async (): Promise<Waypoint[]> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Waypoint[]) : [];
  } catch {
    return [];
  }
};

export const saveWaypoint = async (wp: Waypoint) => {
  const list = await loadWaypoints();
  const next = [...list, wp];
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const removeWaypoint = async (id: string) => {
  const list = await loadWaypoints();
  const next = list.filter(w => w.id !== id);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  // Deixa a lápide para o sync apagar a linha na nuvem (ideia #18): sem ela, o
  // ponto apagado aqui voltava no próximo pull.
  await noteDeleted('waypoints', id);
  return next;
};

export const replaceWaypoints = async (list: Waypoint[]) => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  return list;
};

/**
 * Grava as regras da cerca de um ponto (ideia #137). O ponto é o mesmo —
 * coordenadas e nome ficam; só a cerca muda. Quem chama decide se o `fence`
 * é `null` (volta ao padrão) ou um objeto com as escolhas da pessoa.
 */
export const updateWaypointFence = async (
  id: string,
  fence: WaypointFence | null,
) => {
  const list = await loadWaypoints();
  const next = list.map(wp => (wp.id === id ? { ...wp, fence } : wp));
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const createWaypointId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
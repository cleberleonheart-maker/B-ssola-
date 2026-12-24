import { noteDeleted } from './syncTombstones';
import { readJsonValidated, updateJson, type Validator } from './safeStorage';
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
  /**
   * Grupo do ponto à escolha da pessoa (ideia #131): "Casa", "Trabalho",
   * "Trilhas"… Ausente ou `null` é o padrão: sem grupo. Viaja na nuvem junto
   * com o ponto, igual ao `fence`.
   */
  group?: string | null;
};

const STORAGE_KEY = '@bussola/waypoints';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * Um ponto só entra na lista se for um ponto (ideia #114): id e nome texto,
 * coordenadas números finitos. O resto — altitude, data, cerca — é opcional
 * e um backup antigo nem sempre traz.
 */
const validateWaypoint = (value: unknown): Waypoint | null => {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || value.id.length === 0) return null;
  if (typeof value.name !== 'string') return null;
  if (typeof value.latitude !== 'number' || !Number.isFinite(value.latitude)) {
    return null;
  }
  if (typeof value.longitude !== 'number' || !Number.isFinite(value.longitude)) {
    return null;
  }
  // Grupo lixo (um número, um objeto) não pode derrubar o ponto: vira
  // "sem grupo". O ponto em si é válido — o descarte é só do campo.
  if (
    value.group !== undefined &&
    value.group !== null &&
    typeof value.group !== 'string'
  ) {
    return { ...(value as Waypoint), group: null };
  }
  return value as Waypoint;
};

/**
 * A lista sobrevive a um item corrompido: o que não bate é descartado, o que
 * bate fica. Um registo estragado não pode levar os pontos bons abaixo.
 */
const validateWaypointList: Validator<Waypoint[]> = value => {
  if (!Array.isArray(value)) return null;
  const out: Waypoint[] = [];
  for (const item of value) {
    const wp = validateWaypoint(item);
    if (wp) out.push(wp);
  }
  return out;
};

export const loadWaypoints = async (): Promise<Waypoint[]> =>
  readJsonValidated(STORAGE_KEY, validateWaypointList, []);

export const saveWaypoint = async (wp: Waypoint) => {
  const next = await updateJson(
    STORAGE_KEY,
    validateWaypointList,
    [],
    list => [...list, wp],
  );
  return next;
};

export const removeWaypoint = async (id: string) => {
  const next = await updateJson(
    STORAGE_KEY,
    validateWaypointList,
    [],
    list => list.filter(w => w.id !== id),
  );
  // Deixa a lápide para o sync apagar a linha na nuvem (ideia #18): sem ela, o
  // ponto apagado aqui voltava no próximo pull.
  await noteDeleted('waypoints', id);
  return next;
};

export const replaceWaypoints = async (list: Waypoint[]) =>
  updateJson(STORAGE_KEY, validateWaypointList, [], () => list);

/**
 * Grava as regras da cerca de um ponto (ideia #137). O ponto é o mesmo —
 * coordenadas e nome ficam; só a cerca muda. Quem chama decide se o `fence`
 * é `null` (volta ao padrão) ou um objeto com as escolhas da pessoa.
 */
export const updateWaypointFence = async (
  id: string,
  fence: WaypointFence | null,
) => {
  const next = await updateJson(
    STORAGE_KEY,
    validateWaypointList,
    [],
    list => list.map(wp => (wp.id === id ? { ...wp, fence } : wp)),
  );
  return next;
};

/**
 * Move vários pontos para um grupo de uma vez (ideia #131). `null` tira do
 * grupo. Uma única escrita na lista: ação em massa não reescreve ponto
 * por ponto — o teto de 100 cercas continua sendo sobre a lista final.
 */
export const setWaypointGroups = async (
  ids: string[],
  group: string | null,
) => {
  const alvos = new Set(ids);
  if (alvos.size === 0) return loadWaypoints();
  return updateJson(
    STORAGE_KEY,
    validateWaypointList,
    [],
    list => list.map(wp => (alvos.has(wp.id) ? { ...wp, group } : wp)),
  );
};

/**
 * Apaga vários pontos de uma vez, deixando uma lápide por id para o sync
 * apagar a linha na nuvem (mesma regra do `removeWaypoint` de um só).
 */
export const removeWaypoints = async (ids: string[]) => {
  const alvos = new Set(ids);
  if (alvos.size === 0) return loadWaypoints();
  const next = await updateJson(
    STORAGE_KEY,
    validateWaypointList,
    [],
    list => list.filter(wp => !alvos.has(wp.id)),
  );
  await Promise.all(ids.map(id => noteDeleted('waypoints', id)));
  return next;
};

export const createWaypointId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
/**
 * Persistência de rotas (ideia #133). Uma rota é uma lista ordenada de IDs de
 * waypoints; os próprios waypoints vivem em `waypointsService`.
 *
 * Mesmo padrão do `waypointsService`: leitura e escrita validadas, uma única
 * chave no AsyncStorage, escritas atômicas via `updateJson`.
 */

import { readJsonValidated, updateJson, type Validator } from './safeStorage';
import type { Route } from '../utils/route';

const STORAGE_KEY = '@bussola/routes';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const validateRoute = (value: unknown): Route | null => {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || value.id.length === 0) return null;
  if (typeof value.name !== 'string') return null;
  if (
    !Array.isArray(value.waypointIds) ||
    value.waypointIds.some(id => typeof id !== 'string')
  ) {
    return null;
  }
  if (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt)) {
    return null;
  }
  return value as Route;
};

const validateRouteList: Validator<Route[]> = value => {
  if (!Array.isArray(value)) return null;
  const out: Route[] = [];
  for (const item of value) {
    const route = validateRoute(item);
    if (route) out.push(route);
  }
  return out;
};

export const loadRoutes = async (): Promise<Route[]> =>
  readJsonValidated(STORAGE_KEY, validateRouteList, []);

export const saveRoute = async (route: Route) => {
  const next = await updateJson(
    STORAGE_KEY,
    validateRouteList,
    [],
    list => {
      // Substitui se já existir um com o mesmo ID; senão acrescenta.
      const idx = list.findIndex(r => r.id === route.id);
      if (idx >= 0) {
        const updated = [...list];
        updated[idx] = route;
        return updated;
      }
      return [...list, route];
    },
  );
  return next;
};

export const removeRoute = async (id: string) => {
  const next = await updateJson(
    STORAGE_KEY,
    validateRouteList,
    [],
    list => list.filter(r => r.id !== id),
  );
  return next;
};

export const replaceRoutes = async (list: Route[]) =>
  updateJson(STORAGE_KEY, validateRouteList, [], () => list);

/** O ID da rota que está ativa agora (se houver). */
const ACTIVE_ROUTE_KEY = '@bussola/activeRoute';

export const loadActiveRouteId = async (): Promise<string | null> => {
  const raw = await readJsonValidated(
    ACTIVE_ROUTE_KEY,
    (value: unknown) => (typeof value === 'string' ? value : null),
    null,
  );
  return raw;
};

export const saveActiveRouteId = async (id: string | null) => {
  // Usa o mesmo mecanismo de updateJson para coerência.
  await updateJson(
    ACTIVE_ROUTE_KEY,
    (value: unknown) => (typeof value === 'string' ? value : null),
    null,
    () => id,
  );
};

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Vibration } from 'react-native';

import { syncAllCollections, syncWaypoints } from '../../services/cloudSync';
import {
  createWaypointId,
  loadWaypoints,
  removeWaypoint,
  removeWaypoints,
  replaceWaypoints,
  saveWaypoint,
  setWaypointGroups,
  updateWaypointFence as guardarFence,
  type Waypoint,
} from '../../services/waypointsService';
import {
  loadRoutes,
  removeRoute,
  saveRoute,
  saveActiveRouteId,
  loadActiveRouteId,
} from '../../services/routeService';
import type { WaypointPoint } from '../../utils/waypointImport';
import {
  buildRoute,
  type Route,
  type RouteProgress,
  routeProgress,
} from '../../utils/route';
import {
  getGeofenceReadiness,
  MAX_GEOFENCES,
  syncGeofences,
  type GeofenceFailure,
} from '../../services/geofenceService';
import { speak } from '../../assistant/voice';
import { logError, reportActionError } from '../../services/appError';
import { elevationAngle, haversine, initialBearing } from '../../utils/geo';
import { isFixStale } from '../../utils/fixQuality';
import {
  normalizeFence,
  resolveFenceRadius,
  type WaypointFence,
} from '../../utils/geofence';
import { normalizeHeading } from '../../utils/compass';
import type { Declination } from '../../utils/declination';
import type { LocationFix } from '../../services/locationService';
import type { KnownWaypoint } from '../../assistant/types';
import type { Translator } from '../../i18n/strings';

const ARRIVE_METERS = 15;

export type ActiveTarget = {
  name: string;
  bearing: number;
  distance: number;
  elevation: number | null;
};

/** Em que estado está o aviso de chegada. */
export type GeofenceStatus = 'idle' | 'syncing' | 'ready' | 'error';

export type UseWaypointsOptions = {
  location: LocationFix;
  hasFix: boolean;
  declination: Declination;
  /** O marco virtual: o ponto que o AR aponta sempre. */
  virtualWpId: string | null;
  /** O compasso falado: ao chegar, a Kefera diz o nome do sítio. */
  voiceGuide: boolean;
  /** Chamado quando o ponto apagado era o marco virtual. */
  clearVirtualWp?: (id: string) => void;
  /**
   * Depois de quantos milissegundos o fix passa a "antigo" (ideia #129).
   * Um fix velho não confirma chegada: a distância que ele dá é a de outro
   * lugar, medido noutro momento.
   */
  fixStaleMs: number;
  t: Translator;
};

export type WaypointsState = {
  waypoints: Waypoint[];
  activeWpId: string | null;
  setActiveWpId: (id: string | null) => void;
  activeTarget: ActiveTarget | null;
  /** O mesmo alvo, com a declinação já descontada (para o AR). */
  targetMarker: ActiveTarget | null;
  /** O marco virtual, com a declinação já descontada. */
  virtualMarker: ActiveTarget | null;
  /** Os pontos com distância e rumo, para a assistente. */
  assistantWaypoints: KnownWaypoint[];
  /** Chegou ao destino? */
  arrived: boolean;
  geofenceIssues: GeofenceFailure[];
  /** Em que estado está o aviso de chegada. */
  geofenceStatus: GeofenceStatus;
  activeGeofenceCount: number;
  refreshGeofences: () => void;
  addWaypoint: (name: string) => Promise<void>;
  addRemoteWaypoint: (wp: {
    name: string;
    latitude: number;
    longitude: number;
  }) => Promise<void>;
  deleteWaypoint: (id: string) => Promise<void>;
  /**
   * Grava as regras da cerca de um ponto (ideia #137) e re-sincroniza as
   * cercas — o efeito de sincronização reage à mudança na lista.
   */
  updateFence: (id: string, fence: WaypointFence | null) => Promise<void>;
  /**
   * Move vários pontos para um grupo de uma vez (ideia #131); `null` tira
   * do grupo. Sobe a mudança no sync depois.
   */
  setGroups: (ids: string[], group: string | null) => Promise<void>;
  /** Apaga vários pontos de uma vez (ideia #131), com lápides e sync. */
  removeMany: (ids: string[]) => Promise<void>;
  /**
   * Guarda um lote de pontos vindos de fora (ideia #140): um id por ponto,
   * o nome de o ponto não trazer, e o sync a subir tudo no fim.
   */
  importPoints: (points: WaypointPoint[]) => Promise<void>;
  /** Relê do armazenamento — usado depois de restaurar um backup. */
  reload: () => Promise<void>;
  /** Rotas salvas. */
  routes: Route[];
  /** ID da rota ativa, se houver. */
  activeRouteId: string | null;
  /** A rota ativa (mesmo objeto que `routes.find(r => r.id === activeRouteId)`). */
  activeRoute: Route | null;
  /** Progresso da rota ativa dado a posição atual. */
  activeRouteProgress: RouteProgress | null;
  /** Cria e salva uma nova rota a partir de IDs ordenados de waypoints. */
  createRoute: (name: string | null, waypointIds: string[]) => Promise<Route | null>;
  /** Remove uma rota (e desativa se era a ativa). */
  deleteRoute: (id: string) => Promise<void>;
  /** Define (ou limpa, com `null`) a rota ativa. */
  activateRoute: (id: string | null) => Promise<void>;
};

/**
 * Os pontos guardados: a lista, o alvo activo, o marco virtual e as
 * geofences.
 *
 * O alvo activo é o ponto para onde a seta aponta; o marco virtual é o ponto
 * que fica cravado no AR. São coisas diferentes: o primeiro muda, o segundo
 * fica.
 */
export const useWaypoints = ({
  location,
  hasFix,
  declination,
  virtualWpId,
  voiceGuide,
  clearVirtualWp,
  fixStaleMs,
  t,
}: UseWaypointsOptions): WaypointsState => {
  const [waypoints, setWaypoints] = useState<Waypoint[]>([]);
  const [waypointsLoaded, setWaypointsLoaded] = useState(false);
  const [activeWpId, setActiveWpId] = useState<string | null>(null);
  const [arrived, setArrived] = useState(false);
  const [geofenceIssues, setGeofenceIssues] = useState<GeofenceFailure[]>([]);
  const [geofenceStatus, setGeofenceStatus] = useState<GeofenceStatus>('idle');
  const [activeGeofenceCount, setActiveGeofenceCount] = useState(0);
  const [geofenceRefresh, setGeofenceRefresh] = useState(0);
  const arrivedWpRef = useRef<string | null>(null);
  // A posição atual vai num ref para não pôr as coordenadas nas dependências
  // do efeito das cercas: lá dentro elas são lidas, não observadas.
  const locationRef = useRef(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  // Rota ativa (ideia #133): carrega a rota ativa salva no armazenamento.
  const [activeRouteId, setActiveRouteIdState] = useState<string | null>(null);
  const [activeRoute, setActiveRoute] = useState<Route | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [routesLoaded, setRoutesLoaded] = useState(false);

  useEffect(() => {
    const carregar = async () => {
      const id = await loadActiveRouteId();
      setActiveRouteIdState(id);
      const rotas = await loadRoutes();
      setRoutes(rotas);
      if (id) {
        const route = rotas.find(r => r.id === id);
        setActiveRoute(route ?? null);
      }
      setRoutesLoaded(true);
    };
    void carregar();
  }, []);

  useEffect(() => {
    loadWaypoints()
      .then(next => {
        setWaypoints(next);
        setWaypointsLoaded(true);
      })
      .catch(error => {
        logError('waypoints.load', error);
        setWaypointsLoaded(true);
      });
    // Sincronização com a nuvem (ideia #18): puxa o que existe noutro aparelho,
    // junta com o local e sobe o que mudou. Corre em segundo plano e não
    // bloqueia o arranque; sem rede, o `setWaypoints` leva a lista local.
    // Falha de sync em segundo plano: log e estado (`cloudSyncStatus`), sem
    // popup — a rede não é confiável e o arranque não pode ser barulhento.
    syncAllCollections()
      .then(result => setWaypoints(result.waypoints))
      .catch(error => logError('sync.all', error));
  }, []);

  const reload = useCallback(async () => {
    const next = await loadWaypoints().catch(error => {
      logError('waypoints.reload', error);
      return null;
    });
    if (next) setWaypoints(next);
  }, []);

  const addWaypoint = useCallback(
    async (name: string) => {
      if (location.latitude === 0 && location.longitude === 0) return;
      const wp: Waypoint = {
        id: createWaypointId(),
        name,
        latitude: location.latitude,
        longitude: location.longitude,
        altitude: location.altitude,
        createdAt: Date.now(),
      };
      try {
        const next = await saveWaypoint(wp);
        setWaypoints(next);
      } catch (error) {
        reportActionError(t, 'waypoint.save', error, 'err_save_point');
        return;
      }
      // Sobe o ponto novo e junta o que a nuvem tenha entretanto (ideia #18).
      // Falha de sync: log — o ponto já está salvo no aparelho.
      syncWaypoints()
        .then(setWaypoints)
        .catch(error => logError('sync.waypoints', error));
    },
    [location, t],
  );

  const addRemoteWaypoint = useCallback(
    async (wp: { name: string; latitude: number; longitude: number }) => {
      const entry: Waypoint = {
        id: createWaypointId(),
        name: wp.name,
        latitude: wp.latitude,
        longitude: wp.longitude,
        altitude: null,
        createdAt: Date.now(),
      };
      try {
        const next = await saveWaypoint(entry);
        setWaypoints(next);
      } catch (error) {
        reportActionError(t, 'waypoint.save', error, 'err_save_point');
        return;
      }
      syncWaypoints()
        .then(setWaypoints)
        .catch(error => logError('sync.waypoints', error));
    },
    [t],
  );

  const deleteWaypoint = useCallback(
    async (id: string) => {
      let next: Waypoint[];
      try {
        next = await removeWaypoint(id);
      } catch (error) {
        reportActionError(t, 'waypoint.delete', error, 'err_delete_point');
        return;
      }
      setWaypoints(next);
      // `removeWaypoint` deixou a lápide; o sync apaga a linha na nuvem (ideia #18).
      syncWaypoints()
        .then(setWaypoints)
        .catch(error => logError('sync.waypoints', error));
      setActiveWpId(current => (current === id ? null : current));
      clearVirtualWp?.(id);
    },
    [clearVirtualWp, t],
  );

  const updateFence = useCallback(
    async (id: string, fence: WaypointFence | null) => {
      let next: Waypoint[];
      try {
        next = await guardarFence(id, fence);
      } catch (error) {
        reportActionError(t, 'waypoint.fence', error, 'err_save_point');
        return;
      }
      setWaypoints(next);
      // O payload do ponto na nuvem inclui o fence: subir a mudança é o mesmo
      // syncWaypoints de sempre, que compara payloads e só empurra o que mudou.
      syncWaypoints()
        .then(setWaypoints)
        .catch(error => logError('sync.waypoints', error));
    },
    [t],
  );

  const setGroups = useCallback(
    async (ids: string[], group: string | null) => {
      if (ids.length === 0) return;
      let next: Waypoint[];
      try {
        next = await setWaypointGroups(ids, group);
      } catch (error) {
        reportActionError(t, 'waypoint.group', error, 'err_save_point');
        return;
      }
      setWaypoints(next);
      // O payload do ponto na nuvem inclui o grupo: subir é o mesmo
      // syncWaypoints de sempre, que só empurra o que mudou.
      syncWaypoints()
        .then(setWaypoints)
        .catch(error => logError('sync.waypoints', error));
    },
    [t],
  );

  const removeMany = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      let next: Waypoint[];
      try {
        next = await removeWaypoints(ids);
      } catch (error) {
        reportActionError(t, 'waypoint.delete', error, 'err_delete_point');
        return;
      }
      setWaypoints(next);
      // `removeWaypoints` deixou as lápides; o sync apaga as linhas (ideia #18).
      syncWaypoints()
        .then(setWaypoints)
        .catch(error => logError('sync.waypoints', error));
      const alvos = new Set(ids);
      setActiveWpId(current => (current && alvos.has(current) ? null : current));
      // O mesmo contrato do deleteWaypoint de um só: quem guarda o marco
      // virtual decide se ele era um dos apagados.
      ids.forEach(id => clearVirtualWp?.(id));
    },
    [clearVirtualWp, t],
  );

  const importPoints = useCallback(
    async (points: WaypointPoint[]) => {
      if (points.length === 0) return;
      let next: Waypoint[];
      try {
        const current = await loadWaypoints();
        const entries: Waypoint[] = points.map((p, index) => ({
          id: createWaypointId(),
          name: p.name ?? t('wp_import_default_name', { n: index + 1 }),
          latitude: p.latitude,
          longitude: p.longitude,
          altitude: p.altitude,
          createdAt: Date.now(),
        }));
        // Um lote entra de uma vez: `saveWaypoint` por ponto reescreveria a
        // lista inteira em cada volta.
        next = await replaceWaypoints([...current, ...entries]);
      } catch (error) {
        reportActionError(t, 'waypoint.import', error, 'err_import_points');
        return;
      }
      setWaypoints(next);
      syncWaypoints()
        .then(setWaypoints)
        .catch(error => logError('sync.waypoints', error));
    },
    [t],
  );

  // --- Rotas (ideia #133) ---

  const createRoute = useCallback(
    async (name: string | null, waypointIds: string[]) => {
      const route = buildRoute(name, waypointIds);
      if (!route) return null;
      try {
        await saveRoute(route);
      } catch (error) {
        reportActionError(t, 'route.save', error, 'err_save_route');
        return null;
      }
      return route;
    },
    [t],
  );

  const deleteRoute = useCallback(
    async (id: string) => {
      try {
        await removeRoute(id);
      } catch (error) {
        reportActionError(t, 'route.delete', error, 'err_delete_route');
        return;
      }
      // Se a rota removida era a ativa, limpa a ativa.
      if (activeRouteId === id) {
        await saveActiveRouteId(null);
        setActiveRouteIdState(null);
        setActiveRoute(null);
      }
    },
    [activeRouteId, t],
  );

  const activateRoute = useCallback(
    async (id: string | null) => {
      try {
        await saveActiveRouteId(id);
      } catch (error) {
        reportActionError(t, 'route.activate', error, 'err_activate_route');
        return;
      }
      setActiveRouteIdState(id);
      if (id) {
        const routes = await loadRoutes();
        const route = routes.find(r => r.id === id);
        setActiveRoute(route ?? null);
      } else {
        setActiveRoute(null);
      }
    },
    [t],
  );

  const activeRouteProgress = useMemo<RouteProgress | null>(() => {
    if (!activeRoute) return null;
    return routeProgress(waypoints, activeRoute.waypointIds, {
      latitude: location.latitude,
      longitude: location.longitude,
    });
  }, [activeRoute, waypoints, location.latitude, location.longitude]);

  const activeTarget = useMemo(() => {
    if (!activeWpId) return null;
    const wp = waypoints.find(w => w.id === activeWpId);
    if (!wp || (location.latitude === 0 && location.longitude === 0)) return null;
    const distance = haversine(location.latitude, location.longitude, wp.latitude, wp.longitude);
    const bearing = initialBearing(location.latitude, location.longitude, wp.latitude, wp.longitude);
    // elevação do alvo acima de quem observa: só existe se os dois tiverem
    // altitude guardada (waypoints sem altitude ficam sem marcador vertical)
    const elevation =
      wp.altitude !== null && location.altitude !== null
        ? elevationAngle(wp.altitude - location.altitude, distance)
        : null;
    return { name: wp.name, bearing, distance, elevation };
  }, [activeWpId, waypoints, location.latitude, location.longitude, location.altitude]);

  const targetMarker = useMemo(() => {
    if (!activeTarget) return null;
    return {
      ...activeTarget,
      bearing: normalizeHeading(
        activeTarget.bearing - (declination.enabled ? 0 : declination.degrees),
      ),
    };
  }, [activeTarget, declination.enabled, declination.degrees]);

  const virtualMarker = useMemo(() => {
    if (!virtualWpId) return null;
    const wp = waypoints.find(w => w.id === virtualWpId);
    if (!wp) return null;
    if (!hasFix) {
      return { name: wp.name, bearing: 0, distance: 0, elevation: null };
    }
    const distance = haversine(
      location.latitude,
      location.longitude,
      wp.latitude,
      wp.longitude,
    );
    const bearing = initialBearing(
      location.latitude,
      location.longitude,
      wp.latitude,
      wp.longitude,
    );
    return {
      name: wp.name,
      bearing: normalizeHeading(
        bearing - (declination.enabled ? 0 : declination.degrees),
      ),
      distance,
      elevation:
        wp.altitude !== null && location.altitude !== null
          ? elevationAngle(wp.altitude - location.altitude, distance)
          : null,
    };
  }, [
    virtualWpId,
    waypoints,
    location,
    hasFix,
    declination.enabled,
    declination.degrees,
  ]);

  const assistantWaypoints = useMemo<KnownWaypoint[]>(() => {
    if (
      (location.latitude === 0 && location.longitude === 0) ||
      waypoints.length === 0
    ) {
      return waypoints.map(wp => ({
        ...wp,
        distance: null,
        bearing: null,
      }));
    }
    return waypoints.map(wp => ({
      ...wp,
      distance: haversine(
        location.latitude,
        location.longitude,
        wp.latitude,
        wp.longitude,
      ),
      bearing: initialBearing(
        location.latitude,
        location.longitude,
        wp.latitude,
        wp.longitude,
      ),
    }));
  }, [waypoints, location.latitude, location.longitude]);

  // Chegada ao destino: vibra, avisa e fala — uma vez por ponto.
  //
  // Um fix velho não confirma a chegada (ideia #129): a distância que ele
  // dá é a de outro lugar, medida noutro momento. Quem está a chegar depressa
  // e perde o sinal no vale não pode receber "chegaste" com a posição de
  // dois minutos atrás. A conferência da idade acontece quando o efeito
  // corre — exatamente no momento da confirmação.
  useEffect(() => {
    if (!activeTarget || !activeWpId) {
      arrivedWpRef.current = null;
      setArrived(false);
      return;
    }
    if (activeTarget.distance <= ARRIVE_METERS) {
      const stale = isFixStale(location.updatedAt, Date.now(), fixStaleMs);
      if (!stale && arrivedWpRef.current !== activeWpId) {
        arrivedWpRef.current = activeWpId;
        setArrived(true);
        try {
          Vibration.vibrate([0, 300, 200, 300]);
        } catch {
          Vibration.vibrate(500);
        }
        if (voiceGuide) {
          void speak(t('voice_guide_arrived', { name: activeTarget.name }));
        }
      }
    } else if (
      activeTarget.distance > ARRIVE_METERS + 10 &&
      arrivedWpRef.current === activeWpId
    ) {
      arrivedWpRef.current = null;
      setArrived(false);
    }
  }, [activeTarget, activeWpId, voiceGuide, t, location.updatedAt, fixStaleMs]);

  const refreshGeofences = useCallback(() => {
    setGeofenceRefresh(value => value + 1);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refreshGeofences();
    });
    return () => subscription.remove();
  }, [refreshGeofences]);

  useEffect(() => {
    if (!waypointsLoaded) return;
    let cancelled = false;
    const sincronizar = async () => {
      const aqui = locationRef.current;
      const ordered = hasFix
        ? [...waypoints].sort(
            (a, b) =>
              haversine(aqui.latitude, aqui.longitude, a.latitude, a.longitude) -
              haversine(aqui.latitude, aqui.longitude, b.latitude, b.longitude),
          )
        : waypoints;
      const selected = ordered.slice(0, MAX_GEOFENCES);
      const issues = new Set<GeofenceFailure>();

      if (ordered.length > selected.length) {
        // Sem posição não há "mais próximos": a ordem é a de guarda.
        issues.add(hasFix ? 'too_many' : 'too_many_no_fix');
      }

      if (selected.length > 0) {
        const readiness = await getGeofenceReadiness();
        if (!readiness.fineLocation) {
          issues.add('no_permission');
        } else if (!readiness.backgroundLocation) {
          issues.add('no_background_permission');
        }
        if (!readiness.notifications) issues.add('notification_denied');
        else if (!readiness.channel) issues.add('notification_blocked');
      }

      if (!cancelled) setGeofenceStatus('syncing');

      const result = await syncGeofences(
        selected.map(wp => {
          // O fence pode vir de um backup antigo ou da nuvem: normaliza-se
          // aqui para o nativo receber só números dentro dos limites.
          const fence = normalizeFence(wp.fence);
          return {
            id: wp.id,
            name: wp.name,
            title: t('gf_notify_title'),
            latitude: wp.latitude,
            longitude: wp.longitude,
            radius: resolveFenceRadius(fence),
            notifyExit: fence?.notifyExit === true,
            text: fence?.text ?? null,
            windowStartMin: fence?.windowStartMin ?? null,
            windowEndMin: fence?.windowEndMin ?? null,
          };
        }),
      );
      if (!result.ok) issues.add(result.reason);

      if (!cancelled) {
        setGeofenceIssues([...issues]);
        setActiveGeofenceCount(result.ok ? selected.length : 0);
        setGeofenceStatus(result.ok ? 'ready' : 'error');
      }
    };
    void sincronizar();
    return () => {
      cancelled = true;
    };
  }, [waypoints, waypointsLoaded, hasFix, t, geofenceRefresh]);

  return {
    waypoints,
    activeWpId,
    setActiveWpId,
    activeTarget,
    targetMarker,
    virtualMarker,
    assistantWaypoints,
    arrived,
    geofenceIssues,
    geofenceStatus,
    activeGeofenceCount,
    refreshGeofences,
    addWaypoint,
    addRemoteWaypoint,
    deleteWaypoint,
    updateFence,
    setGroups,
    removeMany,
    importPoints,
    reload,
    routes,
    activeRouteId,
    activeRoute,
    activeRouteProgress,
    createRoute,
    deleteRoute,
    activateRoute,
  };
};

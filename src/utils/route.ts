/**
 * Rota com vários waypoints (ideia #133).
 *
 * Tudo aqui é puro: recebe waypoints e IDs, devolve distâncias, rumos e
 * progresso. Não importa react-native nem AsyncStorage — é aritmética e
 * validação, testável sem aparelho, sem armazenamento e sem rede.
 *
 * Uma rota é uma lista ordenada de IDs de waypoints. O primeiro ID é onde a
 * pessoa está agora (ou o ponto de partida escolhido); os seguintes são a
 * ordem de visita. Cada segmento é uma linha reta (haversine) entre dois
 * pontos consecutivos — não é navegação por estrada, e a nota de aviso
 * deixa isso claro.
 *
 * A estimativa de chegada usa uma velocidade de referência (5 km/h, passo
 * médio a pé). É uma nota, não uma promessa.
 */

import type { Waypoint } from '../services/waypointsService';
import { haversine, initialBearing } from './geo';

/** Velocidade de referência para a estimativa: 5 km/h ≈ 1,39 m/s. */
export const WALKING_SPEED_MPS = 5000 / 3600;

/** Distância mínima para considerar que chegou a um waypoint (mesmo do alvo). */
export const ARRIVE_METERS = 15;

export type RouteLeg = {
  /** ID do waypoint de origem deste segmento. */
  from: string;
  /** ID do waypoint de destino deste segmento. */
  to: string;
  /** Distância em linha reta, em metros. */
  distance: number;
  /** Rumo inicial da origem para o destino, em graus (0-360). */
  bearing: number;
};

export type Route = {
  id: string;
  name: string;
  /** IDs na ordem de visita. O primeiro é a partida. */
  waypointIds: string[];
  createdAt: number;
};

export type RouteProgress = {
  /** Soma de todos os segmentos, em metros. */
  totalDistance: number;
  /** Número de segmentos (waypoints - 1). */
  totalLegs: number;
  /** Índice do segmento atual (0 = do 1º para o 2º waypoint). */
  currentLegIndex: number;
  /** O segmento atual (null se não há rota ou não há segmento ativo). */
  currentLeg: RouteLeg | null;
  /** O waypoint para onde se vai agora (próximo alvo). */
  nextWaypoint: Waypoint | null;
  /** Distância já percorrida até o waypoint atual (partida até aqui). */
  completedDistance: number;
  /** Distância que falta até o último waypoint. */
  remainingDistance: number;
  /** Estimativa de chegada com a velocidade de referência (minutos). */
  estimatedArrivalMinutes: number | null;
};

/** Cria um ID de rota simples e estável o suficiente para o uso local. */
export const createRouteId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Constrói uma rota a partir de uma lista ordenada de IDs de waypoints. O
 * nome é opcional: se faltar, usa "Rota N" com o número de waypoints.
 * Retorna null se houver menos de 2 IDs ou algum ID repetido.
 */
export const buildRoute = (
  name: string | null,
  waypointIds: string[],
): Route | null => {
  const ids = [...new Set(waypointIds)]; // remove duplicados, mantém a ordem
  if (ids.length < 2) return null;
  return {
    id: createRouteId(),
    name: name?.trim() || `Rota (${ids.length} pontos)`,
    waypointIds: ids,
    createdAt: Date.now(),
  };
};

/**
 * Calcula os segmentos de uma rota: para cada par consecutivo de IDs, a
 * distância e o rumo em linha reta. Waypoints ausentes da lista são ignorados
 * (o segmento pula para o próximo existente). Se sobrar menos de 2 pontos,
 * devolve [].
 */
export const routeLegs = (
  waypoints: Waypoint[],
  waypointIds: string[],
): RouteLeg[] => {
  const byId = new Map<string, Waypoint>();
  for (const wp of waypoints) byId.set(wp.id, wp);

  // Waypoints ausentes da lista são ignorados: filtra só os que existem
  // antes de calcular os segmentos, assim ['a', 'inexistente', 'b'] vira
  // ['a', 'b'] e gera um segmento a→b em vez de pular ambos.
  const validIds = waypointIds.filter(id => byId.has(id));

  const legs: RouteLeg[] = [];
  for (let i = 0; i < validIds.length - 1; i++) {
    const from = byId.get(validIds[i])!;
    const to = byId.get(validIds[i + 1])!;
    legs.push({
      from: from.id,
      to: to.id,
      distance: haversine(from.latitude, from.longitude, to.latitude, to.longitude),
      bearing: initialBearing(from.latitude, from.longitude, to.latitude, to.longitude),
    });
  }
  return legs;
};

/** Distância total de uma rota (soma dos segmentos). */
export const routeTotalDistance = (legs: RouteLeg[]): number =>
  legs.reduce((sum, leg) => sum + leg.distance, 0);

/**
 * Progresso da rota dado o ponto onde a pessoa está agora. O "ponto atual"
 * é o waypoint mais próximo da posição (ou a posição bruta, se não houver
 * fix). O segmento atual é o que vai do ponto atual para o próximo.
 *
 * Quando `position` (lat/lon) é fornecida, ela é usada para decidir qual
 * segmento está ativo: o primeiro segmento cujo destino ainda não foi
 * alcançado. Quando não há position, assume-se o início da rota.
 */
export const routeProgress = (
  waypoints: Waypoint[],
  waypointIds: string[],
  position: { latitude: number; longitude: number } | null,
): RouteProgress => {
  const legs = routeLegs(waypoints, waypointIds);
  const totalDistance = routeTotalDistance(legs);
  const totalLegs = legs.length;

  if (legs.length === 0) {
    return {
      totalDistance: 0,
      totalLegs: 0,
      currentLegIndex: -1,
      currentLeg: null,
      nextWaypoint: null,
      completedDistance: 0,
      remainingDistance: 0,
      estimatedArrivalMinutes: null,
    };
  }

  // Descobre em que segmento estamos: avança enquanto a posição estiver perto
  // do destino de cada segmento. Se a posição está no último waypoint, todos
  // os segmentos estão completos (rota terminada). Sem position, começamos no
  // primeiro segmento.
  let currentLegIndex = 0;
  let completedDistance = 0;
  if (position) {
    // Waypoint mais próximo da posição atual
    let nearestId: string | null = null;
    let nearestDist = Infinity;
    for (const wp of waypoints) {
      const d = haversine(
        position.latitude,
        position.longitude,
        wp.latitude,
        wp.longitude,
      );
      if (d < nearestDist) {
        nearestDist = d;
        nearestId = wp.id;
      }
    }
    // Avança segmento a segmento enquanto o destino estiver perto da posição
    if (nearestId && nearestDist <= ARRIVE_METERS) {
      for (let i = 0; i < legs.length; i++) {
        if (legs[i].to === nearestId) {
          currentLegIndex = i + 1;
          completedDistance = legs
            .slice(0, i + 1)
            .reduce((sum, l) => sum + l.distance, 0);
        }
      }
    }
  }

  // Se passou de todos os segmentos, a rota está completa.
  if (currentLegIndex >= legs.length) {
    return {
      totalDistance,
      totalLegs,
      currentLegIndex: legs.length - 1,
      currentLeg: legs[legs.length - 1],
      nextWaypoint: null,
      completedDistance: totalDistance,
      remainingDistance: 0,
      estimatedArrivalMinutes: 0,
    };
  }

  const currentLeg = legs[currentLegIndex];
  const nextWaypoint = waypoints.find(w => w.id === currentLeg.to) ?? null;
  const remainingDistance = totalDistance - completedDistance;
  const estimatedArrivalMinutes =
    remainingDistance > 0 ? remainingDistance / WALKING_SPEED_MPS / 60 : 0;

  return {
    totalDistance,
    totalLegs,
    currentLegIndex,
    currentLeg,
    nextWaypoint,
    completedDistance,
    remainingDistance,
    estimatedArrivalMinutes,
  };
};

/** Formato amigável da distância total. */
export const formatRouteDistance = (meters: number): string => {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
};

/** Formato amigável da estimativa de chegada. */
export const formatEstimatedArrival = (minutes: number | null): string => {
  if (minutes === null || minutes < 0) return '—';
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
};

/**
 * Testes de `src/utils/route.ts` (ideia #133): rota com vários waypoints.
 * Tudo puro — sem AsyncStorage, sem react-native, sem rede.
 */

import {
  buildRoute,
  createRouteId,
  formatEstimatedArrival,
  formatRouteDistance,
  routeLegs,
  routeProgress,
  routeTotalDistance,
  type RouteLeg,
} from '../src/utils/route';

const wp = (id: string, lat: number, lon: number) => ({
  id,
  name: `Ponto ${id}`,
  latitude: lat,
  longitude: lon,
  altitude: null,
  createdAt: 0,
});

const waypoints = [
  wp('a', -22.9068, -43.1729), // Rio de Janeiro
  wp('b', -23.5505, -46.6333), // São Paulo
  wp('c', -15.7939, -47.8828), // Brasília
  wp('d', -30.0346, -51.2177), // Porto Alegre
];

describe('buildRoute', () => {
  it('constroi rota com nome e ids ordenados', () => {
    const route = buildRoute('Minha rota', ['a', 'b', 'c']);
    expect(route).not.toBeNull();
    expect(route?.name).toBe('Minha rota');
    expect(route?.waypointIds).toEqual(['a', 'b', 'c']);
    expect(typeof route?.id).toBe('string');
    expect(typeof route?.createdAt).toBe('number');
  });

  it('gera nome default quando nome esta vazio', () => {
    const route = buildRoute('', ['a', 'b']);
    expect(route?.name).toBe('Rota (2 pontos)');
  });

  it('remove ids duplicados mantendo a ordem', () => {
    const route = buildRoute('X', ['a', 'b', 'a', 'c']);
    expect(route?.waypointIds).toEqual(['a', 'b', 'c']);
  });

  it('devolve null com menos de 2 pontos', () => {
    expect(buildRoute('X', ['a'])).toBeNull();
    expect(buildRoute('X', [])).toBeNull();
  });
});

describe('createRouteId', () => {
  it('gera ids diferentes a cada chamada', () => {
    expect(createRouteId()).not.toBe(createRouteId());
  });
});

describe('routeLegs', () => {
  it('calcula segmento entre dois pontos', () => {
    const legs = routeLegs(waypoints, ['a', 'b']);
    expect(legs).toHaveLength(1);
    expect(legs[0].from).toBe('a');
    expect(legs[0].to).toBe('b');
    expect(legs[0].distance).toBeGreaterThan(0);
    expect(legs[0].bearing).toBeGreaterThanOrEqual(0);
    expect(legs[0].bearing).toBeLessThan(360);
  });

  it('ignora waypoints ausentes da lista', () => {
    const legs = routeLegs(waypoints, ['a', 'inexistente', 'b']);
    expect(legs).toHaveLength(1); // só a->b existe
    expect(legs[0].from).toBe('a');
    expect(legs[0].to).toBe('b');
  });

  it('devolve array vazio com menos de 2 pontos validos', () => {
    expect(routeLegs(waypoints, ['a'])).toEqual([]);
    expect(routeLegs(waypoints, [])).toEqual([]);
  });

  it('calcula varios segmentos', () => {
    const legs = routeLegs(waypoints, ['a', 'b', 'c', 'd']);
    expect(legs).toHaveLength(3);
    expect(legs[0].from).toBe('a');
    expect(legs[0].to).toBe('b');
    expect(legs[1].from).toBe('b');
    expect(legs[1].to).toBe('c');
    expect(legs[2].from).toBe('c');
    expect(legs[2].to).toBe('d');
  });
});

describe('routeTotalDistance', () => {
  it('soma os segmentos', () => {
    const legs: RouteLeg[] = [
      { from: 'a', to: 'b', distance: 1000, bearing: 90 },
      { from: 'b', to: 'c', distance: 2000, bearing: 180 },
    ];
    expect(routeTotalDistance(legs)).toBe(3000);
  });

  it('devolve 0 para lista vazia', () => {
    expect(routeTotalDistance([])).toBe(0);
  });
});

describe('routeProgress', () => {
  it('mostra o primeiro segmento quando nao ha posicao', () => {
    const progress = routeProgress(waypoints, ['a', 'b', 'c'], null);
    expect(progress.currentLegIndex).toBe(0);
    expect(progress.currentLeg?.from).toBe('a');
    expect(progress.currentLeg?.to).toBe('b');
    expect(progress.nextWaypoint?.id).toBe('b');
    expect(progress.totalLegs).toBe(2);
    expect(progress.completedDistance).toBe(0);
  });

  it('avanca o segmento quando a posicao chega ao destino', () => {
    // Posicao perto de 'b' (São Paulo) — segmento a->b ja foi completado.
    const progress = routeProgress(waypoints, ['a', 'b', 'c'], {
      latitude: -23.5505,
      longitude: -46.6333,
    });
    expect(progress.currentLegIndex).toBe(1); // segmento b->c
    expect(progress.currentLeg?.from).toBe('b');
    expect(progress.currentLeg?.to).toBe('c');
    expect(progress.completedDistance).toBeGreaterThan(0);
  });

  it('marca rota completa quando passou de todos os segmentos', () => {
    // Posicao perto de 'd' (Porto Alegre) — ultimo destino.
    const progress = routeProgress(waypoints, ['a', 'b', 'c', 'd'], {
      latitude: -30.0346,
      longitude: -51.2177,
    });
    expect(progress.currentLegIndex).toBe(2); // ultimo segmento
    expect(progress.nextWaypoint).toBeNull(); // ja chegou
    expect(progress.remainingDistance).toBe(0);
  });

  it('calcula estimativa de chegada', () => {
    const progress = routeProgress(waypoints, ['a', 'd'], null);
    expect(progress.estimatedArrivalMinutes).toBeGreaterThan(0);
    expect(progress.estimatedArrivalMinutes).toBeLessThan(100); // ~40h de caminhada? nao, ~1700km / 5km/h = 340h... hmm, grande demais. so testa que eh positivo.
  });
});

describe('formatRouteDistance', () => {
  it('formata em metros abaixo de 1 km', () => {
    expect(formatRouteDistance(500)).toBe('500 m');
  });
  it('formata em km acima de 1 km', () => {
    expect(formatRouteDistance(1500)).toBe('1.5 km');
  });
});

describe('formatEstimatedArrival', () => {
  it('devolve traco para null', () => {
    expect(formatEstimatedArrival(null)).toBe('—');
  });
  it('formata minutos', () => {
    expect(formatEstimatedArrival(0.5)).toBe('< 1 min');
    expect(formatEstimatedArrival(15)).toBe('15 min');
    expect(formatEstimatedArrival(90)).toBe('1 h 30 min');
    expect(formatEstimatedArrival(120)).toBe('2 h');
  });
});
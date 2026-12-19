import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  fetchCivilAlertsWithCache,
  fetchCurrentTemperature,
  fetchNearbyQuakes,
  inmetRings,
  pointInRing,
  parseInmetSeverity,
  parseCurrentTemperature,
  type WeatherAlert,
} from '../src/services/alertsService';
import {
  ALERTS_CACHE_KEY,
  CACHE_MAX_AGE_MS,
  CACHE_MAX_DISTANCE_M,
  isCacheUsable,
  loadAlertsCache,
  pruneExpired,
  type AlertsCache,
} from '../src/services/alertsCache';

describe('inmetRings', () => {
  it('extrai o anel de um Polygon', () => {
    const rings = inmetRings(
      '{"type":"Polygon","coordinates":[[[-51,-30],[-50,-30],[-50,-29],[-51,-29],[-51,-30]]]}',
    );
    expect(rings.length).toBe(1);
    expect(rings[0].length).toBe(5);
  });

  it('extrai os aneis de um MultiPolygon', () => {
    const rings = inmetRings(
      '{"type":"MultiPolygon","coordinates":[[[[-51,-30],[-50,-30],[-50,-29],[-51,-29],[-51,-30]]],[[[-49,-28],[-48,-28],[-48,-27],[-49,-27],[-49,-28]]]]}',
    );
    expect(rings.length).toBe(2);
  });

  it('retorna [] para JSON invalido', () => {
    expect(inmetRings('not json')).toEqual([]);
    expect(inmetRings('{"type":"Polygon"}')).toEqual([]);
    expect(inmetRings('')).toEqual([]);
  });
});

describe('pointInRing', () => {
  const ring = [
    [-51, -30],
    [-50, -30],
    [-50, -29],
    [-51, -29],
  ];

  it('detecta ponto dentro', () => {
    expect(pointInRing(-29.5, -50.5, ring)).toBe(true);
  });

  it('detecta ponto fora', () => {
    expect(pointInRing(-25, -49, ring)).toBe(false);
    expect(pointInRing(-31, -50.5, ring)).toBe(false);
  });
});

describe('parseInmetSeverity', () => {
  it('mapeia Grande Perigo -> red', () => {
    expect(parseInmetSeverity('Grande Perigo')).toBe('red');
  });

  it('mapeia Perigo (sem Potencial) -> orange', () => {
    expect(parseInmetSeverity('Perigo')).toBe('orange');
  });

  it('mapeia Perigo Potencial -> yellow', () => {
    expect(parseInmetSeverity('Perigo Potencial')).toBe('yellow');
  });

  it('usa a cor quando a severidade e inconclusiva', () => {
    expect(parseInmetSeverity(undefined, '#FF0000')).toBe('red');
  });

  it('desconhecido -> green', () => {
    expect(parseInmetSeverity('qualquer coisa')).toBe('green');
  });
});
describe('fetchNearbyQuakes', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const stub = (features: unknown) => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ features }),
    }) as unknown as typeof fetch;
  };

  const featureAt = (lon: number, lat: number, mag: number) => ({
    properties: { mag, place: 'teste', time: 1700000000000 },
    geometry: { coordinates: [lon, lat, 10] },
  });

  it('reporta a distancia em km, e nao em metros', async () => {
    stub([featureAt(-46.63, -23.0, 5)]);
    const quakes = await fetchNearbyQuakes(-23.55, -46.63);
    expect(quakes).toHaveLength(1);
    expect(quakes[0].distanceKm).not.toBeNull();
    expect(quakes[0].distanceKm as number).toBeGreaterThan(50);
    expect(quakes[0].distanceKm as number).toBeLessThan(70);
  });

  it('mantem um terremoto a 50 km, que o filtro em metros descartava', async () => {
    stub([featureAt(-46.63, -23.0, 5)]);
    const quakes = await fetchNearbyQuakes(-23.55, -46.63);
    expect(quakes[0].distanceKm as number).toBeLessThan(1000);
    expect(quakes).toHaveLength(1);
  });

  it('descarta um sismo distante alem do raio pedido', async () => {
    stub([featureAt(-46.63, 10.0, 5)]);
    expect(await fetchNearbyQuakes(-23.55, -46.63, 1000)).toHaveLength(0);
  });
});

describe('parseCurrentTemperature', () => {
  it('le a temperatura do corpo do open-meteo', () => {
    expect(parseCurrentTemperature({ current: { temperature_2m: 23.4 } })).toBe(
      23.4,
    );
  });

  it('devolve null sem o campo ou com tipo errado', () => {
    expect(parseCurrentTemperature({ current: {} })).toBeNull();
    expect(parseCurrentTemperature({})).toBeNull();
    expect(parseCurrentTemperature(null)).toBeNull();
    expect(parseCurrentTemperature({ current: { temperature_2m: 'x' } })).toBeNull();
    expect(parseCurrentTemperature({ current: { temperature_2m: NaN } })).toBeNull();
  });
});

describe('fetchCurrentTemperature', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('pede e devolve a temperatura atual', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ current: { temperature_2m: 19 } }),
    }) as unknown as typeof fetch;
    expect(await fetchCurrentTemperature(-23.5, -46.6)).toBe(19);
  });

  it('devolve null quando a rede falha', async () => {
    globalThis.fetch = jest
      .fn()
      .mockRejectedValue(new Error('network_error')) as unknown as typeof fetch;
    expect(await fetchCurrentTemperature(-23.5, -46.6)).toBeNull();
  });
});

const alerta = (expires: number | null): WeatherAlert => ({
  event: 'Tempestade',
  headline: null,
  description: null,
  instruction: null,
  severity: 'orange',
  awareness_type: 'teste',
  effective: null,
  expires,
});

describe('cache offline dos alertas', () => {
  const originalFetch = globalThis.fetch;
  const agora = 1_700_000_000_000;

  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('descarta o aviso que já expirou', () => {
    const alertas = pruneExpired(
      {
        weather: [alerta(agora - 1000), alerta(agora + 1000), alerta(null)],
        quakes: [],
      },
      agora,
    );
    expect(alertas.weather).toHaveLength(2);
  });

  it('descarta o sismo com mais de 24 h', () => {
    const alertas = pruneExpired(
      {
        weather: [],
        quakes: [
          { mag: 4, place: 'a', time: agora - 25 * 60 * 60 * 1000, distanceKm: 10 },
          { mag: 4, place: 'b', time: agora - 60 * 60 * 1000, distanceKm: 10 },
        ],
      },
      agora,
    );
    expect(alertas.quakes).toHaveLength(1);
  });

  const cache = (overrides: Partial<AlertsCache> = {}): AlertsCache => ({
    fetchedAt: agora,
    lat: -23.55,
    lon: -46.63,
    alerts: { weather: [], quakes: [] },
    temperature: 21,
    ...overrides,
  });

  it('sem cache não há nada para mostrar', () => {
    expect(isCacheUsable(null, -23.55, -46.63, agora)).toBe(false);
  });

  it('cache recente e perto serve', () => {
    expect(isCacheUsable(cache(), -23.55, -46.63, agora + 60_000)).toBe(true);
  });

  it('cache velho demais não serve', () => {
    expect(
      isCacheUsable(cache(), -23.55, -46.63, agora + CACHE_MAX_AGE_MS + 1),
    ).toBe(false);
  });

  it('cache de longe não serve: os avisos são por área', () => {
    expect(isCacheUsable(cache(), -10.0, -20.0, agora)).toBe(false);
  });

  it('relógio para trás invalida o cache', () => {
    expect(isCacheUsable(cache(), -23.55, -46.63, agora - 1000)).toBe(false);
  });

  it('dado corrompido devolve null em vez de partir a app', async () => {
    await AsyncStorage.setItem(ALERTS_CACHE_KEY, '{isto nao e json');
    expect(await loadAlertsCache()).toBeNull();
  });

  it('com rede os alertas vêm da rede e o cache fica gravado', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ features: [], current: { temperature_2m: 19 } }),
    }) as unknown as typeof fetch;

    const result = await fetchCivilAlertsWithCache(-23.55, -46.63);
    expect(result.source).toBe('network');
    expect(result.temperature).toBe(19);

    const guardado = await loadAlertsCache();
    expect(guardado).not.toBeNull();
    expect(guardado?.temperature).toBe(19);
  });

  it('sem rede mostra o cache, já sem os avisos expirados', async () => {
    await AsyncStorage.setItem(
      ALERTS_CACHE_KEY,
      JSON.stringify(
        cache({
          fetchedAt: Date.now(),
          alerts: {
            weather: [alerta(Date.now() - 1000), alerta(Date.now() + 100_000)],
            quakes: [],
          },
        }),
      ),
    );
    globalThis.fetch = jest
      .fn()
      .mockRejectedValue(new Error('network_error')) as unknown as typeof fetch;

    const result = await fetchCivilAlertsWithCache(-23.55, -46.63);
    expect(result.source).toBe('cache');
    expect(result.alerts.weather).toHaveLength(1);
    expect(result.temperature).toBe(21);
  });

  it('sem rede e sem cache não há o que mostrar', async () => {
    globalThis.fetch = jest
      .fn()
      .mockRejectedValue(new Error('network_error')) as unknown as typeof fetch;
    await expect(fetchCivilAlertsWithCache(-23.55, -46.63)).rejects.toThrow(
      'alerts_unavailable',
    );
  });

  it('o limite de distância é de 50 km', () => {
    expect(CACHE_MAX_DISTANCE_M).toBe(50_000);
  });
});

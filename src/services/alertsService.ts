import { haversine } from '../utils/geo';
import {
  isCacheUsable,
  loadAlertsCache,
  pruneExpired,
  saveAlertsCache,
  type AlertsCache,
} from './alertsCache';

export type WeatherAlert = {
  event: string;
  headline: string | null;
  description: string | null;
  instruction: string | null;
  severity: 'green' | 'yellow' | 'orange' | 'red';
  awareness_type: string | null;
  effective: number | null;
  expires: number | null;
};

export type QuakeAlert = {
  mag: number;
  place: string;
  time: number;
  distanceKm: number | null;
};

export type CivilAlerts = {
  weather: WeatherAlert[];
  quakes: QuakeAlert[];
};

type RawWeatherAlert = {
  event?: string;
  headline?: string;
  description?: string;
  instruction?: string;
  severity?: string;
  awareness_level?: string;
  awareness_type?: string;
  effective?: string;
  expires?: string;
};

type RawInmetAlert = {
  severidade?: string;
  aviso_cor?: string;
  descricao?: string;
  instrucoes?: string;
  data_inicio?: string;
  data_fim?: string;
  poligono?: string;
};

const REQUEST_TIMEOUT = 10000;

export type SourceResult<T> = { data: T; ok: boolean };

const fetchJson = async (url: string): Promise<unknown> => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`http_${res.status}`);
    }
    return await res.json();
  } catch {
    throw new Error('network_error');
  } finally {
    clearTimeout(id);
  }
};

const parseSeverity = (
  severity?: string,
  awarenessLevel?: string,
): WeatherAlert['severity'] => {
  const level = (awarenessLevel ?? severity ?? '').toLowerCase();
  if (level.includes('red') || level.includes('extreme')) return 'red';
  if (level.includes('orange') || level.includes('severe')) return 'orange';
  if (level.includes('yellow') || level.includes('moderate')) return 'yellow';
  return 'green';
};

const toTime = (raw?: string): number | null => {
  if (!raw) return null;
  const t = new Date(raw).getTime();
  return Number.isFinite(t) ? t : null;
};

const fetchWeatherAlertsFull = async (
  latitude: number,
  longitude: number,
): Promise<SourceResult<WeatherAlert[]>> => {
  try {
    const data = (await fetchJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(
        4,
      )}&longitude=${longitude.toFixed(
        4,
      )}&forecast_days=3&alerts=true`,
    )) as { alerts?: RawWeatherAlert[] };
    const alerts = Array.isArray(data.alerts) ? data.alerts : [];
    const now = Date.now();
    return {
      ok: true,
      data: alerts
        .map(raw => ({
          event: raw.event ?? 'Alerta',
          headline: raw.headline ?? null,
          description: raw.description ?? null,
          instruction: raw.instruction ?? null,
          severity: parseSeverity(raw.severity, raw.awareness_level),
          awareness_type: raw.awareness_type ?? null,
          effective: toTime(raw.effective),
          expires: toTime(raw.expires),
        }))
        .filter(
          alert =>
            alert.severity !== 'green' &&
            (alert.expires === null || alert.expires > now),
        ),
    };
  } catch {
    return { data: [], ok: false };
  }
};

export const fetchWeatherAlerts = async (
  latitude: number,
  longitude: number,
): Promise<WeatherAlert[]> => (await fetchWeatherAlertsFull(latitude, longitude)).data;

/**
 * Lê a temperatura atual do corpo do open-meteo (`current.temperature_2m`).
 *
 * Fica separado do fetch para poder ser testado sem rede, como os outros
 * parsers deste serviço. Qualquer coisa fora do previsto devolve `null` — uma
 * temperatura errada seria pior do que nenhuma no widget.
 */
export const parseCurrentTemperature = (data: unknown): number | null => {
  const current = (data as { current?: { temperature_2m?: unknown } } | null)
    ?.current;
  const t = current?.temperature_2m;
  return typeof t === 'number' && Number.isFinite(t) ? t : null;
};

export const fetchCurrentTemperature = async (
  latitude: number,
  longitude: number,
): Promise<number | null> => {
  try {
    const data = await fetchJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(
        4,
      )}&longitude=${longitude.toFixed(
        4,
      )}&current=temperature_2m`,
    );
    return parseCurrentTemperature(data);
  } catch {
    return null;
  }
};

const fetchNearbyQuakesFull = async (
  latitude: number,
  longitude: number,
  maxDistanceKm = 1000,
  minMagnitude = 4,
): Promise<SourceResult<QuakeAlert[]>> => {
  try {
    const data = (await fetchJson(
      'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson',
    )) as {
      features?: Array<{
        properties?: {
          mag?: number | null;
          place?: string | null;
          time?: number | null;
        };
        geometry?: { coordinates?: number[] };
      }>;
    };
    const features = Array.isArray(data.features) ? data.features : [];
    return {
      ok: true,
      data: features
        .map(feature => {
          const props = feature.properties;
          const coords = feature.geometry?.coordinates;
          const mag = props?.mag ?? 0;
          if (mag < minMagnitude) return null;
          let distanceKm: number | null = null;
          if (coords && coords.length >= 2) {
            distanceKm =
              haversine(latitude, longitude, coords[1], coords[0]) / 1000;
          }
          return {
            mag,
            place: props?.place ?? 'Terremoto',
            time: props?.time ?? Date.now(),
            distanceKm,
          };
        })
        .filter(
          (quake): quake is QuakeAlert =>
            quake !== null &&
            (quake.distanceKm === null || quake.distanceKm <= maxDistanceKm),
        )
        .sort((a, b) => b.mag - a.mag)
        .slice(0, 8),
    };
  } catch {
    return { data: [], ok: false };
  }
};

export const fetchNearbyQuakes = async (
  latitude: number,
  longitude: number,
  maxDistanceKm = 1000,
  minMagnitude = 4,
): Promise<QuakeAlert[]> =>
  (await fetchNearbyQuakesFull(latitude, longitude, maxDistanceKm, minMagnitude))
    .data;

type RawIpmaAlert = {
  text?: string;
  awarenessTypeName?: string;
  awarenessLevelID?: string;
  idAreaAviso?: string;
  startTime?: string;
  endTime?: string;
};

const IPMA_AREAS: { code: string; lat: number; lon: number }[] = [
  { code: 'AVR', lat: 40.6413, lon: -8.6535 },
  { code: 'BJA', lat: 38.02, lon: -7.87 },
  { code: 'BRG', lat: 41.5475, lon: -8.4227 },
  { code: 'BGC', lat: 41.8076, lon: -6.7606 },
  { code: 'CBO', lat: 39.8217, lon: -7.4957 },
  { code: 'CBR', lat: 40.2081, lon: -8.4194 },
  { code: 'EVR', lat: 38.5701, lon: -7.9104 },
  { code: 'FAR', lat: 37.0146, lon: -7.9331 },
  { code: 'GDA', lat: 40.5379, lon: -7.2647 },
  { code: 'LRA', lat: 39.7473, lon: -8.8069 },
  { code: 'LSB', lat: 38.766, lon: -9.1286 },
  { code: 'PTG', lat: 39.29, lon: -7.42 },
  { code: 'PTO', lat: 41.158, lon: -8.6294 },
  { code: 'STM', lat: 39.2, lon: -8.74 },
  { code: 'STB', lat: 38.5246, lon: -8.8856 },
  { code: 'VCT', lat: 41.6952, lon: -8.8365 },
  { code: 'VRL', lat: 41.3053, lon: -7.744 },
  { code: 'VIS', lat: 40.6585, lon: -7.912 },
  { code: 'MCS', lat: 32.6485, lon: -16.9084 },
  { code: 'MPS', lat: 33.07, lon: -16.34 },
  { code: 'AOR', lat: 37.7415, lon: -25.6677 },
  { code: 'ACE', lat: 38.5325, lon: -28.5237 },
  { code: 'AOC', lat: 39.45, lon: -31.13 },
];

type Pt = number[];

export const inmetRings = (geojson: string): Pt[][] => {
  try {
    const parsed = JSON.parse(geojson) as {
      type?: string;
      coordinates?: unknown;
    };
    const coords = parsed.coordinates as unknown;
    if (!Array.isArray(coords)) return [];
    const rings: Pt[][] = [];
    if (parsed.type === 'Polygon') {
      (coords as Pt[][]).forEach(ring => rings.push(ring));
    } else if (parsed.type === 'MultiPolygon') {
      (coords as Pt[][][]).forEach(poly =>
        poly.forEach(ring => rings.push(ring)),
      );
    }
    return rings;
  } catch {
    return [];
  }
};

export const pointInRing = (lat: number, lon: number, ring: Pt[]): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [lonI, latI] = ring[i];
    const [lonJ, latJ] = ring[j];
    const intersects =
      latI > lat !== latJ > lat &&
      lon < ((lonJ - lonI) * (lat - latI)) / (latJ - latI) + lonI;
    if (intersects) inside = !inside;
  }
  return inside;
};

export const parseInmetSeverity = (
  value?: string,
  color?: string,
): WeatherAlert['severity'] => {
  const level = (value ?? '').toLowerCase();
  const hex = (color ?? '').toUpperCase();
  if (level.includes('grande') || hex === '#FF0000') return 'red';
  if (level.includes('potencial')) return 'yellow';
  if (level.includes('perigo') || hex === '#FF9900') return 'orange';
  return 'green';
};

const fetchInmetAlertsFull = async (
  latitude: number,
  longitude: number,
): Promise<SourceResult<WeatherAlert[]>> => {
  try {
    const data = (await fetchJson(
      'https://apiprevmet3.inmet.gov.br/avisos/ativos',
    )) as { hoje?: RawInmetAlert[]; futuro?: RawInmetAlert[] };
    const now = Date.now();
    const items = [
      ...(Array.isArray(data.hoje) ? data.hoje : []),
      ...(Array.isArray(data.futuro) ? data.futuro : []),
    ];
    return {
      ok: true,
      data: items
        .map((raw): WeatherAlert | null => {
          const rings =
            typeof raw.poligono === 'string' ? inmetRings(raw.poligono) : [];
          if (
            rings.length === 0 ||
            !rings.some(ring => pointInRing(latitude, longitude, ring))
          ) {
            return null;
          }
          const expires = raw.data_fim ? toTime(raw.data_fim) : null;
          if (expires !== null && expires < now) return null;
          const severity = parseInmetSeverity(raw.severidade, raw.aviso_cor);
          if (severity === 'green') return null;
          return {
            event: raw.severidade ?? 'Aviso INMET',
            headline: raw.descricao ?? null,
            description: raw.descricao ?? null,
            instruction: raw.instrucoes ?? null,
            severity,
            awareness_type: 'INMET',
            effective: raw.data_inicio ? toTime(raw.data_inicio) : null,
            expires,
          };
        })
        .filter((a): a is WeatherAlert => a !== null)
        .slice(0, 6),
    };
  } catch {
    return { data: [], ok: false };
  }
};

export const fetchInmetAlerts = async (
  latitude: number,
  longitude: number,
): Promise<WeatherAlert[]> => (await fetchInmetAlertsFull(latitude, longitude)).data;

export const parseIpmaAlerts = (
  data: unknown,
  latitude: number,
  longitude: number,
): WeatherAlert[] => {
  if (!Array.isArray(data)) return [];
  let area: string | null = null;
  let bestDistance = Infinity;
  for (const candidate of IPMA_AREAS) {
    const distance = haversine(
      latitude,
      longitude,
      candidate.lat,
      candidate.lon,
    );
    if (distance < bestDistance) {
      bestDistance = distance;
      area = candidate.code;
    }
  }
  if (area === null || bestDistance > 250_000) return [];
  const now = Date.now();
  return data
    .filter(
      (raw): raw is RawIpmaAlert =>
        !!raw &&
        typeof raw === 'object' &&
        String((raw as RawIpmaAlert).idAreaAviso ?? '').toUpperCase() === area,
    )
    .map((raw): WeatherAlert => {
      const severity = parseSeverity(raw.awarenessLevelID);
      return {
        event: raw.awarenessTypeName ?? 'Aviso IPMA',
        headline: raw.text || null,
        description: raw.text || null,
        instruction: null,
        severity,
        awareness_type: 'IPMA',
        effective: toTime(raw.startTime),
        expires: toTime(raw.endTime),
      };
    })
    .filter(
      alert =>
        alert.severity !== 'green' &&
        (alert.expires === null || alert.expires > now),
    )
    .slice(0, 6);
};

const fetchIpmaAlertsFull = async (
  latitude: number,
  longitude: number,
): Promise<SourceResult<WeatherAlert[]>> => {
  try {
    const data = await fetchJson(
      'https://api.ipma.pt/open-data/forecast/warnings/warnings_www.json',
    );
    return { data: parseIpmaAlerts(data, latitude, longitude), ok: true };
  } catch {
    return { data: [], ok: false };
  }
};

export const fetchIpmaAlerts = async (
  latitude: number,
  longitude: number,
): Promise<WeatherAlert[]> => (await fetchIpmaAlertsFull(latitude, longitude)).data;

export const fetchCivilAlerts = async (
  latitude: number,
  longitude: number,
): Promise<CivilAlerts> => {
  const [weather, quakes, inmet, ipma] = await Promise.all([
    fetchWeatherAlerts(latitude, longitude),
    fetchNearbyQuakes(latitude, longitude),
    fetchInmetAlerts(latitude, longitude),
    fetchIpmaAlerts(latitude, longitude),
  ]);
  return { weather: [...weather, ...inmet, ...ipma], quakes };
};

export type CivilAlertsSource = 'network' | 'cache';

export type CivilAlertsResult = {
  alerts: CivilAlerts;
  source: CivilAlertsSource;
  fetchedAt: number;
  temperature: number | null;
};

export const fetchCivilAlertsWithStatus = async (
  latitude: number,
  longitude: number,
): Promise<{ alerts: CivilAlerts; ok: boolean }> => {
  const [weather, quakes, inmet, ipma] = await Promise.all([
    fetchWeatherAlertsFull(latitude, longitude),
    fetchNearbyQuakesFull(latitude, longitude),
    fetchInmetAlertsFull(latitude, longitude),
    fetchIpmaAlertsFull(latitude, longitude),
  ]);
  return {
    ok: weather.ok || quakes.ok || inmet.ok || ipma.ok,
    alerts: {
      weather: [...weather.data, ...inmet.data, ...ipma.data],
      quakes: quakes.data,
    },
  };
};

export const fetchCivilAlertsWithCache = async (
  latitude: number,
  longitude: number,
): Promise<CivilAlertsResult> => {
  const now = Date.now();
  const [{ alerts, ok }, temperature] = await Promise.all([
    fetchCivilAlertsWithStatus(latitude, longitude),
    fetchCurrentTemperature(latitude, longitude),
  ]);

  if (ok) {
    const cache: AlertsCache = {
      fetchedAt: now,
      lat: latitude,
      lon: longitude,
      alerts,
      temperature,
    };
    await saveAlertsCache(cache);
    return { alerts, source: 'network', fetchedAt: now, temperature };
  }

  const cache = await loadAlertsCache();
  if (cache && isCacheUsable(cache, latitude, longitude, now)) {
    return {
      alerts: pruneExpired(cache.alerts, now),
      source: 'cache',
      fetchedAt: cache.fetchedAt,
      temperature: cache.temperature,
    };
  }

  throw new Error('alerts_unavailable');
};

export const isSevere = (alerts: CivilAlerts): boolean =>
  alerts.weather.some(
    alert => alert.severity === 'orange' || alert.severity === 'red',
  ) || alerts.quakes.some(quake => quake.mag >= 5.5);
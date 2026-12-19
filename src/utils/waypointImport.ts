/**
 * Trazer pontos de fora (ideia #140): GeoJSON colado, lista JSON e a ligação
 * partilhada (`bussola://wp?lat=..&lon=..&name=..`).
 *
 * O parser é puro — recebe texto e devolve pontos validados, ou o motivo
 * pelo qual não deu. O ecrã só decide o que fazer com o resultado.
 *
 * O que é aceite:
 *
 *   - GeoJSON de pontos: `Point`, `MultiPoint`, `Feature(s)`,
 *     `FeatureCollection`, `GeometryCollection` — o nome vem de
 *     `properties.name` ou `properties.title`, e a altitude do terceiro
 *     valor das coordenadas, quando vier;
 *   - uma lista JSON directa de `{ name, lat|latitude, lon|longitude }`,
 *     que é o formato de exportação de meia dúzia de ferramentas;
 *   - a ligação `bussola://wp?lat=..&lon=..&name=..` (um ponto só).
 *
 * O que não é: linhas e poligonos (essas são trilhas — o importador das
 * Definições trata delas), e coordenadas fora do mundo.
 */

export type WaypointPoint = {
  name: string | null;
  latitude: number;
  longitude: number;
  altitude: number | null;
};

export type WaypointImportError = 'empty' | 'invalid' | 'no_points';

export type WaypointImportResult =
  | { ok: true; points: WaypointPoint[] }
  | { ok: false; error: WaypointImportError };

/** O prefixo da ligação partilhada de um ponto. */
export const WAYPOINT_URL_PREFIX = 'bussola://wp';

/** O nome de um ponto partilhado não é um depósito de texto. */
export const WAYPOINT_URL_MAX_NAME = 80;

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isValidCoord = (lat: number, lon: number): boolean =>
  Number.isFinite(lat) &&
  Number.isFinite(lon) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lon) <= 180;

const nameFrom = (properties: unknown): string | null => {
  if (!properties || typeof properties !== 'object') return null;
  const props = properties as Record<string, unknown>;
  const name = typeof props.name === 'string' ? props.name : null;
  const title = typeof props.title === 'string' ? props.title : null;
  const chosen = name ?? title;
  if (!chosen) return null;
  const trimmed = chosen.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const altitudeFrom = (coord: unknown): number | null => {
  if (!Array.isArray(coord) || coord.length < 3) return null;
  return isFiniteNumber(coord[2]) ? coord[2] : null;
};

const pointFromCoord = (
  coord: unknown,
  name: string | null,
): WaypointPoint | null => {
  if (!Array.isArray(coord) || coord.length < 2) return null;
  const lon = Number(coord[0]);
  const lat = Number(coord[1]);
  if (!isValidCoord(lat, lon)) return null;
  return { name, latitude: lat, longitude: lon, altitude: altitudeFrom(coord) };
};

/**
 * Percorre o GeoJSON à procura de pontos. `FeatureCollection` e
 * `GeometryCollection` abrem os filhos; `Feature` traz as propriedades para
 * a geometria; `Point` e `MultiPoint` dão as coordenadas. Qualquer outra
 * coisa (linha, polígono, texto solto) é ignorada em silêncio — quem cola
 * um ficheiro misto espera os pontos, não um erro pelas linhas.
 */
const collectGeoPoints = (
  node: unknown,
  out: WaypointPoint[],
  inheritedName: string | null,
): void => {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return;
  const obj = node as Record<string, unknown>;
  const type = typeof obj.type === 'string' ? obj.type : '';

  if (type === 'Feature') {
    collectGeoPoints(obj.geometry, out, nameFrom(obj.properties) ?? inheritedName);
    return;
  }
  if (type === 'FeatureCollection') {
    // Uma coleção pode trazer um nome geral (`properties.name`); os filhos
    // sem nome dele herdam. Não é RFC, mas é o que algumas exportações fazem.
    const collectionName = nameFrom(obj.properties) ?? inheritedName;
    const features = Array.isArray(obj.features) ? obj.features : [];
    for (const feature of features) {
      collectGeoPoints(feature, out, collectionName);
    }
    return;
  }
  if (type === 'GeometryCollection') {
    const collectionName = nameFrom(obj.properties) ?? inheritedName;
    const geometries = Array.isArray(obj.geometries) ? obj.geometries : [];
    for (const geometry of geometries) {
      collectGeoPoints(geometry, out, collectionName);
    }
    return;
  }

  const name = nameFrom(obj.properties) ?? inheritedName;
  if (type === 'Point') {
    const point = pointFromCoord(obj.coordinates, name);
    if (point) out.push(point);
    return;
  }
  if (type === 'MultiPoint') {
    const coords = Array.isArray(obj.coordinates) ? obj.coordinates : [];
    for (const coord of coords) {
      const point = pointFromCoord(coord, name);
      if (point) out.push(point);
    }
  }
};

/** A lista JSON directa: `{ name, lat|latitude, lon|longitude }`. */
const collectListPoints = (list: unknown[], out: WaypointPoint[]): void => {
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const lat = isFiniteNumber(obj.lat) ? obj.lat : isFiniteNumber(obj.latitude) ? obj.latitude : NaN;
    const lon = isFiniteNumber(obj.lon) ? obj.lon : isFiniteNumber(obj.longitude) ? obj.longitude : NaN;
    if (!isValidCoord(lat, lon)) continue;
    const name =
      typeof obj.name === 'string' && obj.name.trim().length > 0
        ? obj.name.trim()
        : null;
    out.push({
      name,
      latitude: lat,
      longitude: lon,
      altitude: isFiniteNumber(obj.alt) ? obj.alt : null,
    });
  }
};

/**
 * Lê o texto colado. `empty` é o campo vazio; `invalid` o que não é JSON;
 * `no_points` o JSON que lá está sem nenhum ponto válido (um GeoJSON só de
 * linhas, por exemplo).
 */
export const parseWaypointImport = (text: string): WaypointImportResult => {
  const source = (text ?? '').trim();
  if (!source) return { ok: false, error: 'empty' };
  if (!source.startsWith('{') && !source.startsWith('[')) {
    return { ok: false, error: 'invalid' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    return { ok: false, error: 'invalid' };
  }
  const points: WaypointPoint[] = [];
  if (Array.isArray(parsed)) {
    collectListPoints(parsed, points);
  } else {
    collectGeoPoints(parsed, points, null);
  }
  if (points.length === 0) return { ok: false, error: 'no_points' };
  return { ok: true, points };
};

/**
 * A ligação partilhada de um ponto: `bussola://wp?lat=..&lon=..&name=..`.
 * O nome é opcional (quem recebe decide o rótulo); coordenadas fora do
 * mundo ou em falta devolvem `null` — um link partido não abre um ponto
 * fantasma.
 */
export const parseWaypointUrl = (
  url: string | null | undefined,
): WaypointPoint | null => {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.toLowerCase().startsWith(WAYPOINT_URL_PREFIX)) return null;
  const rest = trimmed.slice(WAYPOINT_URL_PREFIX.length).replace(/^\/+/, '');
  const query = rest.includes('?') ? rest.slice(rest.indexOf('?') + 1) : rest;
  const params = new Map<string, string>();
  for (const part of query.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    params.set(part.slice(0, eq).trim().toLowerCase(), part.slice(eq + 1));
  }
  // Sem parâmetro — ou com valor vazio — não há ponto: `Number(null)` é 0 e
  // (0,0) é o meio do oceano, não um ponto fantasma à espera de ser guardado.
  const latRaw = params.get('lat');
  const lonRaw = params.get('lon');
  if (!latRaw || !lonRaw) return null;
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!isValidCoord(lat, lon)) return null;
  const rawName = params.get('name');
  let name: string | null = null;
  if (rawName) {
    try {
      const decoded = decodeURIComponent(rawName).trim();
      if (decoded.length > 0) name = decoded.slice(0, WAYPOINT_URL_MAX_NAME);
    } catch {
      // Um nome com escape partido não invalida o ponto: entra sem nome.
    }
  }
  return { name, latitude: lat, longitude: lon, altitude: null };
};

/** O contrário de `parseWaypointUrl`: a ligação que se partilha. */
export const buildWaypointUrl = (
  wp: { name: string; latitude: number; longitude: number },
): string =>
  `${WAYPOINT_URL_PREFIX}?lat=${wp.latitude}&lon=${wp.longitude}&name=${encodeURIComponent(wp.name)}`;
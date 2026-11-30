import {
  computeTrackStats,
  type RecordedTrack,
  type TrackPoint,
} from '../services/trackService';

export type TrackImportFormat = 'gpx' | 'kml' | 'geojson';
export type TrackImportError = 'empty' | 'unsupported' | 'invalid' | 'no_points';

export type TrackImportOptions = {
  fileName?: string;
  defaultName?: string;
};

export type TrackImportResult =
  | { ok: true; format: TrackImportFormat; tracks: RecordedTrack[] }
  | { ok: false; error: TrackImportError };

type RawTrack = { name: string | null; points: TrackPoint[] };
type GeoLine = { name: string | null; coordinates: number[][] };
type KmlCoord = { lon: number; lat: number; alt: number | null };

const decodeEntities = (raw: string) =>
  raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCharCode(Number(code)),
    );

const cleanText = (raw: string | undefined | null) =>
  decodeEntities(
    (raw ?? '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]*>/g, ''),
  ).trim();

const tagPattern = (name: string) =>
  new RegExp(
    `<(?:[\\w.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}>`,
    'i',
  );

const readTag = (block: string, name: string): string | null => {
  const match = block.match(tagPattern(name));
  const value = match ? cleanText(match[1]) : '';
  return value.length > 0 ? value : null;
};

const readAttr = (attrs: string, name: string): string | null => {
  const match = attrs.match(
    new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, 'i'),
  );
  return match ? decodeEntities(match[2]) : null;
};

const numberOrNull = (value: string | null | undefined): number | null => {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const timeOrFallback = (value: string | null | undefined, index: number) => {
  if (value) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return index * 1000;
};

const parseGpxPoints = (block: string): TrackPoint[] => {
  const points: TrackPoint[] = [];
  const pattern =
    /<(?:[\w.-]+:)?trkpt\b([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?trkpt>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(block)) !== null) {
    const lat = numberOrNull(readAttr(match[1], 'lat'));
    const lon = numberOrNull(readAttr(match[1], 'lon'));
    if (lat == null || lon == null) continue;
    const alt = numberOrNull(readTag(match[2], 'ele') ?? readAttr(match[1], 'ele'));
    points.push({
      lat,
      lon,
      alt,
      ts: timeOrFallback(readTag(match[2], 'time'), points.length),
    });
  }
  return points;
};

const parseKmlCoord = (raw: string): KmlCoord | null => {
  const values = raw
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (
    values.length < 2 ||
    !Number.isFinite(values[0]) ||
    !Number.isFinite(values[1])
  ) {
    return null;
  }
  return {
    lon: values[0],
    lat: values[1],
    alt: Number.isFinite(values[2]) ? values[2] : null,
  };
};

const matchAllContents = (block: string, name: string) =>
  [
    ...block.matchAll(
      new RegExp(
        `<(?:[\\w.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}>`,
        'gi',
      ),
    ),
  ].map(match => match[1]);

const parseKmlBlock = (block: string): RawTrack => {
  const rawCoords = matchAllContents(block, 'coordinates')
    .flatMap(content => content.trim().split(/\s+/))
    .map(parseKmlCoord)
    .filter((coord): coord is KmlCoord => coord !== null);
  const rawGxCoords = matchAllContents(block, 'coord')
    .map(parseKmlCoord)
    .filter((coord): coord is KmlCoord => coord !== null);
  const coords = rawCoords.length > 0 ? rawCoords : rawGxCoords;
  const times = matchAllContents(block, 'when').map(cleanText);
  return {
    name: readTag(block, 'name'),
    points: coords.map((coord, index) => ({
      lat: coord.lat,
      lon: coord.lon,
      alt: coord.alt,
      ts: timeOrFallback(times[index] ?? null, index),
    })),
  };
};

const collectGeoLines = (
  node: unknown,
  out: GeoLine[],
  inheritedName: string | null,
): void => {
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  const type = typeof obj.type === 'string' ? obj.type : '';
  const properties = obj.properties as Record<string, unknown> | undefined;
  const name =
    (typeof properties?.name === 'string'
      ? properties.name
      : typeof properties?.title === 'string'
        ? properties.title
        : null) ?? inheritedName;

  if (type === 'Feature') {
    collectGeoLines(obj.geometry, out, name);
    return;
  }
  if (type === 'FeatureCollection') {
    const features = Array.isArray(obj.features) ? obj.features : [];
    for (const feature of features) collectGeoLines(feature, out, name);
    return;
  }
  if (type === 'GeometryCollection') {
    const geometries = Array.isArray(obj.geometries) ? obj.geometries : [];
    for (const geometry of geometries) collectGeoLines(geometry, out, name);
    return;
  }

  const coords = obj.coordinates;
  if (!Array.isArray(coords)) return;
  if (type === 'LineString') {
    out.push({ name, coordinates: coords as number[][] });
  } else if (type === 'MultiLineString' || type === 'Polygon') {
    for (const line of coords as number[][][]) {
      out.push({ name, coordinates: line });
    }
  } else if (type === 'MultiPolygon') {
    for (const polygon of coords as number[][][][]) {
      for (const ring of polygon) {
        out.push({ name, coordinates: ring });
      }
    }
  }
};

const geoPoints = (line: GeoLine): TrackPoint[] => {
  const points: TrackPoint[] = [];
  for (let index = 0; index < line.coordinates.length; index += 1) {
    const coord = line.coordinates[index];
    if (!Array.isArray(coord) || coord.length < 2) continue;
    const lon = Number(coord[0]);
    const lat = Number(coord[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const altValue = numberOrNull(String(coord[2]));
    const rawTime = coord[3];
    points.push({
      lat,
      lon,
      alt: altValue,
      ts:
        typeof rawTime === 'number' && Number.isFinite(rawTime)
          ? rawTime
          : timeOrFallback(
              typeof rawTime === 'string' ? rawTime : null,
              index,
            ),
    });
  }
  return points;
};

const isValidPoint = (point: TrackPoint) =>
  Number.isFinite(point.lat) &&
  Number.isFinite(point.lon) &&
  Math.abs(point.lat) <= 90 &&
  Math.abs(point.lon) <= 180;

const makeTrack = (
  raw: RawTrack,
  format: TrackImportFormat,
  index: number,
  total: number,
  options: TrackImportOptions,
): RecordedTrack | null => {
  const points = raw.points.filter(isValidPoint);
  if (points.length < 2) return null;
  const fileBase = options.fileName?.replace(/\.[^.]+$/, '').trim();
  const fallback = fileBase || options.defaultName || 'Trilha importada';
  const suffix = total > 1 ? ` ${index + 1}` : '';
  const startedAt = points[0].ts;
  return {
    id: `import-${format}-${startedAt.toString(36)}-${index}`,
    name: raw.name || `${fallback}${suffix}`,
    startedAt,
    endedAt: points[points.length - 1].ts,
    points,
    pois: [],
    ...computeTrackStats(points),
  };
};

export const detectTrackFormat = (
  text: string,
  fileName?: string,
): TrackImportFormat | null => {
  const name = (fileName ?? '').toLowerCase();
  if (name.endsWith('.gpx')) return 'gpx';
  if (name.endsWith('.kml')) return 'kml';
  if (name.endsWith('.geojson') || name.endsWith('.json')) return 'geojson';

  const source = (text ?? '').trimStart();
  if (!source) return null;
  const head = source.slice(0, 4000);
  if (/<gpx\b|<trkpt\b|<trkseg\b/i.test(head)) return 'gpx';
  if (/<kml\b|<Placemark\b|<LineString\b|<gx:Track\b/i.test(head)) {
    return 'kml';
  }
  if (source.startsWith('{') || source.startsWith('[')) {
    try {
      const parsed = JSON.parse(source);
      if (parsed && typeof parsed === 'object') {
        const type =
          !Array.isArray(parsed) && typeof (parsed as { type?: unknown }).type === 'string'
            ? String((parsed as { type: string }).type)
            : '';
        const geoTypes = new Set([
          'Feature',
          'FeatureCollection',
          'Point',
          'MultiPoint',
          'LineString',
          'MultiLineString',
          'Polygon',
          'MultiPolygon',
          'GeometryCollection',
        ]);
        if (geoTypes.has(type) || Array.isArray(parsed)) return 'geojson';
      }
    } catch {
      return null;
    }
  }
  return null;
};

export const parseTrackImport = (
  text: string,
  options: TrackImportOptions = {},
): TrackImportResult => {
  const source = (text ?? '').trim();
  if (!source) return { ok: false, error: 'empty' };
  const format = detectTrackFormat(source, options.fileName);
  if (!format) return { ok: false, error: 'unsupported' };

  let raws: RawTrack[] = [];
  if (format === 'gpx') {
    const trks = [
      ...source.matchAll(
        /<(?:[\w.-]+:)?trk\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?trk>/gi,
      ),
    ];
    raws =
      trks.length > 0
        ? trks.map(match => ({
            name: readTag(match[1], 'name'),
            points: parseGpxPoints(match[1]),
          }))
        : [{ name: readTag(source, 'name'), points: parseGpxPoints(source) }];
  } else if (format === 'kml') {
    const placemarks = [
      ...source.matchAll(
        /<(?:[\w.-]+:)?Placemark\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?Placemark>/gi,
      ),
    ];
    const blocks = placemarks.length > 0 ? placemarks.map(m => m[1]) : [source];
    raws = blocks.map(parseKmlBlock);
  } else {
    let parsed: unknown;
    try {
      parsed = JSON.parse(source);
    } catch {
      return { ok: false, error: 'invalid' };
    }
    const lines: GeoLine[] = [];
    collectGeoLines(parsed, lines, null);
    raws = lines.map(line => ({ name: line.name, points: geoPoints(line) }));
  }

  const tracks = raws
    .map((raw, index) => makeTrack(raw, format, index, raws.length, options))
    .filter((track): track is RecordedTrack => track !== null);
  if (tracks.length === 0) return { ok: false, error: 'no_points' };
  return { ok: true, format, tracks };
};

export const parseBaseMapGeoJson = (text: string): number[][][] | null => {
  const source = (text ?? '').trim();
  if (!source.startsWith('{') && !source.startsWith('[')) return null;
  try {
    const lines: GeoLine[] = [];
    collectGeoLines(JSON.parse(source), lines, null);
    return lines
      .map(line =>
        line.coordinates.filter(
          coord =>
            Array.isArray(coord) &&
            Number.isFinite(Number(coord[0])) &&
            Number.isFinite(Number(coord[1])),
        ),
      )
      .filter(line => line.length >= 2);
  } catch {
    return null;
  }
};

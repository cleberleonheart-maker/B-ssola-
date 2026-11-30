import {
  detectTrackFormat,
  parseBaseMapGeoJson,
  parseTrackImport,
} from '../src/utils/trackImport';

const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>Trilha A</name><trkseg>
    <trkpt lat="38.72" lon="-9.14"><ele>10</ele><time>2026-01-01T10:00:00Z</time></trkpt>
    <trkpt lat="38.73" lon="-9.13"><ele>30</ele><time>2026-01-01T10:01:00Z</time></trkpt>
  </trkseg></trk>
</gpx>`;

const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2">
<Document><Placemark><name>Caminho</name><LineString>
<coordinates>-9.14,38.72,10 -9.13,38.73,15</coordinates>
</LineString></Placemark></Document></kml>`;

const geojson = JSON.stringify({
  type: 'Feature',
  properties: { name: 'Geo' },
  geometry: {
    type: 'LineString',
    coordinates: [
      [-9.14, 38.72, 10],
      [-9.13, 38.73, 12],
    ],
  },
});

describe('detectTrackFormat', () => {
  it('detecta pelo conteudo', () => {
    expect(detectTrackFormat(gpx)).toBe('gpx');
    expect(detectTrackFormat(kml)).toBe('kml');
    expect(detectTrackFormat(geojson)).toBe('geojson');
  });

  it('detecta pela extensao', () => {
    expect(detectTrackFormat('conteudo', 'trilha.GPX')).toBe('gpx');
    expect(detectTrackFormat('conteudo', 'trilha.kml')).toBe('kml');
  });

  it('recusa texto que nao e trilha', () => {
    expect(detectTrackFormat('ola mundo')).toBeNull();
    expect(detectTrackFormat('{"tipo":"qualquer"}')).toBeNull();
  });
});

describe('parseTrackImport', () => {
  it('normaliza GPX para o formato do trackService', () => {
    const result = parseTrackImport(gpx);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.format).toBe('gpx');
    expect(result.tracks).toHaveLength(1);
    const track = result.tracks[0];
    expect(track.name).toBe('Trilha A');
    expect(track.points).toHaveLength(2);
    expect(track.points[0]).toMatchObject({ lat: 38.72, lon: -9.14, alt: 10 });
    expect(track.startedAt).toBe(Date.parse('2026-01-01T10:00:00Z'));
    expect(track.endedAt).toBe(Date.parse('2026-01-01T10:01:00Z'));
    expect(track.distance).toBeGreaterThan(1000);
    expect(track.eleGain).toBe(20);
    expect(track.eleLoss).toBe(0);
    expect(track.pois).toEqual([]);
  });

  it('normaliza KML com coordenadas lon,lat,alt', () => {
    const result = parseTrackImport(kml);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const track = result.tracks[0];
    expect(track.name).toBe('Caminho');
    expect(track.points[0]).toMatchObject({ lat: 38.72, lon: -9.14, alt: 10 });
    expect(track.points[1]).toMatchObject({ lat: 38.73, lon: -9.13, alt: 15 });
  });

  it('normaliza GeoJSON e usa o nome do arquivo quando falta nome', () => {
    const result = parseTrackImport(geojson, {
      fileName: 'meu-trajeto.geojson',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.format).toBe('geojson');
    expect(result.tracks[0].name).toBe('Geo');
    expect(result.tracks[0].points).toHaveLength(2);
    expect(result.tracks[0].points[1].alt).toBe(12);
  });

  it('devolve erro para entrada vazia, nao suportada ou sem pontos', () => {
    expect(parseTrackImport('')).toEqual({ ok: false, error: 'empty' });
    expect(parseTrackImport('texto')).toEqual({
      ok: false,
      error: 'unsupported',
    });
    expect(
      parseTrackImport('{"type":"Point","coordinates":[-9.14,38.72]}'),
    ).toEqual({ ok: false, error: 'no_points' });
  });
});

describe('parseBaseMapGeoJson', () => {
  it('extrai linhas e aneis de poligonos para a base offline', () => {
    const data = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [-9.14, 38.72],
              [-9.13, 38.73],
            ],
          },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [-9.2, 38.7],
                [-9.1, 38.7],
                [-9.2, 38.8],
              ],
            ],
          },
        },
      ],
    });
    const lines = parseBaseMapGeoJson(data);
    expect(lines).not.toBeNull();
    expect(lines).toHaveLength(2);
    expect(lines?.[0][0]).toEqual([-9.14, 38.72]);
    expect(lines?.[1]).toHaveLength(3);
  });

  it('devolve null para GeoJSON invalido', () => {
    expect(parseBaseMapGeoJson('não é json')).toBeNull();
    expect(parseBaseMapGeoJson('{"type":"Point","coordinates":[0,0]}')).toEqual(
      [],
    );
  });
});

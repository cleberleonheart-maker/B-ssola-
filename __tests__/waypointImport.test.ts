import {
  WAYPOINT_URL_PREFIX,
  buildWaypointUrl,
  parseWaypointImport,
  parseWaypointUrl,
} from '../src/utils/waypointImport';

describe('waypointImport — o GeoJSON de pontos', () => {
  it('lê um Point solto', () => {
    const result = parseWaypointImport(
      JSON.stringify({ type: 'Point', coordinates: [-46.6, -23.5] }),
    );
    expect(result).toEqual({
      ok: true,
      points: [{ name: null, latitude: -23.5, longitude: -46.6, altitude: null }],
    });
  });

  it('lê um FeatureCollection e traz o nome das propriedades', () => {
    const result = parseWaypointImport(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Casa' },
            geometry: { type: 'Point', coordinates: [-46.6, -23.5, 12] },
          },
          {
            type: 'Feature',
            properties: { title: 'Trabalho' },
            geometry: { type: 'Point', coordinates: [-46.7, -23.6] },
          },
        ],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.points).toEqual([
      { name: 'Casa', latitude: -23.5, longitude: -46.6, altitude: 12 },
      { name: 'Trabalho', latitude: -23.6, longitude: -46.7, altitude: null },
    ]);
  });

  it('lê MultiPoint e GeometryCollection', () => {
    const multi = parseWaypointImport(
      JSON.stringify({
        type: 'MultiPoint',
        coordinates: [
          [-46.6, -23.5],
          [-46.7, -23.6],
        ],
      }),
    );
    expect(multi.ok && multi.points).toHaveLength(2);

    const geo = parseWaypointImport(
      JSON.stringify({
        type: 'GeometryCollection',
        geometries: [
          { type: 'Point', coordinates: [-46.6, -23.5] },
          { type: 'LineString', coordinates: [[0, 0], [1, 1]] },
        ],
      }),
    );
    // A linha é ignorada em silêncio: quem cola um ficheiro misto espera os
    // pontos, não um erro pelas linhas.
    expect(geo.ok && geo.points).toHaveLength(1);
  });

  it('herda o nome do FeatureCollection para os filhos sem nome', () => {
    const result = parseWaypointImport(
      JSON.stringify({
        type: 'FeatureCollection',
        properties: { name: 'Rota da praia' },
        features: [
          { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] } },
        ],
      }),
    );
    expect(result.ok && result.points[0].name).toBe('Rota da praia');
  });

  it('descarta coordenadas fora do mundo', () => {
    const result = parseWaypointImport(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 95] } },
          { type: 'Feature', geometry: { type: 'Point', coordinates: [200, 0] } },
          { type: 'Feature', geometry: { type: 'Point', coordinates: ['a', 0] } },
          { type: 'Feature', geometry: { type: 'Point', coordinates: [-46.6, -23.5] } },
        ],
      }),
    );
    expect(result.ok && result.points).toHaveLength(1);
  });
});

describe('waypointImport — a lista JSON directa', () => {
  it('aceita lat/lon e latitude/longitude', () => {
    const result = parseWaypointImport(
      JSON.stringify([
        { name: 'A', lat: -23.5, lon: -46.6 },
        { name: 'B', latitude: 38.7, longitude: -9.3, alt: 100 },
      ]),
    );
    expect(result).toEqual({
      ok: true,
      points: [
        { name: 'A', latitude: -23.5, longitude: -46.6, altitude: null },
        { name: 'B', latitude: 38.7, longitude: -9.3, altitude: 100 },
      ],
    });
  });

  it('item sem coordenadas válidas é saltado, não aborta a lista', () => {
    const result = parseWaypointImport(
      JSON.stringify([
        { name: 'Sem coord' },
        { lat: 'x', lon: 'y' },
        { name: 'C', lat: 1, lon: 2 },
      ]),
    );
    expect(result.ok && result.points).toHaveLength(1);
  });
});

describe('waypointImport — o que não é ponto', () => {
  it('campo vazio', () => {
    expect(parseWaypointImport('')).toEqual({ ok: false, error: 'empty' });
    expect(parseWaypointImport('   ')).toEqual({ ok: false, error: 'empty' });
  });

  it('o que não é JSON nem começa por { ou [', () => {
    expect(parseWaypointImport('ola')).toEqual({ ok: false, error: 'invalid' });
    expect(parseWaypointImport('<gpx>trk</gpx>')).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('JSON partido', () => {
    expect(parseWaypointImport('{ isto nao fecha }')).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('GeoJSON só de linhas: não há pontos', () => {
    const result = parseWaypointImport(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] },
          },
        ],
      }),
    );
    expect(result).toEqual({ ok: false, error: 'no_points' });
  });

  it('um backup colado não é importado como pontos', () => {
    // O backup traz `waypoints` como lista de objetos completos — o parser
    // de pontos só olha para coordenadas GeoJSON, por isso cai em no_points
    // e o importador das Definições segue para o backup.
    const backup = JSON.stringify({
      app: 'bussola',
      fileVersion: 2,
      data: { waypoints: [{ id: 'w1', name: 'Casa', lat: 1, lon: 2 }] },
    });
    expect(parseWaypointImport(backup)).toEqual({
      ok: false,
      error: 'no_points',
    });
  });
});

describe('waypointImport — a ligação partilhada', () => {
  it('lê lat, lon e nome', () => {
    const point = parseWaypointUrl(
      'bussola://wp?lat=-23.5&lon=-46.6&name=Casa',
    );
    expect(point).toEqual({
      name: 'Casa',
      latitude: -23.5,
      longitude: -46.6,
      altitude: null,
    });
  });

  it('aceita o nome escapado e o host com / depois', () => {
    const point = parseWaypointUrl(
      'bussola://wp/?lat=1&lon=2&name=Pra%C3%A7a%20Central',
    );
    expect(point?.name).toBe('Praça Central');
  });

  it('sem nome o ponto entra sem nome (o ecrã decide o rótulo)', () => {
    const point = parseWaypointUrl('bussola://wp?lat=1&lon=2');
    expect(point).toEqual({ name: null, latitude: 1, longitude: 2, altitude: null });
  });

  it('recusa o que não é a ligação de um ponto', () => {
    expect(parseWaypointUrl(null)).toBeNull();
    expect(parseWaypointUrl('bussola://sos')).toBeNull();
    expect(parseWaypointUrl('bussola://mode/compass')).toBeNull();
    expect(parseWaypointUrl('https://exemplo.com/wp?lat=1&lon=2')).toBeNull();
  });

  it('recusa coordenadas em falta, vazias, más ou fora do mundo', () => {
    expect(parseWaypointUrl('bussola://wp')).toBeNull();
    expect(parseWaypointUrl('bussola://wp?lat=&lon=')).toBeNull();
    expect(parseWaypointUrl('bussola://wp?lat=abc&lon=2')).toBeNull();
    expect(parseWaypointUrl('bussola://wp?lat=95&lon=2')).toBeNull();
    expect(parseWaypointUrl('bussola://wp?lat=1&lon=200')).toBeNull();
  });

  it('um nome com escape partido não invalidate o ponto', () => {
    const point = parseWaypointUrl('bussola://wp?lat=1&lon=2&name=%E0');
    expect(point?.latitude).toBe(1);
    expect(point?.name).toBeNull();
  });

  it('o nome é cortado ao teto', () => {
    const point = parseWaypointUrl(
      `bussola://wp?lat=1&lon=2&name=${'a'.repeat(200)}`,
    );
    expect(point?.name).toHaveLength(80);
  });

  it('escrever e ler devolvem o mesmo ponto', () => {
    const url = buildWaypointUrl({
      name: 'Casa da vó (perto do mercado)',
      latitude: -23.5,
      longitude: -46.6,
    });
    expect(url.startsWith(WAYPOINT_URL_PREFIX)).toBe(true);
    expect(parseWaypointUrl(url)).toEqual({
      name: 'Casa da vó (perto do mercado)',
      latitude: -23.5,
      longitude: -46.6,
      altitude: null,
    });
  });
});
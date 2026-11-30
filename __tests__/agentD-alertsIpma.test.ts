import {
  fetchCivilAlerts,
  fetchIpmaAlerts,
  parseIpmaAlerts,
} from '../src/services/alertsService';

const inAnHour = new Date(Date.now() + 3_600_000).toISOString();
const anHourAgo = new Date(Date.now() - 3_600_000).toISOString();

const fixture = [
  {
    text: 'Rajadas até 100 km/h',
    awarenessTypeName: 'Vento',
    awarenessLevelID: 'orange',
    idAreaAviso: 'LSB',
    startTime: anHourAgo,
    endTime: inAnHour,
  },
  {
    text: '',
    awarenessTypeName: 'Nevoeiro',
    awarenessLevelID: 'green',
    idAreaAviso: 'LSB',
    startTime: anHourAgo,
    endTime: inAnHour,
  },
  {
    text: 'Chuva intensa',
    awarenessTypeName: 'Precipitação',
    awarenessLevelID: 'red',
    idAreaAviso: 'PTO',
    startTime: anHourAgo,
    endTime: inAnHour,
  },
];

describe('parseIpmaAlerts', () => {
  it('filtra pela area do aviso e converte para WeatherAlert', () => {
    const alerts = parseIpmaAlerts(fixture, 38.72, -9.14);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      event: 'Vento',
      severity: 'orange',
      awareness_type: 'IPMA',
      headline: 'Rajadas até 100 km/h',
    });
    expect(alerts[0].effective).toBe(Date.parse(anHourAgo));
  });

  it('nao mostra avisos de Portugal a quem esta no Brasil', () => {
    expect(parseIpmaAlerts(fixture, -23.55, -46.63)).toEqual([]);
  });

  it('ignora feeds fora do formato esperado', () => {
    expect(parseIpmaAlerts({ data: fixture }, 38.72, -9.14)).toEqual([]);
  });
});

describe('fetchIpmaAlerts', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('le o feed publico do IPMA', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => fixture,
    }) as unknown as typeof fetch;
    const alerts = await fetchIpmaAlerts(38.72, -9.14);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].severity).toBe('orange');
  });

  it('devolve lista vazia quando a rede falha', async () => {
    globalThis.fetch = jest
      .fn()
      .mockRejectedValue(new Error('network_error')) as unknown as typeof fetch;
    expect(await fetchIpmaAlerts(38.72, -9.14)).toEqual([]);
  });
});

describe('fetchCivilAlerts', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('continua com as outras fontes quando o IPMA falha', async () => {
    globalThis.fetch = jest.fn((url: string) => {
      if (url.includes('api.ipma.pt')) {
        return Promise.reject(new Error('network_error'));
      }
      if (url.includes('open-meteo')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            alerts: [
              {
                event: 'Vento',
                severity: 'yellow',
                expires: inAnHour,
              },
            ],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ features: [], hoje: [], futuro: [] }),
      });
    }) as unknown as typeof fetch;

    const alerts = await fetchCivilAlerts(38.72, -9.14);
    expect(alerts.weather.some(alert => alert.event === 'Vento')).toBe(true);
    expect(alerts.quakes).toEqual([]);
  });
});

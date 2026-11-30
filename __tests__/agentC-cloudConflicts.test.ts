export {};

type Row = { user_id: string; id: string; data: unknown; updated_at: string };

const store: Record<string, Row[]> = {};

const makeClient = () => {
  const auth = {
    getSession: jest.fn().mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    }),
    signInAnonymously: jest.fn().mockResolvedValue({
      data: { user: { id: 'user-1' } },
      error: null,
    }),
  };

  const from = (table: string) => {
    const preds: { col: string; val: unknown }[] = [];
    const matches = (row: Row) =>
      preds.every(p => row[p.col as keyof Row] === p.val);

    const builder: Record<string, unknown> = {
      select: () => builder,
      order: () => builder,
      delete: () => builder,
      limit: () =>
        Promise.resolve({
          data: (store[table] ?? []).filter(matches).map(r => ({ ...r })),
          error: null,
        }),
      eq: (col: string, val: unknown) => {
        preds.push({ col, val });
        return builder;
      },
      in: (col: string, val: unknown) => {
        preds.push({ col, val });
        return Promise.resolve({
          data: (store[table] ?? []).filter(matches).map(r => ({ ...r })),
          error: null,
        });
      },
      upsert: (rows: Row[]) => {
        const map = new Map((store[table] ?? []).map(r => [r.id, r]));
        for (const row of rows) map.set(row.id, row);
        store[table] = [...map.values()];
        return Promise.resolve({ error: null });
      },
    };
    return builder;
  };

  return { auth, from };
};

type Modules = {
  cloudSync: typeof import('../src/services/cloudSync');
  waypointsService: typeof import('../src/services/waypointsService');
};

const loadModules = (rows: Row[]): Modules => {
  jest.resetModules();
  for (const key of Object.keys(store)) delete store[key];
  store.waypoints = rows.map(r => ({ ...r }));
  jest.doMock('@supabase/supabase-js', () => ({
    createClient: jest.fn(() => makeClient()),
  }));

  let modules!: Modules;
  jest.isolateModules(() => {
    modules = {
      cloudSync: jest.requireActual(
        '../src/services/cloudSync',
      ) as typeof import('../src/services/cloudSync'),
      waypointsService: jest.requireActual(
        '../src/services/waypointsService',
      ) as typeof import('../src/services/waypointsService'),
    };
  });
  return modules;
};

const wp = (name: string): import('../src/services/waypointsService').Waypoint => ({
  id: 'a',
  name,
  latitude: -15.8,
  longitude: -47.9,
  altitude: null,
  createdAt: 1,
});

const row = (name: string, updatedAt: string): Row => ({
  user_id: 'user-1',
  id: 'a',
  data: {
    name,
    latitude: -15.8,
    longitude: -47.9,
    altitude: null,
    createdAt: 1,
  },
  updated_at: updatedAt,
});

const t1 = '2026-01-01T00:00:00Z';
const t2 = '2026-01-02T00:00:00Z';

describe('agentC — conflitos no sync da nuvem', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reporta o conflito quando os dois lados mudaram e o timestamp mais recente vence', async () => {
    const { cloudSync, waypointsService } = loadModules([row('Casa', t1)]);
    await cloudSync.syncWaypoints();
    await waypointsService.replaceWaypoints([wp('Z local')]);
    store.waypoints[0] = row('A remoto', t2);

    const resultado = await cloudSync.syncWaypoints();

    expect(resultado.map(w => w.name)).toEqual(['A remoto']);
    expect(resultado).toHaveLength(1);
    expect(cloudSync.cloudSyncStatus()?.conflicts).toEqual([
      { collection: 'waypoints', id: 'a', updatedAt: t2, winner: 'remote' },
    ]);
    expect(console.warn).toHaveBeenCalledWith(
      '[cloudSync] conflito',
      expect.objectContaining({ winner: 'remote' }),
    );
  });

  it('usa uma regra determinística quando o updatedAt é o mesmo', async () => {
    const { cloudSync, waypointsService } = loadModules([row('Casa', t1)]);
    await cloudSync.syncWaypoints();
    store.waypoints[0] = row('A remoto', t2);
    await cloudSync.syncWaypoints();

    await waypointsService.replaceWaypoints([wp('Z local 2')]);
    store.waypoints[0] = row('A remoto 2', t2);

    const resultado = await cloudSync.syncWaypoints();

    expect(resultado.map(w => w.name)).toEqual(['Z local 2']);
    expect(cloudSync.cloudSyncStatus()?.conflicts).toEqual([
      { collection: 'waypoints', id: 'a', updatedAt: t2, winner: 'local' },
    ]);
  });

  it('não gera conflito quando só a nuvem mudou', async () => {
    const { cloudSync } = loadModules([row('Casa', t1)]);
    await cloudSync.syncWaypoints();
    store.waypoints[0] = row('Casa remota', t2);

    const resultado = await cloudSync.syncWaypoints();

    expect(resultado.map(w => w.name)).toEqual(['Casa remota']);
    expect(cloudSync.cloudSyncStatus()?.conflicts).toEqual([]);
  });

  it('não gera conflito e empurra quando só o aparelho mudou', async () => {
    const { cloudSync, waypointsService } = loadModules([row('Casa', t1)]);
    await cloudSync.syncWaypoints();
    await waypointsService.replaceWaypoints([wp('Casa local')]);

    const resultado = await cloudSync.syncWaypoints();

    expect(resultado.map(w => w.name)).toEqual(['Casa local']);
    expect(cloudSync.cloudSyncStatus()?.conflicts).toEqual([]);
    expect((store.waypoints[0].data as { name: string }).name).toBe('Casa local');
  });

  it('syncAllCollections devolve a lista de conflitos da última passagem', async () => {
    const { cloudSync, waypointsService } = loadModules([row('Casa', t1)]);
    await cloudSync.syncAllCollections();
    await waypointsService.replaceWaypoints([wp('Z local')]);
    store.waypoints[0] = row('A remoto', t2);

    const resultado = await cloudSync.syncAllCollections();

    expect(resultado.conflicts).toEqual([
      { collection: 'waypoints', id: 'a', updatedAt: t2, winner: 'remote' },
    ]);
    expect(resultado.state).toBe('ok');
  });
});

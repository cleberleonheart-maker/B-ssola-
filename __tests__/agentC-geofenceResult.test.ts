type Native = {
  addGeofence: jest.Mock;
  removeGeofence: jest.Mock;
  syncGeofences: jest.Mock;
  notificationChannelEnabled?: jest.Mock;
  getGeofenceHistory?: jest.Mock;
};

type Service = typeof import('../src/services/geofenceService');

const nativeMock = (): Native => ({
  addGeofence: jest.fn(async () => undefined),
  removeGeofence: jest.fn(async () => undefined),
  syncGeofences: jest.fn(async () => undefined),
  notificationChannelEnabled: jest.fn(async () => true),
});

type Permissoes = {
  check?: jest.Mock;
  request?: jest.Mock;
};

const load = (
  os: 'android' | 'ios',
  native?: Native,
  permissoes: Permissoes = {},
): Service => {
  jest.resetModules();
  jest.doMock('react-native', () => ({
    NativeModules: native ? { Geofence: native } : {},
    Platform: { OS: os, Version: 35 },
    PermissionsAndroid: {
      RESULTS: { GRANTED: 'granted', DENIED: 'denied' },
      PERMISSIONS: {
        ACCESS_FINE_LOCATION: 'android.permission.ACCESS_FINE_LOCATION',
        ACCESS_BACKGROUND_LOCATION: 'android.permission.ACCESS_BACKGROUND_LOCATION',
        POST_NOTIFICATIONS: 'android.permission.POST_NOTIFICATIONS',
      },
      check: permissoes.check ?? jest.fn(async () => true),
      request: permissoes.request ?? jest.fn(async () => 'granted'),
    },
  }));
  return require('../src/services/geofenceService') as Service;
};

const input = {
  id: 'g1',
  name: 'Casa',
  title: 'Chegou em Casa',
  latitude: -23.5,
  longitude: -46.6,
  radius: 100,
};

describe('agentC — resultado das geocercas', () => {
  afterEach(() => {
    jest.dontMock('react-native');
    jest.resetModules();
  });

  it('informa unsupported sem chamar o nativo fora do Android', async () => {
    const native = nativeMock();
    const service = load('ios', native);

    expect(service.geofenceSupported).toBe(false);
    await expect(service.addGeofence(input)).resolves.toEqual({
      ok: false,
      reason: 'unsupported',
    });
    await expect(service.removeGeofence('g1')).resolves.toBeUndefined();
    expect(native.addGeofence).not.toHaveBeenCalled();
    expect(native.removeGeofence).not.toHaveBeenCalled();
  });

  it('informa native_error com a mensagem quando o módulo rejeita', async () => {
    const native = nativeMock();
    native.addGeofence.mockRejectedValue(new Error('Geofence indisponível'));
    const service = load('android', native);

    await expect(service.addGeofence(input)).resolves.toEqual({
      ok: false,
      reason: 'native_error',
      detail: 'Geofence indisponível',
    });
    expect(native.addGeofence).toHaveBeenCalledWith(
      'g1',
      'Casa',
      'Chegou em Casa',
      -23.5,
      -46.6,
      100,
      false,
      '',
      -1,
      -1,
    );
  });

  it('informa native_error mesmo quando a rejeição não é um Error', async () => {
    const native = nativeMock();
    native.addGeofence.mockRejectedValue('sem permissão');
    const service = load('android', native);

    await expect(service.addGeofence(input)).resolves.toEqual({
      ok: false,
      reason: 'native_error',
      detail: 'sem permissão',
    });
  });

  it('devolve ok quando o nativo aceita a geocerca', async () => {
    const native = nativeMock();
    const service = load('android', native);

    await expect(service.addGeofence(input)).resolves.toEqual({ ok: true });
  });

  it('converte os códigos nativos em motivos compreensíveis', async () => {
    const native = nativeMock();
    const error = Object.assign(new Error('permissão ausente'), {
      code: 'no_permission',
    });
    native.addGeofence.mockRejectedValue(error);
    const service = load('android', native);

    await expect(service.addGeofence(input)).resolves.toEqual({
      ok: false,
      reason: 'no_permission',
      detail: 'permissão ausente',
    });
  });

  it('sincroniza o conjunto completo de cercas no nativo', async () => {
    const native = nativeMock();
    const service = load('android', native);

    await expect(service.syncGeofences([input])).resolves.toEqual({ ok: true });
    // Sem regras próprias, o payload leva os padrões: só entrada, sem texto,
    // janela 24 h (-1 é o "sempre" do nativo).
    expect(native.syncGeofences).toHaveBeenCalledWith([
      {
        id: 'g1',
        name: 'Casa',
        title: 'Chegou em Casa',
        latitude: -23.5,
        longitude: -46.6,
        radius: 100,
        notifyExit: false,
        text: '',
        windowStart: -1,
        windowEnd: -1,
      },
    ]);
  });

  it('passa as regras da cerca (saída, janela, texto próprio) para o nativo', async () => {
    const native = nativeMock();
    const service = load('android', native);

    await service.syncGeofences([
      {
        ...input,
        radius: 300,
        notifyExit: true,
        text: 'Parada da escola',
        windowStartMin: 1200,
        windowEndMin: 360,
      },
    ]);
    expect(native.syncGeofences).toHaveBeenCalledWith([
      {
        id: 'g1',
        name: 'Casa',
        title: 'Chegou em Casa',
        latitude: -23.5,
        longitude: -46.6,
        radius: 300,
        notifyExit: true,
        text: 'Parada da escola',
        windowStart: 1200,
        windowEnd: 360,
      },
    ]);
  });

  it('recusa mais de 100 cercas antes de chamar o nativo', async () => {
    const native = nativeMock();
    const service = load('android', native);
    const many = Array.from({ length: 101 }, (_, index) => ({
      ...input,
      id: `g${index}`,
    }));

    await expect(service.syncGeofences(many)).resolves.toEqual({
      ok: false,
      reason: 'too_many',
    });
    expect(native.syncGeofences).not.toHaveBeenCalled();
  });

  it('informa as permissões necessárias para o aviso de chegada', async () => {
    const native = nativeMock();
    const service = load('android', native);

    await expect(service.getGeofenceReadiness()).resolves.toEqual({
      fineLocation: true,
      backgroundLocation: true,
      notifications: true,
      channel: true,
    });
  });

  it('diz quando o canal de notificações do aviso está bloqueado', async () => {
    const native = nativeMock();
    native.notificationChannelEnabled = jest.fn(async () => false);
    const service = load('android', native);

    await expect(service.getGeofenceReadiness()).resolves.toEqual({
      fineLocation: true,
      backgroundLocation: true,
      notifications: true,
      channel: false,
    });
  });

  it('traduz os códigos novos do nativo em motivos compreensíveis', async () => {
    const native = nativeMock();
    const service = load('android', native);

    const casos: [string, string][] = [
      ['too_frequent', 'too_frequent'],
      ['geofence_not_available', 'geofence_not_available'],
      ['invalid_waypoint', 'invalid_waypoint'],
    ];
    for (const [codigo, razao] of casos) {
      native.syncGeofences.mockRejectedValueOnce(
        Object.assign(new Error(codigo), { code: codigo }),
      );
      await expect(service.syncGeofences([input])).resolves.toEqual({
        ok: false,
        reason: razao,
        detail: codigo,
      });
    }
  });

  it('não deixa a promessa nativa pendurada para sempre', async () => {
    jest.useFakeTimers();
    try {
      const native = nativeMock();
      native.syncGeofences.mockImplementation(() => new Promise(() => {}));
      const service = load('android', native);

      const promessa = service.syncGeofences([input]);
      await jest.advanceTimersByTimeAsync(120000);
      await expect(promessa).resolves.toEqual({
        ok: false,
        reason: 'timeout',
        detail: 'O pedido ao Android demorou demasiado tempo',
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('pede a localização em segundo plano e leva às definições quando o Android não pergunta', async () => {
    const native = nativeMock();
    const request = jest.fn(async () => 'denied');
    const check = jest.fn(async (permission: string) =>
      permission !== 'android.permission.ACCESS_BACKGROUND_LOCATION',
    );
    const service = load('android', native, { check, request });

    await expect(service.requestBackgroundLocation()).resolves.toBe('settings');
    expect(request).toHaveBeenCalledWith(
      'android.permission.ACCESS_BACKGROUND_LOCATION',
    );
  });

  it('aceita a localização em segundo plano quando o utilizador a concede', async () => {
    const native = nativeMock();
    const check = jest.fn(async (permission: string) =>
      permission !== 'android.permission.ACCESS_BACKGROUND_LOCATION',
    );
    const request = jest.fn(async () => 'granted');
    const service = load('android', native, { check, request });

    await expect(service.requestBackgroundLocation()).resolves.toBe('granted');
  });

  it('removeGeofence espera a promise nativa em vez de a deixar pendurada', async () => {
    const native = nativeMock();
    native.removeGeofence.mockRejectedValue(new Error('falha ao remover'));
    const service = load('android', native);

    await expect(service.removeGeofence('g1')).rejects.toThrow('falha ao remover');
    expect(native.removeGeofence).toHaveBeenCalledWith('g1');
  });

  it('lê o histórico de chegadas e descarta o que está partido', async () => {
    const native = nativeMock();
    native.getGeofenceHistory = jest.fn(async () => [
      { id: 'g1', name: 'Casa', type: 'enter', at: 1000, accuracy: 8.5, battery: 64 },
      { id: 'g2', name: 'Trabalho', type: 'exit', at: 2000 },
      { id: 'g3', name: 'Sem hora', type: 'enter', at: 0 },
      { id: 'g4', name: 'Hora ruim', type: 'enter', at: 'x' },
      { id: 'g5', name: 'Bateria ruim', type: 'enter', at: 3000, battery: 150 },
      'lixo',
    ]);
    const service = load('android', native);

    await expect(service.getGeofenceHistory()).resolves.toEqual([
      { id: 'g1', name: 'Casa', type: 'enter', at: 1000, accuracy: 8.5, battery: 64 },
      { id: 'g2', name: 'Trabalho', type: 'exit', at: 2000, accuracy: null, battery: null },
      { id: 'g5', name: 'Bateria ruim', type: 'enter', at: 3000, accuracy: null, battery: null },
    ]);
  });

  it('histórico vazio quando o nativo é antigo e não tem o método', async () => {
    const native = nativeMock();
    const service = load('android', native);

    await expect(service.getGeofenceHistory()).resolves.toEqual([]);
  });

  it('histórico vazio quando o nativo rebenta', async () => {
    const native = nativeMock();
    native.getGeofenceHistory = jest.fn(async () => {
      throw new Error('falha ao ler');
    });
    const service = load('android', native);

    await expect(service.getGeofenceHistory()).resolves.toEqual([]);
  });
});

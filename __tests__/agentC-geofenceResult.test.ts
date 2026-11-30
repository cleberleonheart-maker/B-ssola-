type Native = { addGeofence: jest.Mock; removeGeofence: jest.Mock };

type Service = typeof import('../src/services/geofenceService');

const nativeMock = (): Native => ({
  addGeofence: jest.fn(async () => undefined),
  removeGeofence: jest.fn(async () => undefined),
});

const load = (os: 'android' | 'ios', native?: Native): Service => {
  jest.resetModules();
  jest.doMock('react-native', () => ({
    NativeModules: native ? { Geofence: native } : {},
    Platform: { OS: os },
    PermissionsAndroid: {
      RESULTS: { GRANTED: 'granted', DENIED: 'denied' },
      check: jest.fn(async () => true),
      request: jest.fn(async () => true),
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

  it('removeGeofence espera a promise nativa em vez de a deixar pendurada', async () => {
    const native = nativeMock();
    native.removeGeofence.mockRejectedValue(new Error('falha ao remover'));
    const service = load('android', native);

    await expect(service.removeGeofence('g1')).rejects.toThrow('falha ao remover');
    expect(native.removeGeofence).toHaveBeenCalledWith('g1');
  });
});

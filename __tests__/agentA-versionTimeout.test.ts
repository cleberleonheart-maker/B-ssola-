import { APP_VERSION_CODE } from '../src/version.generated';

jest.doMock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));

const carregarServico = () => {
  jest.doMock('../src/services/cloud', () => ({
    fetchLatestAppVersion: jest.fn().mockResolvedValue(null),
  }));
  let mod!: typeof import('../src/services/versionService');
  jest.isolateModules(() => {
    mod = require('../src/services/versionService');
  });
  return mod;
};

const asset = {
  name: `bussola-v${APP_VERSION_CODE + 1}.apk`,
  browser_download_url: `https://exemplo.test/bussola-v${APP_VERSION_CODE + 1}.apk`,
  digest: null,
};

const resposta = {
  ok: true,
  json: async () => ({ assets: [asset] }),
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.resetModules();
  global.fetch = jest.fn().mockResolvedValue(resposta) as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
  jest.dontMock('../src/services/cloud');
});

describe('o fetch de releases do verificar atualização', () => {
  it('passa um signal abortável e limpa o timer quando a resposta chega', async () => {
    const svc = carregarServico();
    await svc.checkForUpdate({ ignoreOffered: true });

    const fetchMock = global.fetch as jest.Mock;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers).toEqual({
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Bussola-App',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal.aborted).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('devolve quando a rede não responde e aborta depois do timeout', async () => {
    const svc = carregarServico();
    let sinal!: AbortSignal;
    global.fetch = jest.fn().mockImplementation((_url: string, init: RequestInit) => {
      sinal = init.signal as AbortSignal;
      return new Promise((_resolve, reject) => {
        sinal.addEventListener('abort', () => reject(new Error('aborted')));
      });
    }) as unknown as typeof fetch;

    const resultado = svc.checkForUpdate({ ignoreOffered: true });
    await Promise.resolve();
    await Promise.resolve();
    expect(sinal.aborted).toBe(false);

    await jest.advanceTimersByTimeAsync(10000);

    expect(sinal.aborted).toBe(true);
    await expect(resultado).resolves.toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('limpa o timer quando o servidor responde com erro HTTP', async () => {
    const svc = carregarServico();
    global.fetch = jest.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;

    await expect(svc.checkForUpdate({ ignoreOffered: true })).resolves.toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('limpa o timer quando o corpo da resposta falha', async () => {
    const svc = carregarServico();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => {
        throw new Error('json inválido');
      },
    }) as unknown as typeof fetch;

    await expect(svc.checkForUpdate({ ignoreOffered: true })).resolves.toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });
});

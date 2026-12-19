import {
  DEFAULT_FENCE,
  FENCE_DEFAULT_RADIUS_M,
  FENCE_MAX_RADIUS_M,
  FENCE_MAX_TEXT_LEN,
  FENCE_MIN_RADIUS_M,
  clampFenceRadius,
  formatClockMinutes,
  inFenceWindow,
  minutesOfDay,
  normalizeFence,
  parseClockMinutes,
  resolveFenceRadius,
} from '../src/utils/geofence';

describe('geofence — o raio por ponto', () => {
  it('prende o raio entre 100 e 500 metros', () => {
    expect(clampFenceRadius(10)).toBe(FENCE_MIN_RADIUS_M);
    expect(clampFenceRadius(99)).toBe(FENCE_MIN_RADIUS_M);
    expect(clampFenceRadius(150)).toBe(150);
    expect(clampFenceRadius(501)).toBe(FENCE_MAX_RADIUS_M);
    expect(clampFenceRadius(5000)).toBe(FENCE_MAX_RADIUS_M);
  });

  it('arredonda para metros inteiros', () => {
    expect(clampFenceRadius(149.6)).toBe(150);
    expect(clampFenceRadius(150.4)).toBe(150);
  });

  it('sem fence o raio é o padrão de 150 m', () => {
    expect(resolveFenceRadius(null)).toBe(FENCE_DEFAULT_RADIUS_M);
    expect(resolveFenceRadius(undefined)).toBe(FENCE_DEFAULT_RADIUS_M);
    expect(resolveFenceRadius(DEFAULT_FENCE)).toBe(FENCE_DEFAULT_RADIUS_M);
  });

  it('com raio guardado, esse raio (mesmo fora dos limites)', () => {
    expect(resolveFenceRadius({ ...DEFAULT_FENCE, radius: 300 })).toBe(300);
    expect(resolveFenceRadius({ ...DEFAULT_FENCE, radius: 10 })).toBe(
      FENCE_MIN_RADIUS_M,
    );
  });
});

describe('geofence — a janela de horário', () => {
  it('sem janela é sempre', () => {
    expect(inFenceWindow(0, null, null)).toBe(true);
    expect(inFenceWindow(720, null, null)).toBe(true);
    expect(inFenceWindow(720, 1200, null)).toBe(true);
    expect(inFenceWindow(720, null, 360)).toBe(true);
  });

  it('janela degenerada (início = fim) é 24 horas', () => {
    expect(inFenceWindow(0, 300, 300)).toBe(true);
    expect(inFenceWindow(1439, 300, 300)).toBe(true);
  });

  it('janela do mesmo dia: dentro começa no início e acaba no fim', () => {
    // 08:00–18:00 = 480–1080 minutos
    expect(inFenceWindow(479, 480, 1080)).toBe(false);
    expect(inFenceWindow(480, 480, 1080)).toBe(true);
    expect(inFenceWindow(1079, 480, 1080)).toBe(true);
    expect(inFenceWindow(1080, 480, 1080)).toBe(false);
  });

  it('janela que atravessa a meia-noite é uma noite só', () => {
    // 20:00–06:00 = 1200–360
    expect(inFenceWindow(1200, 1200, 360)).toBe(true);
    expect(inFenceWindow(23 * 60 + 59, 1200, 360)).toBe(true);
    expect(inFenceWindow(0, 1200, 360)).toBe(true);
    expect(inFenceWindow(359, 1200, 360)).toBe(true);
    expect(inFenceWindow(360, 1200, 360)).toBe(false);
    expect(inFenceWindow(1199, 1200, 360)).toBe(false);
  });

  it('minutos do dia seguem o relógio local', () => {
    expect(minutesOfDay(new Date(2026, 11, 19, 0, 0))).toBe(0);
    expect(minutesOfDay(new Date(2026, 11, 19, 20, 30))).toBe(1230);
    expect(minutesOfDay(new Date(2026, 11, 19, 23, 59))).toBe(1439);
  });
});

describe('geofence — o relógio em texto', () => {
  it('lê "HH:MM" e devolve minutos', () => {
    expect(parseClockMinutes('00:00')).toBe(0);
    expect(parseClockMinutes('20:00')).toBe(1200);
    expect(parseClockMinutes('6:05')).toBe(365);
    expect(parseClockMinutes(' 09:30 ')).toBe(570);
  });

  it('recusa o que não é hora', () => {
    expect(parseClockMinutes('')).toBeNull();
    expect(parseClockMinutes('24:00')).toBeNull();
    expect(parseClockMinutes('12:60')).toBeNull();
    expect(parseClockMinutes('abc')).toBeNull();
    expect(parseClockMinutes('12')).toBeNull();
    expect(parseClockMinutes('12:3')).toBeNull();
  });

  it('escreve o que leu', () => {
    expect(formatClockMinutes(0)).toBe('00:00');
    expect(formatClockMinutes(1230)).toBe('20:30');
    expect(formatClockMinutes(1439)).toBe('23:59');
    expect(formatClockMinutes(1440)).toBe('00:00');
    expect(formatClockMinutes(-30)).toBe('23:30');
  });
});

describe('geofence — validar o que vem de fora', () => {
  it('nada guardado é null, não um objeto cheio de padrões', () => {
    expect(normalizeFence(null)).toBeNull();
    expect(normalizeFence(undefined)).toBeNull();
    expect(normalizeFence(DEFAULT_FENCE)).toBeNull();
    expect(normalizeFence({ radius: null, notifyExit: false })).toBeNull();
  });

  it('li o que é válido e descarta o resto', () => {
    const fence = normalizeFence({
      radius: 300,
      notifyExit: true,
      windowStartMin: 1200,
      windowEndMin: 360,
      text: 'Parada da escola',
    });
    expect(fence).toEqual({
      radius: 300,
      notifyExit: true,
      windowStartMin: 1200,
      windowEndMin: 360,
      text: 'Parada da escola',
    });
  });

  it('raio fora dos limites é prendido, não rejeitado', () => {
    const fence = normalizeFence({ radius: 9999 });
    expect(fence?.radius).toBe(FENCE_MAX_RADIUS_M);
  });

  it('minutos fora de 0–1439 ou texto vazio contam como ausentes', () => {
    expect(normalizeFence({ windowStartMin: 1440 })).toBeNull();
    expect(normalizeFence({ windowStartMin: -1 })).toBeNull();
    expect(normalizeFence({ windowStartMin: '20:00' })).toBeNull();
    expect(normalizeFence({ text: '   ' })).toBeNull();
    expect(normalizeFence({ notifyExit: 'sim' })).toBeNull();
  });

  it('corta o texto ao limite', () => {
    const fence = normalizeFence({ text: 'a'.repeat(FENCE_MAX_TEXT_LEN + 50) });
    expect(fence?.text).toHaveLength(FENCE_MAX_TEXT_LEN);
  });

  it('rejeita o que não é objeto', () => {
    expect(normalizeFence('casa')).toBeNull();
    expect(normalizeFence(150)).toBeNull();
    expect(normalizeFence([1, 2])).toBeNull();
  });
});
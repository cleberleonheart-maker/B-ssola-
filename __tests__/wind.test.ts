import {
  beepParams,
  isCalValid,
  pushHistory,
  shouldMarkStale,
  smooth,
  windIndex,
  windRatio,
  WIND_CAL_MIN_SPAN,
  NO_SIGNAL_SAMPLES,
} from '../src/utils/wind';

/**
 * O modo Vento mede uma coisa que ninguém pode verificar com relógio (vento
 * pelo microfone), mas a ESCALA é matemática pura: suavização, razão
 * calibrada, histórico e o bip proporcional. Era tudo código de componente
 * sem teste; aqui fica o que é determinístico.
 */

const CAL = { zero: 0.015, strong: 0.22 };

describe('smooth — média móvel exponencial', () => {
  it('a primeira leitura inicializa o filtro', () => {
    expect(smooth(0, false, 0.5, 0.72)).toBe(0.5);
  });

  it('depois suaviza entre o passado e a leitura nova', () => {
    expect(smooth(0.2, true, 0.4, 0.5)).toBeCloseTo(0.3, 10);
  });

  it('alpha=1 congela no passado; alpha=0 segue a leitura', () => {
    expect(smooth(0.2, true, 0.8, 1)).toBeCloseTo(0.2, 10);
    expect(smooth(0.2, true, 0.8, 0)).toBeCloseTo(0.8, 10);
  });
});

describe('isCalValid — a escala zero→forte', () => {
  it('faixa normal é válida', () => {
    expect(isCalValid(CAL)).toBe(true);
  });

  it('faixa invertida ou estreita demais não é', () => {
    expect(isCalValid({ zero: 0.3, strong: 0.1 })).toBe(false);
    expect(isCalValid({ zero: 0.1, strong: 0.1 + WIND_CAL_MIN_SPAN - 0.001 })).toBe(false);
    expect(isCalValid({ zero: 0.1, strong: 0.1 + WIND_CAL_MIN_SPAN })).toBe(true);
  });
});

describe('windRatio / windIndex — a escala calibrada', () => {
  it('sem valor ou sem escala válida não há índice', () => {
    expect(windIndex(null, CAL)).toBeNull();
    expect(windIndex(0.5, { zero: 0.3, strong: 0.1 })).toBeNull();
    expect(windRatio(null, CAL)).toBe(0);
    expect(windRatio(0.5, { zero: 0.3, strong: 0.1 })).toBe(0);
  });

  it('zero calibrado = 0%, forte calibrado = 100%', () => {
    expect(windIndex(CAL.zero, CAL)).toBe(0);
    expect(windIndex(CAL.strong, CAL)).toBe(100);
  });

  it('abaixo do zero e acima do forte são cortados (clamp)', () => {
    expect(windIndex(CAL.zero - 0.5, CAL)).toBe(0);
    expect(windIndex(CAL.strong + 0.5, CAL)).toBe(100);
  });

  it('no meio da escala, o índice é linear', () => {
    const mid = (CAL.zero + CAL.strong) / 2;
    expect(windIndex(mid, CAL)).toBe(50);
    expect(windRatio(mid, CAL)).toBeCloseTo(0.5, 10);
  });
});

describe('pushHistory — histórico de sessão', () => {
  it('acrescenta ao fim e mantém a ordem', () => {
    expect(pushHistory([1, 2], 3, 10)).toEqual([1, 2, 3]);
  });

  it('não passa do tamanho máximo: o mais antigo sai', () => {
    const full = [1, 2, 3, 4, 5];
    expect(pushHistory(full, 6, 5)).toEqual([2, 3, 4, 5, 6]);
  });

  it('tamanho 1 não acumula nada', () => {
    expect(pushHistory([9], 8, 1)).toEqual([8]);
  });
});

describe('beepParams — o bip proporcional', () => {
  it('ratio 0: o bip mais baixo e mais espaçado', () => {
    expect(beepParams(0)).toEqual({ frequency: 200, intervalMs: 760 });
  });

  it('ratio 1: o bip mais alto e mais rápido', () => {
    expect(beepParams(1)).toEqual({ frequency: 920, intervalMs: 100 });
  });

  it('monotónico: mais vento = tom mais alto e intervalos mais curtos', () => {
    let prevF = 0;
    let prevI = Infinity;
    for (let r = 0; r <= 1.0001; r += 0.1) {
      const { frequency, intervalMs } = beepParams(Math.min(1, r));
      expect(frequency).toBeGreaterThanOrEqual(prevF);
      expect(intervalMs).toBeLessThanOrEqual(prevI);
      prevF = frequency;
      prevI = intervalMs;
    }
  });
});

describe('shouldMarkStale — o microfone que morreu', () => {
  it('até ao limite ainda é "pode ser passageiro"', () => {
    expect(shouldMarkStale(NO_SIGNAL_SAMPLES)).toBe(false);
    expect(shouldMarkStale(0)).toBe(false);
  });

  it('a seguir ao limite é sem sinal', () => {
    expect(shouldMarkStale(NO_SIGNAL_SAMPLES + 1)).toBe(true);
  });
});
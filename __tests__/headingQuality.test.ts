import {
  HEADING_MIN_SAMPLES,
  HEADING_WINDOW,
  NOISE_MAX_NET_DEG,
  circularSpreadDeg,
  isNoisyHeading,
  netRotationDeg,
  pushHeadingSample,
} from '../src/utils/headingQuality';

/** Amostragem determinística: ruído em volta de um valor fixo. */
const ruídoEmTorno = (centro: number, amplitude: number, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const valor = centro + (i % 2 === 0 ? amplitude : -amplitude);
    return ((valor % 360) + 360) % 360;
  });

describe('headingQuality — a dispersão circular', () => {
  it('menos de duas amostras é "não se sabe", não "zero"', () => {
    expect(circularSpreadDeg([])).toBeNull();
    expect(circularSpreadDeg([90])).toBeNull();
  });

  it('amostras iguais dão dispersão zero', () => {
    expect(circularSpreadDeg(Array(10).fill(45))).toBeCloseTo(0, 6);
  });

  it('grupos apertados em volta do mesmo rumo dão pouco', () => {
    const spread = circularSpreadDeg(ruídoEmTorno(120, 2, 20));
    expect(spread).not.toBeNull();
    expect(spread!).toBeLessThan(5);
  });

  it('a dispersão atravessa o 0°/360° sem sustos', () => {
    // 358°, 0°, 2°… é um grupo apertado à volta do norte, não uma volta toda.
    const spread = circularSpreadDeg([358, 0, 2, 359, 1, 0, 359, 2]);
    expect(spread!).toBeLessThan(6);
  });

  it('amostras às quatro bandas dão dispersão grande', () => {
    const spread = circularSpreadDeg([0, 90, 180, 270, 0, 90, 180, 270]);
    expect(spread!).toBeGreaterThan(60);
  });

  it('o grupo exatamente antipodal tem teto em 180°', () => {
    expect(circularSpreadDeg([0, 180, 0, 180])).toBe(180);
  });
});

describe('headingQuality — a rotação líquida', () => {
  it('sem amostras não há varrimento', () => {
    expect(netRotationDeg([])).toBe(0);
    expect(netRotationDeg([45])).toBe(0);
  });

  it('uma viragem soma os saltos', () => {
    expect(netRotationDeg([0, 30, 60, 90])).toBe(90);
    expect(netRotationDeg([90, 60, 30, 0])).toBe(90);
  });

  it('o salto de 350° para 10° é de 20°, não de 340°', () => {
    expect(netRotationDeg([350, 10])).toBe(20);
  });

  it('um ruído à volta de um valor fixo varre pouco', () => {
    expect(netRotationDeg(ruídoEmTorno(120, 15, 15))).toBeLessThan(
      NOISE_MAX_NET_DEG,
    );
  });

  it('uma volta ao mundo conta 360°, não 0', () => {
    // Os saltos enrolam um a um (+10° cada): a volta toda é líquida — e é
    // por isso que o portão de rotação apanha quem roda o telemóvel depressa.
    const volta = Array.from({ length: 37 }, (_, i) => (i * 10) % 360);
    expect(netRotationDeg(volta)).toBe(360);
  });
});

describe('headingQuality — a janela', () => {
  it('corta as amostras mais velhas ao tamanho máximo', () => {
    let janela: number[] = [];
    for (let i = 0; i < HEADING_WINDOW + 5; i += 1) {
      janela = pushHeadingSample(janela, i);
    }
    expect(janela).toHaveLength(HEADING_WINDOW);
    expect(janela[janela.length - 1]).toBe(HEADING_WINDOW + 4);
    expect(janela[0]).toBe(5);
  });
});

describe('headingQuality — o aviso de ruído', () => {
  it('janela curta mantém o que já se sabia', () => {
    const curta = ruídoEmTorno(0, 20, HEADING_MIN_SAMPLES - 1);
    expect(isNoisyHeading(curta, false)).toBe(false);
    expect(isNoisyHeading(curta, true)).toBe(true);
  });

  it('rumo estável não é ruído', () => {
    expect(isNoisyHeading(ruídoEmTorno(45, 1.5, 15), false)).toBe(false);
  });

  it('rumo a tremer à volta do mesmo valor é ruído', () => {
    expect(isNoisyHeading(ruídoEmTorno(45, 20, 15), false)).toBe(true);
  });

  it('virar de propósito dispersa mas não é ruído', () => {
    // Uma varredura de 120° em 15 amostras: dispersão grande, líquida também.
    const viragem = Array.from(
      { length: 15 },
      (_, i) => (30 + i * 8) % 360,
    );
    expect(circularSpreadDeg(viragem)!).toBeGreaterThan(12);
    expect(isNoisyHeading(viragem, false)).toBe(false);
  });

  it('a histerese: entrar exige 12°, sair só baixa de 8°', () => {
    // Dispersão entre os dois limites (~10°): entra nada, continua a avisar.
    const entre = Array.from({ length: 15 }, (_, i) =>
      i % 2 === 0 ? 100 : 120,
    );
    const spread = circularSpreadDeg(entre)!;
    expect(spread).toBeGreaterThan(8);
    expect(spread).toBeLessThan(12);
    expect(isNoisyHeading(entre, false)).toBe(false);
    expect(isNoisyHeading(entre, true)).toBe(true);
  });

  it('uma volta ao mundo no aviso aceso não é ruído (a rotação explica-a)', () => {
    const volta = Array.from({ length: 16 }, (_, i) => (i * 24) % 360);
    expect(isNoisyHeading(volta, true)).toBe(false);
  });

  it('virar com o aviso aceso apaga-o (a dispersão é a viragem)', () => {
    const viragem = Array.from(
      { length: 15 },
      (_, i) => (300 + i * 8) % 360,
    );
    expect(isNoisyHeading(viragem, true)).toBe(false);
  });
});
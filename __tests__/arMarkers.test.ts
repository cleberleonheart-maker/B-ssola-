import {
  angularDiff,
  elevationText,
  formatZoomLabel,
  markerLeftPct,
} from '../src/utils/arMarkers';

/**
 * A Visão AR é a parte do app que ninguém consegue verificar a olho no
 * telemóvel a andar: um marcador deslocado dois graus passa despercebido até
 * ao alvo estar a metros de distância. A matemática que o posiciona é pura —
 * e agora é testada sem câmara nem aparelho.
 */
describe('angularDiff — o desvio assinado entre dois rumos', () => {
  it('positivo no sentido horário, negativo no contrário', () => {
    expect(angularDiff(0, 90)).toBe(90);
    expect(angularDiff(90, 0)).toBe(-90);
  });

  it('cruza o norte pelo curto: 350↔10 dá 20 e 10↔350 dá −20', () => {
    expect(angularDiff(350, 10)).toBe(20);
    expect(angularDiff(10, 350)).toBe(-20);
  });

  it('rumos iguais dão zero, incluindo 360≡0', () => {
    expect(angularDiff(120, 120)).toBe(0);
    expect(angularDiff(0, 360)).toBe(0);
  });

  it('o antípoda cai em −180 (borda histórica, fixada)', () => {
    expect(angularDiff(0, 180)).toBe(-180);
    expect(angularDiff(0, 179)).toBe(179);
    expect(angularDiff(0, 181)).toBe(-179);
  });
});

describe('markerLeftPct — a posição horizontal no FOV', () => {
  it('no centro fica a 50%', () => {
    expect(markerLeftPct(0, 110)).toBe(50);
  });

  it('metade do FOV à direita fica a 75%', () => {
    expect(markerLeftPct(55, 110)).toBe(75);
    expect(markerLeftPct(-55, 110)).toBe(25);
  });

  it('fora do FOV satura nas bordas, sem sair do ecrã', () => {
    expect(markerLeftPct(200, 110)).toBe(100);
    expect(markerLeftPct(-200, 110)).toBe(0);
  });
});

describe('elevationText — a elevação com seta', () => {
  it('perto do zero não tem seta (nem a negativa esquisita)', () => {
    expect(elevationText(0.2)).toBe('0°');
    expect(elevationText(-0.2)).toBe('0°');
    expect(elevationText(-0.5)).toBe('0°');
  });

  it('acima é ▲ e abaixo é ▼, com a magnitude sempre positiva', () => {
    expect(elevationText(12.4)).toBe('▲12°');
    expect(elevationText(-12.6)).toBe('▼13°');
    expect(elevationText(0.6)).toBe('▲1°');
  });
});

describe('formatZoomLabel — o rótulo do zoom', () => {
  it('inteiro sem casa decimal', () => {
    expect(formatZoomLabel(1)).toBe('×1');
    expect(formatZoomLabel(2)).toBe('×2');
    expect(formatZoomLabel(2.04)).toBe('×2');
  });

  it('meio com uma casa decimal', () => {
    expect(formatZoomLabel(1.5)).toBe('×1.5');
  });
});
import {
  suggestDeclination,
  applyDeclination,
  toHeadingFrame,
} from '../src/utils/declination';

describe('suggestDeclination', () => {
  it('mantem a sugestao das cidades brasileiras', () => {
    const suggestion = suggestDeclination(-23.55, -46.63);
    expect(suggestion?.city).toBe('São Paulo');
    expect(suggestion?.uf).toBe('SP');
    expect(suggestion?.decl).toBe(-21);
  });

  it('sugere declinacao em Lisboa', () => {
    const suggestion = suggestDeclination(38.72, -9.14);
    expect(suggestion?.city).toBe('Lisboa');
    expect(suggestion?.uf).toBe('PT');
    expect(suggestion?.decl).toBeGreaterThan(-8);
    expect(suggestion?.decl).toBeLessThan(0);
  });

  it('sugere declinacao no Porto', () => {
    const suggestion = suggestDeclination(41.15, -8.61);
    expect(suggestion?.city).toBe('Porto');
    expect(suggestion?.decl).toBeGreaterThan(-8);
    expect(suggestion?.decl).toBeLessThan(0);
  });

  it('usa o ponto mais proximo fora das tabelas sem devolver null', () => {
    const suggestion = suggestDeclination(48.86, 2.35);
    expect(suggestion?.city).toBe('Paris');
    expect(suggestion?.dist).toBeLessThan(1_000_000);
  });

  it('continua sem sugestao quando nao ha fix', () => {
    expect(suggestDeclination(0, 0)).toBeNull();
  });
});

describe('applyDeclination — magnético → verdadeiro', () => {
  it('desligado devolve o rumo como está', () => {
    expect(applyDeclination(120, { enabled: false, degrees: -21 })).toBe(120);
  });

  it('ligado soma a declinação e normaliza para 0–360', () => {
    expect(applyDeclination(350, { enabled: true, degrees: 20 })).toBe(10);
  });
});

describe('toHeadingFrame — o azimute verdadeiro no referencial do rumo', () => {
  it('com a correção ligada o rumo já é geográfico: o azimute passa', () => {
    expect(toHeadingFrame(120, { enabled: true, degrees: -21 })).toBe(120);
  });

  it('com a correção desligada o rumo é magnético: perde a declinação', () => {
    expect(toHeadingFrame(120, { enabled: false, degrees: -21 })).toBe(141);
  });

  it('normaliza para 0–360', () => {
    expect(toHeadingFrame(10, { enabled: false, degrees: 20 })).toBe(350);
    expect(toHeadingFrame(370, { enabled: true, degrees: 5 })).toBe(10);
  });

  it('é a inversa de applyDeclination: ligado devolve o verdadeiro, desligado o magnético', () => {
    const magnetic = 100;
    const decl = { enabled: true, degrees: -21 };
    const trueAz = applyDeclination(magnetic, decl);
    expect(toHeadingFrame(trueAz, decl)).toBe(trueAz);
    expect(toHeadingFrame(trueAz, { ...decl, enabled: false })).toBe(magnetic);
  });
});

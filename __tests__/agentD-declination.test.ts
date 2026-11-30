import { suggestDeclination } from '../src/utils/declination';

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

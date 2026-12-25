import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  METAL_SENS_DEFAULT,
  METAL_SENS_MAX,
  METAL_SENS_MIN,
  metalSensitivity,
} from '../src/utils/metalDetector';
import {
  loadMetalSensitivity,
  saveMetalSensitivity,
} from '../src/services/metalCalibrationService';

/**
 * Sensibilidade do detector de metais: a escala e a persistência do nível.
 * A lógica é pura (tabela nível → limiar/ganho) para poder ser conferida sem
 * aparelho; a persistência usa o AsyncStorage mockado pelo setup do Jest.
 */
describe('metalSensitivity — a escala de níveis', () => {
  it('nível maior = limiar maior e ganho menor (menos sensível)', () => {
    for (let level = METAL_SENS_MIN; level < METAL_SENS_MAX; level++) {
      const cur = metalSensitivity(level);
      const next = metalSensitivity(level + 1);
      expect(next.threshold).toBeGreaterThan(cur.threshold);
      expect(next.gain).toBeLessThan(cur.gain);
    }
  });

  it('o nível padrão é o histórico: limiar 50 com ganho 300', () => {
    expect(METAL_SENS_DEFAULT).toBe(3);
    expect(metalSensitivity(METAL_SENS_DEFAULT)).toEqual({
      threshold: 50,
      gain: 300,
    });
  });

  it('fora da escala cai no padrão', () => {
    const def = metalSensitivity(METAL_SENS_DEFAULT);
    for (const bad of [0, 6, -1, 2.5, NaN, Infinity]) {
      expect(metalSensitivity(bad)).toEqual(def);
    }
  });

  it('cada nível devolve um par válido', () => {
    for (let level = METAL_SENS_MIN; level <= METAL_SENS_MAX; level++) {
      const { threshold, gain } = metalSensitivity(level);
      expect(threshold).toBeGreaterThan(0);
      expect(threshold).toBeLessThanOrEqual(100);
      expect(gain).toBeGreaterThan(0);
    }
  });
});

describe('sensibilidade persistida', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('sem nada guardado devolve o padrão', async () => {
    expect(await loadMetalSensitivity()).toBe(METAL_SENS_DEFAULT);
  });

  it('guarda e lê o nível', async () => {
    await saveMetalSensitivity(5);
    expect(await loadMetalSensitivity()).toBe(5);
    await saveMetalSensitivity(1);
    expect(await loadMetalSensitivity()).toBe(1);
  });

  it('valor corrompido vira o padrão', async () => {
    await AsyncStorage.setItem('@bussola/metal_sens', 'molhado');
    expect(await loadMetalSensitivity()).toBe(METAL_SENS_DEFAULT);
  });

  it('nível fora da escala vira o padrão', async () => {
    await AsyncStorage.setItem('@bussola/metal_sens', '9');
    expect(await loadMetalSensitivity()).toBe(METAL_SENS_DEFAULT);
    await AsyncStorage.setItem('@bussola/metal_sens', '2.5');
    expect(await loadMetalSensitivity()).toBe(METAL_SENS_DEFAULT);
  });
});
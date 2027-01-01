import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  loadLowPowerEnabled,
  saveLowPowerEnabled,
} from '../src/services/preferencesService';

/**
 * Modo bateria fraca (ideia #132).
 *
 * Testa a persistência da preferência de baixo consumo: desligado por default,
 * grava e lê corretamente, ignora valores inválidos.
 */

const LOW_POWER_KEY = '@bussola/lowPower';

beforeEach(async () => {
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('modo bateria fraca', () => {
  it('está desligado por default', async () => {
    expect(await loadLowPowerEnabled()).toBe(false);
  });

  it('grava e lê estado ligado', async () => {
    await saveLowPowerEnabled(true);
    expect(await loadLowPowerEnabled()).toBe(true);
  });

  it('desliga e volta a ler desligado', async () => {
    await saveLowPowerEnabled(true);
    await saveLowPowerEnabled(false);
    expect(await loadLowPowerEnabled()).toBe(false);
  });

  it('ignora valores corrompidos no armazenamento', async () => {
    await AsyncStorage.setItem(LOW_POWER_KEY, 'não é um booleano');
    expect(await loadLowPowerEnabled()).toBe(false);
  });
});

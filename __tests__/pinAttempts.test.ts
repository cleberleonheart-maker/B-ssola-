import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  EMPTY_PIN_ATTEMPTS,
  PIN_FAILURES_BEFORE_LOCK,
  PIN_LOCK_STEPS_MS,
  attemptsLeft,
  clearPinAttempts,
  formatLockWait,
  isPinLocked,
  registerFailedAttempt,
  remainingLockMs,
  type PinAttemptState,
} from '../src/utils/pinAttempts';
import {
  PIN_ATTEMPTS_KEY,
  getPinAttempts,
  loadPinAttempts,
  resetPinAttempts,
  savePinAttempts,
  subscribePinAttempts,
} from '../src/services/pinAttemptsService';

const errar = (state: PinAttemptState, now: number): PinAttemptState =>
  registerFailedAttempt(state, now);

describe('tentativas de PIN — a regra', () => {
  it('sem erros não há bloqueio nem tentativas gastas', () => {
    expect(isPinLocked(EMPTY_PIN_ATTEMPTS, 1_000)).toBe(false);
    expect(attemptsLeft(EMPTY_PIN_ATTEMPTS)).toBe(PIN_FAILURES_BEFORE_LOCK);
  });

  it('até 4 erros só conta e ainda deixa passar o PIN', () => {
    let state = EMPTY_PIN_ATTEMPTS;
    for (let i = 0; i < PIN_FAILURES_BEFORE_LOCK - 1; i++) {
      state = errar(state, 1_000 + i);
      expect(isPinLocked(state, 1_000 + i)).toBe(false);
    }
    expect(state.failures).toBe(4);
    expect(attemptsLeft(state)).toBe(1);
  });

  it('o 5º erro bloqueia o ecrã por 30 s', () => {
    let state = EMPTY_PIN_ATTEMPTS;
    for (let i = 0; i < PIN_FAILURES_BEFORE_LOCK; i++) {
      state = errar(state, 1_000);
    }
    expect(isPinLocked(state, 1_000)).toBe(true);
    expect(remainingLockMs(state, 1_000)).toBe(PIN_LOCK_STEPS_MS[0]);
    expect(remainingLockMs(state, 1_000 + PIN_LOCK_STEPS_MS[0] - 1)).toBe(1);
    expect(isPinLocked(state, 1_000 + PIN_LOCK_STEPS_MS[0])).toBe(false);
  });

  it('durante o bloqueio as tentativas não são contadas', () => {
    let state = EMPTY_PIN_ATTEMPTS;
    for (let i = 0; i < PIN_FAILURES_BEFORE_LOCK; i++) {
      state = errar(state, 1_000);
    }
    const same = errar(state, 1_500);
    expect(same).toBe(state);
    expect(same.failures).toBe(PIN_FAILURES_BEFORE_LOCK);
  });

  it('a espera cresce a cada rodada: 30 s, 1 min, 5 min e 15 min', () => {
    let state = EMPTY_PIN_ATTEMPTS;
    let now = 1_000;
    const esperas: number[] = [];
    for (let i = 0; i < PIN_FAILURES_BEFORE_LOCK + PIN_LOCK_STEPS_MS.length + 1; i++) {
      state = errar(state, now);
      if (isPinLocked(state, now)) {
        esperas.push(remainingLockMs(state, now));
        now += remainingLockMs(state, now) + 1_000;
      } else {
        now += 1_000;
      }
    }
    expect(esperas.slice(0, PIN_LOCK_STEPS_MS.length)).toEqual(PIN_LOCK_STEPS_MS);
  });

  it('15 min é o teto: passar dele a espera não cresce mais', () => {
    let state = EMPTY_PIN_ATTEMPTS;
    let now = 1_000;
    const esperas: number[] = [];
    for (let i = 0; i < PIN_FAILURES_BEFORE_LOCK + PIN_LOCK_STEPS_MS.length + 4; i++) {
      state = errar(state, now);
      if (isPinLocked(state, now)) {
        esperas.push(remainingLockMs(state, now));
        now += remainingLockMs(state, now) + 1_000;
      } else {
        now += 1_000;
      }
    }
    const teto = PIN_LOCK_STEPS_MS[PIN_LOCK_STEPS_MS.length - 1];
    expect(esperas.every(espera => espera <= teto)).toBe(true);
    expect(esperas[esperas.length - 1]).toBe(teto);
  });

  it('relógio para trás é tentativa de burlar o bloqueio: entra a espera maior', () => {
    const state = { failures: 1, lockedUntil: null, lastAttemptAt: 10_000 };
    const nova = errar(state, 5_000);
    expect(nova.lockedUntil).toBe(5_000 + PIN_LOCK_STEPS_MS[PIN_LOCK_STEPS_MS.length - 1]);
  });

  it('o PIN certo zera a contagem', () => {
    let state = EMPTY_PIN_ATTEMPTS;
    for (let i = 0; i < 3; i++) {
      state = errar(state, 1_000);
    }
    expect(clearPinAttempts().failures).toBe(0);
    expect(clearPinAttempts().lockedUntil).toBeNull();
  });

  it('a espera é escrita para quem lê', () => {
    expect(formatLockWait(0)).toBe('0 s');
    expect(formatLockWait(30_000)).toBe('30 s');
    expect(formatLockWait(59_999)).toBe('60 s');
    expect(formatLockWait(60_000)).toBe('1 min');
    expect(formatLockWait(15 * 60_000)).toBe('15 min');
  });
});

describe('tentativas de PIN — a persistência', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    resetPinAttempts();
  });

  it('guarda e volta a ler as tentativas', async () => {
    savePinAttempts({ failures: 3, lockedUntil: 12_345, lastAttemptAt: 1_000 });
    await new Promise(resolve => setTimeout(resolve, 0));
    const raw = await AsyncStorage.getItem(PIN_ATTEMPTS_KEY);
    expect(raw).not.toBeNull();
    const loaded = await loadPinAttempts();
    expect(loaded.failures).toBe(3);
    expect(loaded.lockedUntil).toBe(12_345);
    expect(getPinAttempts().failures).toBe(3);
  });

  it('o bloqueio sobrevive ao reinício do app', async () => {
    let state = EMPTY_PIN_ATTEMPTS;
    for (let i = 0; i < PIN_FAILURES_BEFORE_LOCK; i++) {
      state = errar(state, 1_000);
    }
    await AsyncStorage.setItem(PIN_ATTEMPTS_KEY, JSON.stringify(state));
    const loaded = await loadPinAttempts();
    expect(isPinLocked(loaded, 1_000)).toBe(true);
    expect(loaded.failures).toBe(PIN_FAILURES_BEFORE_LOCK);
  });

  it('dado corrompido não impede o arranque', async () => {
    await AsyncStorage.setItem(PIN_ATTEMPTS_KEY, '{isto não é json');
    const loaded = await loadPinAttempts();
    expect(loaded.failures).toBe(0);
    expect(loaded.lockedUntil).toBeNull();
  });

  it('storage quebrado não deixa o app sem ecrã', async () => {
    const spy = jest
      .spyOn(AsyncStorage, 'getItem')
      .mockRejectedValue(new Error('disco cheio'));
    const loaded = await loadPinAttempts();
    expect(loaded.failures).toBe(0);
    spy.mockRestore();
  });

  it('quem assina é avisado quando o estado muda', () => {
    const received: PinAttemptState[] = [];
    const unsubscribe = subscribePinAttempts(state => received.push(state));
    savePinAttempts({ failures: 1, lockedUntil: null, lastAttemptAt: 1_000 });
    resetPinAttempts();
    unsubscribe();
    savePinAttempts({ failures: 9, lockedUntil: null, lastAttemptAt: 2_000 });
    expect(received.map(s => s.failures)).toEqual([0, 1, 0]);
  });
});

import AsyncStorage from '@react-native-async-storage/async-storage';

import { createTranslator, STRINGS } from '../src/i18n/strings';
import {
  CHECK_IN_STORAGE_KEY,
  clearCheckInState,
  confirmCheckIn,
  loadCheckInState,
  resetCheckIn,
  saveCheckInState,
  startCheckInLoop,
} from '../src/services/checkInService';
import {
  loadCheckInEnabled,
  loadCheckInInterval,
  saveCheckInEnabled,
  saveCheckInInterval,
} from '../src/services/preferencesService';
import {
  CHECK_IN_CONFIRM_WINDOW_MS,
  CHECK_IN_INTERVAL_OPTIONS,
  checkInDueAt,
  checkInPhase,
  clampCheckInInterval,
  formatCheckInClock,
  formatCheckInRemaining,
  newCheckInState,
} from '../src/utils/checkIn';

/**
 * Check-in de segurança (ideia #130).
 *
 * O contrato que estes testes fixam é o do consentimento: o ciclo passa por
 * `waiting` → `confirm` → `alarm`, o alarme dispara uma única vez até a
 * confirmação, e a decisão de enviar SMS fica sempre fora do serviço — quem a
 * toma é a pessoa no diálogo, nunca um temporizador.
 */

const T0 = Date.UTC(2026, 11, 23, 12, 0, 0);

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(T0);
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('regras puras do check-in', () => {
  it('aceita só os intervalos da lista, arredondando para o mais próximo', () => {
    expect(CHECK_IN_INTERVAL_OPTIONS).toEqual([15, 30, 60, 120]);
    expect(clampCheckInInterval(30)).toBe(30);
    expect(clampCheckInInterval(29)).toBe(30);
    expect(clampCheckInInterval(50)).toBe(60);
    expect(clampCheckInInterval(-5)).toBe(15);
    expect(clampCheckInInterval(9999)).toBe(120);
    expect(clampCheckInInterval(NaN)).toBe(30);
  });

  it('o prazo é o intervalo a contar da confirmação', () => {
    expect(checkInDueAt(T0, 30)).toBe(T0 + 30 * 60_000);
    const state = newCheckInState(15, T0);
    expect(state).toEqual({
      lastConfirmedAt: T0,
      dueAt: T0 + 15 * 60_000,
      alarmedAt: null,
    });
  });

  it('espera, lembra e só depois alarma, e o alarme é absorvido por uma confirmação', () => {
    const state = newCheckInState(15, T0);
    expect(checkInPhase(state, T0)).toBe('waiting');
    expect(checkInPhase(state, state.dueAt - 1)).toBe('waiting');
    expect(checkInPhase(state, state.dueAt)).toBe('confirm');
    expect(
      checkInPhase(state, state.dueAt + CHECK_IN_CONFIRM_WINDOW_MS - 1),
    ).toBe('confirm');
    expect(
      checkInPhase(state, state.dueAt + CHECK_IN_CONFIRM_WINDOW_MS),
    ).toBe('alarm');
    expect(checkInPhase({ ...state, alarmedAt: T0 }, state.dueAt)).toBe('alarm');

    const confirmed = newCheckInState(15, state.dueAt + CHECK_IN_CONFIRM_WINDOW_MS);
    expect(checkInPhase(confirmed, confirmed.dueAt - 1)).toBe('waiting');
  });

  it('mostra o próximo prazo em minutos, segundos e "agora" nos três idiomas', () => {
    const t = createTranslator('pt');
    expect(formatCheckInRemaining(T0 + 30 * 60_000, T0, t)).toBe('em 30 min');
    expect(formatCheckInRemaining(T0 + 60_000, T0, t)).toBe('em 1 min');
    expect(formatCheckInRemaining(T0 + 5_000, T0, t)).toBe('em 5 s');
    expect(formatCheckInRemaining(T0, T0, t)).toBe('agora');
    expect(formatCheckInRemaining(T0 - 1000, T0, t)).toBe('agora');
    // fuso explícito: sem ele o formato sai no fuso de quem corre e T0 é
    // UTC — a asserção só passava em runner UTC
    expect(formatCheckInClock(T0 + 30 * 60_000, 'pt-BR', 'UTC')).toBe('12:30');
  });
});

describe('estado persistido do check-in', () => {
  it('começa sem estado e ignora registos corrompidos', async () => {
    expect(await loadCheckInState()).toBeNull();
    await AsyncStorage.setItem(CHECK_IN_STORAGE_KEY, '{ nao e json');
    expect(await loadCheckInState()).toBeNull();
    await AsyncStorage.setItem(CHECK_IN_STORAGE_KEY, '{"dueAt": 123}');
    expect(await loadCheckInState()).toBeNull();
  });

  it('confirma, guarda e limpa o prazo', async () => {
    const first = await confirmCheckIn(30);
    expect(first.dueAt).toBe(T0 + 30 * 60_000);
    expect(await loadCheckInState()).toEqual(first);

    jest.setSystemTime(T0 + 20 * 60_000);
    const second = await resetCheckIn(60);
    expect(second.dueAt).toBe(T0 + 80 * 60_000);
    expect(await loadCheckInState()).toEqual(second);

    await clearCheckInState();
    expect(await loadCheckInState()).toBeNull();
  });

  it('o opt-in está desligado por default e o intervalo é validado ao ler', async () => {
    expect(await loadCheckInEnabled()).toBe(false);
    expect(await loadCheckInInterval()).toBe(30);
    await saveCheckInEnabled(true);
    expect(await loadCheckInEnabled()).toBe(true);
    await saveCheckInInterval(999);
    expect(await loadCheckInInterval()).toBe(120);
  });
});

describe('o ciclo do check-in', () => {
  it('cria o prazo no arranque sem disparar nenhum aviso', async () => {
    const onReminder = jest.fn();
    const onAlarm = jest.fn();
    const stop = startCheckInLoop({
      intervalMinutes: 30,
      onReminder,
      onAlarm,
      tickMs: 60_000,
    });

    await jest.advanceTimersByTimeAsync(0);
    expect(await loadCheckInState()).toEqual(newCheckInState(30, T0));
    expect(onReminder).not.toHaveBeenCalled();
    expect(onAlarm).not.toHaveBeenCalled();
    stop();
  });

  it('lembra uma vez no prazo e alarma uma vez depois da janela, sem enviar SMS', async () => {
    const onReminder = jest.fn();
    const onAlarm = jest.fn();
    const stop = startCheckInLoop({
      intervalMinutes: 30,
      onReminder,
      onAlarm,
      tickMs: 60_000,
    });

    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(31 * 60_000);
    expect(onReminder).toHaveBeenCalledTimes(1);

    // A cada tick dentro da janela o lembrete não se repete.
    await jest.advanceTimersByTimeAsync(30_000);
    expect(onReminder).toHaveBeenCalledTimes(1);
    expect(onAlarm).not.toHaveBeenCalled();

    // Passada a janela (2 min), o alarme dispara uma vez e fica gravado.
    await jest.advanceTimersByTimeAsync(1 * 60_000);
    expect(onAlarm).toHaveBeenCalledTimes(1);
    const alarmed = await loadCheckInState();
    expect(alarmed?.alarmedAt).not.toBeNull();

    await jest.advanceTimersByTimeAsync(10 * 60_000);
    expect(onAlarm).toHaveBeenCalledTimes(1);
    stop();
  });

  it('confirmar depois do alarme cala o ciclo e abre um novo prazo', async () => {
    const onReminder = jest.fn();
    const onAlarm = jest.fn();
    const stop = startCheckInLoop({
      intervalMinutes: 15,
      onReminder,
      onAlarm,
      tickMs: 60_000,
    });

    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(18 * 60_000);
    expect(onAlarm).toHaveBeenCalledTimes(1);

    const now = Date.now(); // T0+18min
    await confirmCheckIn(15, now); // novo dueAt = T0+33min

    // Avançar para T0+32min: ainda dentro do novo prazo (vence em T0+33min).
    // O loop chama onReminder uma vez por causa do primeiro prazo
    // (T0+15min). O novo prazo (T0+33min) ainda não venceu.
    await jest.advanceTimersByTimeAsync(14 * 60_000);
    expect(onReminder).toHaveBeenCalledTimes(1); // só o do primeiro prazo
    expect(onAlarm).toHaveBeenCalledTimes(1); // só o primeiro alarme

    // Avançar para T0+34min: passou o prazo de T0+33min, entra na janela.
    await jest.advanceTimersByTimeAsync(2 * 60_000);
    expect(onReminder).toHaveBeenCalledTimes(2); // + lembrete do novo prazo
    expect(onAlarm).toHaveBeenCalledTimes(1); // ainda só o primeiro alarme
    stop();
  });

  it('se o estado já venceu ao reabrir, vai directamente ao alarme', async () => {
    await saveCheckInState(newCheckInState(15, T0 - 60 * 60_000));
    const onReminder = jest.fn();
    const onAlarm = jest.fn();
    const stop = startCheckInLoop({
      intervalMinutes: 15,
      onReminder,
      onAlarm,
      tickMs: 60_000,
    });

    await jest.advanceTimersByTimeAsync(0);
    expect(onReminder).not.toHaveBeenCalled();
    expect(onAlarm).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe('textos do check-in', () => {
  it('tem as mesmas chaves e placeholders em pt, en e es', () => {
    const keys = Object.keys(STRINGS.pt).filter(k => k.startsWith('checkin_') || k.startsWith('wn_checkin_'));
    expect(keys.length).toBeGreaterThanOrEqual(20);
    for (const lang of ['pt', 'en', 'es'] as const) {
      for (const key of keys) {
        expect(typeof STRINGS[lang][key]).toBe('string');
        expect(STRINGS[lang][key].trim().length).toBeGreaterThan(0);
        expect(STRINGS[lang][key].match(/\{(\w+)\}/g) ?? []).toEqual(
          STRINGS.pt[key].match(/\{(\w+)\}/g) ?? [],
        );
      }
    }
    const t = createTranslator('en');
    expect(t('checkin_deadline', { in: t('checkin_in_min', { n: 30 }), at: '12:30' })).toBe(
      'Next check-in: in 30 min (12:30)',
    );
  });
});

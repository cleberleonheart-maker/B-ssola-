import AsyncStorage from '@react-native-async-storage/async-storage';

import { logError } from './appError';
import {
  checkInPhase,
  clampCheckInInterval,
  newCheckInState,
  type CheckInState,
} from '../utils/checkIn';

/**
 * Estado e ciclo do check-in de segurança (ideia #130).
 *
 * O prazo vive no armazenamento local, não só em memória: o telemóvel passa
 * muito tempo com a app fechada ou em segundo plano, e ao reabrir é o instante
 * guardado que diz se já venceu. O serviço só decide *quando* avisar; quem
 * abre o diálogo, toca o alarme e pede consentimento para o SMS é a app.
 */

export const CHECK_IN_STORAGE_KEY = '@bussola/checkIn';

const isFiniteTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

const parseState = (raw: string | null): CheckInState | null => {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (!isFiniteTime(obj.lastConfirmedAt) || !isFiniteTime(obj.dueAt)) {
      return null;
    }
    const alarmedAt = obj.alarmedAt;
    return {
      lastConfirmedAt: obj.lastConfirmedAt,
      dueAt: obj.dueAt,
      alarmedAt: isFiniteTime(alarmedAt) ? alarmedAt : null,
    };
  } catch (error) {
    logError('checkin.parse', error);
    return null;
  }
};

export const loadCheckInState = async (): Promise<CheckInState | null> => {
  try {
    return parseState(await AsyncStorage.getItem(CHECK_IN_STORAGE_KEY));
  } catch (error) {
    logError('checkin.load', error);
    return null;
  }
};

export const saveCheckInState = async (state: CheckInState): Promise<void> => {
  await AsyncStorage.setItem(CHECK_IN_STORAGE_KEY, JSON.stringify(state));
};

export const clearCheckInState = async (): Promise<void> => {
  await AsyncStorage.removeItem(CHECK_IN_STORAGE_KEY);
};

/** Confirma "estou bem" e marca o próximo prazo a contar de agora. */
export const confirmCheckIn = async (
  intervalMinutes: number,
  now: number = Date.now(),
): Promise<CheckInState> => {
  const next = newCheckInState(intervalMinutes, now);
  await saveCheckInState(next);
  return next;
};

export type CheckInLoopOptions = {
  intervalMinutes: number;
  /** O prazo venceu: lembrar que a pessoa confirme. */
  onReminder: (state: CheckInState) => void;
  /** A janela passou sem confirmação: alarme local forte e oferecer SMS. */
  onAlarm: (state: CheckInState) => void;
  /** De quanto em quanto tempo se consulta o relógio, em ms. */
  tickMs?: number;
};

/**
 * Ciclo activo enquanto a app está viva. Uma chamada por prazo para cada
 * aviso: o lembrete não repete a cada tick, e o alarme dispara uma única vez
 * até a pessoa confirmar (o estado `alarmedAt` fica gravado).
 */
export const startCheckInLoop = (options: CheckInLoopOptions): (() => void) => {
  const tickMs = options.tickMs ?? 15_000;
  let checking = false;
  let remindedDueAt: number | null = null;

  const check = async () => {
    if (checking) return;
    checking = true;
    try {
      const now = Date.now();
      let state = await loadCheckInState();
      if (state === null) {
        state = newCheckInState(options.intervalMinutes, now);
        await saveCheckInState(state);
        return;
      }
      const phase = checkInPhase(state, now);
      if (phase === 'confirm') {
        if (remindedDueAt !== state.dueAt) {
          remindedDueAt = state.dueAt;
          options.onReminder(state);
        }
        return;
      }
      if (phase === 'alarm' && state.alarmedAt === null) {
        const alarmed: CheckInState = { ...state, alarmedAt: now };
        await saveCheckInState(alarmed);
        options.onAlarm(alarmed);
      }
    } catch (error) {
      logError('checkin.loop', error);
    } finally {
      checking = false;
    }
  };

  void check();
  const id = setInterval(check, tickMs);
  return () => clearInterval(id);
};

/** Revalida o intervalo guardado e reinicia o prazo (opt-in ou mudança). */
export const resetCheckIn = async (
  intervalMinutes: number,
  now: number = Date.now(),
): Promise<CheckInState> =>
  confirmCheckIn(clampCheckInInterval(intervalMinutes), now);

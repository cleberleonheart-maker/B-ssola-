import type { Translator } from '../i18n/strings';

/**
 * Regras do check-in de segurança (ideia #130).
 *
 * O caminho normal: a cada X minutos a app pede uma confirmação. Se a pessoa
 * não confirmar dentro da janela de tolerância, toca um alarme local forte e
 * **só depois** oferece enviar SMS ao contacto guardado. Nunca há envio
 * automático — o consentimento explícito é sempre de quem toca no botão.
 *
 * Tudo aqui é puro e sem I/O para ser testável sem telemóvel, relógio nem SMS.
 */

/** Intervalos que o utilizador pode escolher, em minutos. */
export const CHECK_IN_INTERVAL_OPTIONS = [15, 30, 60, 120] as const;

export const DEFAULT_CHECK_IN_INTERVAL_MINUTES = 30;

/** Tempo para confirmar depois do prazo antes de disparar o alarme forte. */
export const CHECK_IN_CONFIRM_WINDOW_MS = 2 * 60_000;

export type CheckInPhase = 'waiting' | 'confirm' | 'alarm';

export type CheckInState = {
  /** Instante da última confirmação (ou do opt-in). */
  lastConfirmedAt: number;
  /** Próximo prazo de confirmação. */
  dueAt: number;
  /** Instante em que o alarme forte disparou; `null` se ainda não. */
  alarmedAt: number | null;
};

/** Intervalo aceite: o mais próximo da lista de opções. */
export const clampCheckInInterval = (minutes: number): number => {
  if (!Number.isFinite(minutes)) return DEFAULT_CHECK_IN_INTERVAL_MINUTES;
  const target = Math.round(minutes);
  return CHECK_IN_INTERVAL_OPTIONS.reduce(
    (best, option) =>
      Math.abs(option - target) < Math.abs(best - target) ? option : best,
    DEFAULT_CHECK_IN_INTERVAL_MINUTES,
  );
};

/** Próximo prazo a contar de `from`. */
export const checkInDueAt = (from: number, intervalMinutes: number): number =>
  from + clampCheckInInterval(intervalMinutes) * 60_000;

/** Estado inicial de quem acabou de activar o check-in. */
export const newCheckInState = (
  intervalMinutes: number,
  now: number,
): CheckInState => ({
  lastConfirmedAt: now,
  dueAt: checkInDueAt(now, intervalMinutes),
  alarmedAt: null,
});

/** Que fase do ciclo está a correr neste instante? */
export const checkInPhase = (state: CheckInState, now: number): CheckInPhase => {
  if (now < state.dueAt) return 'waiting';
  if (state.alarmedAt != null || now >= state.dueAt + CHECK_IN_CONFIRM_WINDOW_MS) {
    return 'alarm';
  }
  return 'confirm';
};

/** Texto curto do próximo prazo, para mostrar sempre na interface. */
export const formatCheckInRemaining = (
  dueAt: number,
  now: number,
  t: Translator,
): string => {
  const remaining = Math.max(0, dueAt - now);
  if (remaining === 0) return t('checkin_due_now');
  if (remaining >= 60_000) {
    return t('checkin_in_min', { n: Math.ceil(remaining / 60_000) });
  }
  return t('checkin_in_sec', { n: Math.max(1, Math.ceil(remaining / 1000)) });
};

/**
 * Hora do prazo, no formato HH:MM. Sem `timeZone`, usa o fuso local do
 * aparelho (o que a interface mostra); os testes passam um fuso explícito
 * para não depender da máquina.
 */
export const formatCheckInClock = (
  at: number,
  locale = 'pt-BR',
  timeZone?: string,
): string =>
  new Date(at).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });

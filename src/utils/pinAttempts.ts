export type PinAttemptState = {
  failures: number;
  lockedUntil: number | null;
  lastAttemptAt: number | null;
};

export const EMPTY_PIN_ATTEMPTS: PinAttemptState = {
  failures: 0,
  lockedUntil: null,
  lastAttemptAt: null,
};

export const PIN_FAILURES_BEFORE_LOCK = 5;

export const PIN_LOCK_STEPS_MS = [30_000, 60_000, 5 * 60_000, 15 * 60_000];

export const isPinLocked = (state: PinAttemptState, now: number): boolean =>
  state.lockedUntil != null && now < state.lockedUntil;

export const remainingLockMs = (state: PinAttemptState, now: number): number => {
  if (!isPinLocked(state, now)) return 0;
  return (state.lockedUntil as number) - now;
};

export const attemptsLeft = (state: PinAttemptState): number =>
  Math.max(0, PIN_FAILURES_BEFORE_LOCK - state.failures);

export const registerFailedAttempt = (
  state: PinAttemptState,
  now: number,
): PinAttemptState => {
  if (isPinLocked(state, now)) return state;

  const failures = state.failures + 1;
  const clockBackwards = state.lastAttemptAt != null && now < state.lastAttemptAt;

  if (!clockBackwards && failures < PIN_FAILURES_BEFORE_LOCK) {
    return { failures, lockedUntil: null, lastAttemptAt: now };
  }

  const step = clockBackwards
    ? PIN_LOCK_STEPS_MS.length - 1
    : Math.min(failures - PIN_FAILURES_BEFORE_LOCK, PIN_LOCK_STEPS_MS.length - 1);

  return { failures, lockedUntil: now + PIN_LOCK_STEPS_MS[step], lastAttemptAt: now };
};

export const clearPinAttempts = (): PinAttemptState => ({ ...EMPTY_PIN_ATTEMPTS });

export const formatLockWait = (ms: number): string => {
  if (ms <= 0) return '0 s';
  if (ms < 60_000) return `${Math.ceil(ms / 1000)} s`;
  return `${Math.ceil(ms / 60_000)} min`;
};

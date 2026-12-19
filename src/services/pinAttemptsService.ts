import AsyncStorage from '@react-native-async-storage/async-storage';
import { EMPTY_PIN_ATTEMPTS, type PinAttemptState } from '../utils/pinAttempts';

export const PIN_ATTEMPTS_KEY = '@bussola/pinAttempts';

let state: PinAttemptState = EMPTY_PIN_ATTEMPTS;
const listeners = new Set<(state: PinAttemptState) => void>();
let writes: Promise<void> = Promise.resolve();

const snapshot = (): PinAttemptState => ({ ...state });

const notify = (): void => {
  const snap = snapshot();
  for (const listener of listeners) {
    listener(snap);
  }
};

const isPinAttemptState = (value: unknown): value is PinAttemptState => {
  const v = value as PinAttemptState | null;
  if (!v || typeof v !== 'object') return false;
  if (
    typeof v.failures !== 'number' ||
    !Number.isInteger(v.failures) ||
    v.failures < 0
  ) {
    return false;
  }
  if (
    v.lockedUntil !== null &&
    (typeof v.lockedUntil !== 'number' || !Number.isFinite(v.lockedUntil))
  ) {
    return false;
  }
  if (
    v.lastAttemptAt !== null &&
    (typeof v.lastAttemptAt !== 'number' || !Number.isFinite(v.lastAttemptAt))
  ) {
    return false;
  }
  return true;
};

const enqueueWrite = (task: () => Promise<void>): void => {
  writes = writes.then(task).catch(() => {});
};

export const subscribePinAttempts = (
  listener: (state: PinAttemptState) => void,
): (() => void) => {
  listeners.add(listener);
  listener(snapshot());
  return () => {
    listeners.delete(listener);
  };
};

export const getPinAttempts = (): PinAttemptState => snapshot();

export const loadPinAttempts = async (): Promise<PinAttemptState> => {
  await writes;
  try {
    const raw = await AsyncStorage.getItem(PIN_ATTEMPTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (isPinAttemptState(parsed)) {
        state = parsed;
        notify();
      }
    }
  } catch {
    return snapshot();
  }
  return snapshot();
};

export const savePinAttempts = (next: PinAttemptState): void => {
  const safe: PinAttemptState = {
    failures: Number.isFinite(next.failures)
      ? Math.max(0, Math.floor(next.failures))
      : 0,
    lockedUntil:
      typeof next.lockedUntil === 'number' && Number.isFinite(next.lockedUntil)
        ? next.lockedUntil
        : null,
    lastAttemptAt:
      typeof next.lastAttemptAt === 'number' && Number.isFinite(next.lastAttemptAt)
        ? next.lastAttemptAt
        : null,
  };
  state = safe;
  notify();
  enqueueWrite(() =>
    AsyncStorage.setItem(PIN_ATTEMPTS_KEY, JSON.stringify(safe)),
  );
};

export const resetPinAttempts = (): void => {
  state = { ...EMPTY_PIN_ATTEMPTS };
  notify();
  enqueueWrite(() => AsyncStorage.removeItem(PIN_ATTEMPTS_KEY));
};

import { useEffect, useRef, useState } from 'react';
import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SOUND_KEY = '@bussola/sensorsSound';

type BeepNative = {
  tone?: (frequency: number, durationMs: number) => void;
  stop?: () => void;
};

const Beep = (NativeModules as { Beep?: BeepNative }).Beep ?? null;

export const soundAvailable = !!Beep;

let muted = false;

// O mute é estado de módulo lido por todos os beeps; sem subscritores, um
// `useRepetitiveBeep` em curso só reparava na mudança quando o próximo
// re-render do componente acontecesse por outro motivo — ou nunca.
type MuteListener = () => void;
const muteListeners = new Set<MuteListener>();

const notifyMute = () => {
  muteListeners.forEach(listener => {
    try {
      listener();
    } catch {
      // um ouvente avariado não pode calar os restantes
    }
  });
};

/** Subscreve mudanças do mute; devolve o unsubscribe. */
export const subscribeSoundMuted = (listener: MuteListener) => {
  muteListeners.add(listener);
  return () => {
    muteListeners.delete(listener);
  };
};

export const setSoundMuted = (next: boolean) => {
  if (muted === next) {
    return;
  }
  muted = next;
  if (next) {
    stopBeep();
  }
  notifyMute();
};

export const getSoundMuted = () => muted;

export const loadSoundPref = async (): Promise<boolean> => {
  try {
    const raw = await AsyncStorage.getItem(SOUND_KEY);
    const next = raw !== 'off';
    setSoundMuted(!next);
    return next;
  } catch {
    return true;
  }
};

export const saveSoundPref = async (enabled: boolean) => {
  setSoundMuted(!enabled);
  try {
    await AsyncStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
};

const clampFreq = (frequency: number) =>
  Math.max(80, Math.min(5000, Math.round(frequency)));

export const beep = (frequency: number, durationMs = 40) => {
  if (muted || !Beep?.tone) {
    return;
  }
  try {
    Beep.tone(clampFreq(frequency), Math.max(10, Math.min(durationMs, 4000)));
  } catch {
    // ignore native failures
  }
};

export const stopBeep = () => {
  if (!Beep?.stop) {
    return;
  }
  try {
    Beep.stop();
  } catch {
    // ignore native failures
  }
};

type BeepRateOptions = {
  intervalMs: number;
  frequency: number;
  enabled: boolean;
  durationMs?: number;
};

export const useRepetitiveBeep = ({
  intervalMs,
  frequency,
  enabled,
  durationMs = 30,
}: BeepRateOptions) => {
  const paramsRef = useRef({ intervalMs, frequency });
  paramsRef.current = { intervalMs, frequency };

  // O mute é estado de módulo: sem subscrição, o hook só oia a mudança num
  // re-render que corresse por outro motivo — ou nunca. Com estado local,
  // calar soa a mudança e o loop do efeito abaixo morre na hora.
  const [mutedNow, setMutedNow] = useState(() => getSoundMuted());
  useEffect(() => {
    const unsubscribe = subscribeSoundMuted(() => {
      setMutedNow(getSoundMuted());
    });
    setMutedNow(getSoundMuted());
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!enabled || mutedNow) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loop = () => {
      const { intervalMs: ms, frequency: f } = paramsRef.current;
      const safeMs = Math.max(20, ms);
      const dur = Math.min(durationMs, Math.max(10, safeMs - 5));
      beep(f, dur);
      timer = setTimeout(loop, safeMs);
    };
    timer = setTimeout(loop, Math.max(20, paramsRef.current.intervalMs));
    return () => {
      if (timer) {
        clearTimeout(timer);
      }
      stopBeep();
    };
  }, [enabled, durationMs, mutedNow]);
};
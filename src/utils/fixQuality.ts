import type { Translator } from '../i18n/strings';

/**
 * A idade e a qualidade do fix GPS (ideia #129).
 *
 * O painel já mostra a precisão (±X m), mas não diz há quanto tempo a
 * posição foi medida. Num vale ou dentro de um edifício, um fix de dois
 * minutos com ±80 m parece tão atual quanto um fix de três segundos com
 * ±4 m — não é. E um fix velho não pode confirmar a chegada a um ponto:
 * a pessoa pode ter saído de lá à séria enquanto o telemóvel guardava a
 * última posição conhecida.
 *
 * Tudo aqui é puro: recebe o carimbo do fix e o limite, devolve a idade e
 * se está antigo. O ecrã formata, o `useWaypoints` decide a chegada.
 */

/** O limite de fábrica: dois minutos sem fix novo é "antigo". */
export const FIX_STALE_DEFAULT_MIN = 2;

/** As opções do seletor das Definições, em minutos. */
export const FIX_STALE_OPTIONS = [1, 2, 5, 10, 30];

export const clampFixStaleMinutes = (minutes: number): number => {
  if (!Number.isFinite(minutes)) return FIX_STALE_DEFAULT_MIN;
  return Math.min(60, Math.max(1, Math.round(minutes)));
};

/**
 * Quantos milissegundos se passaram desde o fix, ou `null` quando não há
 * carimbo. Um carimbo no futuro (relógio mexido) conta como zero: a idade
 * negativa não é nada que se queira mostrar.
 */
export const fixAgeMs = (updatedAt: number | null, now: number): number | null => {
  if (updatedAt === null || !Number.isFinite(updatedAt)) return null;
  if (!Number.isFinite(now)) return null;
  return Math.max(0, now - updatedAt);
};

/**
 * O fix está antigo?
 *
 * Sem carimbo a resposta é "antigo": não há como jurar que a posição é
 * fresca, e um "fresco" inventado é pior do que um aviso honesto.
 */
export const isFixStale = (
  updatedAt: number | null,
  now: number,
  staleMs: number,
): boolean => {
  const age = fixAgeMs(updatedAt, now);
  if (age === null) return true;
  return age > staleMs;
};

/**
 * A idade em texto, nas bandas que se leem de relance: segundos antes de
 * um minuto, minutos antes de uma hora, horas depois. "Agora" é até 4 s —
 * abaixo disso o fix ainda está a chegar.
 */
export const formatFixAge = (ageMs: number, t: Translator): string => {
  const seconds = Math.floor(ageMs / 1000);
  if (seconds < 5) return t('fix_age_now');
  if (seconds < 60) return t('fix_age_seconds', { n: seconds });
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('fix_age_minutes', { n: minutes });
  return t('fix_age_hours', { n: Math.floor(minutes / 60) });
};
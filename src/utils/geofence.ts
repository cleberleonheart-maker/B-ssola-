/**
 * As regras da cerca de cada ponto (ideia #137), fora do ecrã e do nativo
 * para serem testadas à vontade: raio por ponto, aviso ao sair, janela de
 * horário e texto próprio.
 *
 * Nada aqui importa react-native nem AsyncStorage — é aritmética e
 * validação, e é de propósito que continue assim.
 */

/** O Android não garante cerca abaixo disto. */
export const FENCE_MIN_RADIUS_M = 100;

/** Acima disto a cerca deixa de ser "cheguei ao sítio" e vira "estou na cidade". */
export const FENCE_MAX_RADIUS_M = 500;

/** O raio de sempre, quando o ponto não escolhe nenhum. */
export const FENCE_DEFAULT_RADIUS_M = 150;

/** Os passos do seletor de raio no ecrã. */
export const FENCE_RADIUS_STEP_M = 50;

/** Limite do texto próprio, para não encher o registo em disco. */
export const FENCE_MAX_TEXT_LEN = 200;

export type WaypointFence = {
  /** Raio em metros; `null` usa o padrão (150 m). */
  radius: number | null;
  /** `true` avisa também quando se sai da cerca, não só quando se entra. */
  notifyExit: boolean;
  /** Janela de horário, em minutos desde a meia-noite local; `null` = 24 h. */
  windowStartMin: number | null;
  windowEndMin: number | null;
  /** Corpo próprio da notificação; `null` usa o texto padrão do nativo. */
  text: string | null;
};

export const DEFAULT_FENCE: WaypointFence = {
  radius: null,
  notifyExit: false,
  windowStartMin: null,
  windowEndMin: null,
  text: null,
};

export const clampFenceRadius = (radius: number): number =>
  Math.min(
    FENCE_MAX_RADIUS_M,
    Math.max(FENCE_MIN_RADIUS_M, Math.round(radius)),
  );

export const resolveFenceRadius = (
  fence: WaypointFence | null | undefined,
): number =>
  fence?.radius != null
    ? clampFenceRadius(fence.radius)
    : FENCE_DEFAULT_RADIUS_M;

/** Minutos desde a meia-noite local (o nativo compara com o mesmo relógio). */
export const minutesOfDay = (date: Date): number =>
  date.getHours() * 60 + date.getMinutes();

/**
 * `nowMin` está dentro de `[start, end)`?
 *
 * `start > end` atravessa a meia-noite (22:00–06:00 é uma noite só, não um
 * intervalo vazio). `start === end`, ou algum dos dois em falta, é 24 horas:
 * uma janela degenerada não pode calar a cerca por engano.
 */
export const inFenceWindow = (
  nowMin: number,
  startMin: number | null,
  endMin: number | null,
): boolean => {
  if (startMin === null || endMin === null) return true;
  if (startMin === endMin) return true;
  if (startMin < endMin) return nowMin >= startMin && nowMin < endMin;
  return nowMin >= startMin || nowMin < endMin;
};

/** `"20:00"` → 1200 minutos; fora de 0:00–23:59 ou mal formado → `null`. */
export const parseClockMinutes = (raw: string): number | null => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
};

/** O contrário de `parseClockMinutes`, para mostrar o que está guardado. */
export const formatClockMinutes = (minutes: number): string => {
  const safe = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
};

const asMinutes = (value: unknown): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const minutes = Math.round(value);
  if (minutes < 0 || minutes > 1439) return null;
  return minutes;
};

const asText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, FENCE_MAX_TEXT_LEN);
};

/**
 * Valida um `fence` que vem de fora (nuvem, backup, JSON à mão). Devolve
 * `null` quando não há nada para guardar — é o que mantém o payload pequeno
 * e o ponto sem `fence` visivelmente "no padrão".
 */
export const normalizeFence = (raw: unknown): WaypointFence | null => {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const radius =
    typeof value.radius === 'number' && Number.isFinite(value.radius)
      ? clampFenceRadius(value.radius)
      : null;
  const notifyExit = value.notifyExit === true;
  const windowStartMin = asMinutes(value.windowStartMin);
  const windowEndMin = asMinutes(value.windowEndMin);
  const text = asText(value.text);
  const allDefault =
    radius === null &&
    !notifyExit &&
    windowStartMin === null &&
    windowEndMin === null &&
    text === null;
  if (allDefault) return null;
  return { radius, notifyExit, windowStartMin, windowEndMin, text };
};
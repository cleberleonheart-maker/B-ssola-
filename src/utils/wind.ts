/**
 * Lógica pura do modo Vento (índice relativo 0–100 a partir do RMS do
 * microfone). Estava enterrada no componente e sem um único teste; o
 * precedente no repo é o `utils/stepDetector.ts` do modo Cadência.
 *
 * O índice é relativo de propósito: um telemóvel não mede km/h de vento —
 * mede ruído. A calibração {zero, strong} é a escala que o usuário dá.
 */

export type WindRange = { zero: number; strong: number };

/** Faixa mínima entre "zero" e "vento forte" para a escala valer algo. */
export const WIND_CAL_MIN_SPAN = 0.02;

/** Amostragens consecutivas sem sinal até declarar "sem sinal". */
export const NO_SIGNAL_SAMPLES = 8;

/** Há faixa válida entre zero e forte? (calibração invertida ou ausente não). */
export const isCalValid = (cal: WindRange): boolean =>
  cal.strong - cal.zero >= WIND_CAL_MIN_SPAN;

/**
 * Média móvel exponencial: a primeira leitura inicializa o filtro, as
 * seguintes suavizam (`alpha` é o peso do passado).
 */
export const smooth = (
  prev: number,
  hasReading: boolean,
  raw: number,
  alpha: number,
): number => (hasReading ? prev * alpha + raw * (1 - alpha) : raw);

/** Razão 0–1 do valor cru na escala calibrada (clamp nos dois extremos). */
export const windRatio = (
  value: number | null,
  cal: WindRange,
): number => {
  if (value === null || !isCalValid(cal)) {
    return 0;
  }
  return Math.max(
    0,
    Math.min(1, (value - cal.zero) / (cal.strong - cal.zero)),
  );
};

/** Índice 0–100 para o ecrã; null sem valor ou sem escala válida. */
export const windIndex = (
  value: number | null,
  cal: WindRange,
): number | null => {
  if (value === null || !isCalValid(cal)) {
    return null;
  }
  return Math.round(windRatio(value, cal) * 100);
};

/** Histórico de sessão com tamanho máximo (o mais antigo sai). */
export const pushHistory = (
  history: number[],
  sample: number,
  max: number,
): number[] => {
  if (max <= 0) {
    return [];
  }
  // `slice(-(max - 1))` com max=1 dá slice(-0) = o array inteiro: o caso
  // limite tem de ser explícito
  const keep = max - 1;
  return [...(keep === 0 ? [] : history.slice(-keep)), sample];
};

/** Bip proporcional à razão: mais vento = tom mais alto e mais rápido. */
export const beepParams = (ratio: number): { frequency: number; intervalMs: number } => ({
  frequency: 200 + Math.pow(ratio, 1.4) * 720,
  intervalMs: 760 - Math.pow(ratio, 1.4) * 660,
});

/**
 * O microfone pode morrer (ocupado, thread nativa caída) e o `getMicLevel`
 * passa a devolver −1 para sempre: sem declarar isto "sem sinal", o ecrã
 * mostrava o último índice como se fosse ao vivo — e bisjava para sempre.
 */
export const shouldMarkStale = (noSignalCount: number): boolean =>
  noSignalCount > NO_SIGNAL_SAMPLES;
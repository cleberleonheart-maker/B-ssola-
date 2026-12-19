/**
 * A qualidade do rumo (ideia #141): um magnetómetro mal calibrado ou perto
 * de metal mostra um número que é ruído, e a app dizia o número sem dizer
 * que não vale nada.
 *
 * A conta é feita sobre as amostras do rumo — dispersão circular da janela
 * recente, com um portão de rotação líquida para não chamar "ruído" a uma
 * viragem de propósito. Tudo aqui é aritmética pura: o `useSensors` guarda a
 * janela e pergunta.
 */

/** Quantas amostras da janela (a ~5 Hz, unos três segundos de rumo). */
export const HEADING_WINDOW = 15;

/** Com menos amostras do que isto a janela ainda não diz nada. */
export const HEADING_MIN_SAMPLES = 10;

/** Dispersão a partir da qual o rumo é considerado ruidoso. */
export const NOISE_SPREAD_DEG = 12;

/** Abaixo disto o ruído dá por terminado (histerese para não piscar). */
export const NOISE_EXIT_SPREAD_DEG = 8;

/**
 * Se a janela varreu mais do que isto, a dispersão grande é provavelmente
 * uma viragem de propósito, não interferência.
 */
export const NOISE_MAX_NET_DEG = 30;

/**
 * A dispersão circular das amostras, em graus — o desvio-padrão circular
 * (`sqrt(-2 ln R)`, com `R` o comprimento da resultante média). Um grupo de
 * amostras aponta todas para o mesmo lado dá ~0; apontadas às quatro bandas
 * dá ~90°.
 *
 * Menos de duas amostras é "não se sabe" (`null`), não "zero": zero quer
 * dizer perfeitamente estável, que é outra coisa.
 */
export const circularSpreadDeg = (samples: number[]): number | null => {
  if (samples.length < 2) return null;
  let sin = 0;
  let cos = 0;
  for (const deg of samples) {
    const rad = (deg * Math.PI) / 180;
    sin += Math.sin(rad);
    cos += Math.cos(rad);
  }
  // `r` nunca passa de 1 em teoria, mas a soma de floats pode dar 1.0000002;
  // sem a presa, `log(r > 1)` é positivo e a raiz de negativo é NaN.
  const r = Math.min(1, Math.sqrt(sin * sin + cos * cos) / samples.length);
  if (r <= 1e-9) return 180;
  const spreadRad = Math.sqrt(-2 * Math.log(r));
  return (spreadRad * 180) / Math.PI;
};

/**
 * Quanto o rumo varreu na janela, em graus — a soma dos saltos entre
 * amostras consecutivas (cada um prendido em −180..180 para o 0°/360° não
 * contar como volta completa). Uma viragem de 90° dá 90; um ruído à volta
 * de um valor fixo dá pouco; uma volta ao mundo dá ~0.
 */
export const netRotationDeg = (samples: number[]): number => {
  let net = 0;
  for (let i = 1; i < samples.length; i += 1) {
    let delta = samples[i] - samples[i - 1];
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    net += delta;
  }
  return Math.abs(net);
};

/** Acrescenta uma amostra à janela, cortando as mais velhas. */
export const pushHeadingSample = (
  window: number[],
  sample: number,
): number[] => {
  const next = [...window, sample];
  return next.length > HEADING_WINDOW
    ? next.slice(next.length - HEADING_WINDOW)
    : next;
};

/**
 * A janela diz que o rumo é ruidoso?
 *
 * A entrada exige dispersão grande **e** pouca rotação líquida: virar o
 * telemóvel de propósito dispersa as amostras e isso não é interferência. A
 * saída tem limites próprios (histerese): uma vez a avisar, só para de
 * avisar quando a dispersão baixa do limite de saída ou a pessoa volta a
 * virar — senão o aviso pisca ao limiar.
 */
export const isNoisyHeading = (
  samples: number[],
  currentlyNoisy: boolean,
): boolean => {
  if (samples.length < HEADING_MIN_SAMPLES) return currentlyNoisy;
  const spread = circularSpreadDeg(samples);
  if (spread === null) return currentlyNoisy;
  const net = netRotationDeg(samples);
  if (currentlyNoisy) {
    // Continua a avisar só enquanto a janela parece ruidosa; quem volta a
    // virar (net grande) explica a dispersão e o aviso apaga-se.
    return spread >= NOISE_EXIT_SPREAD_DEG && net <= NOISE_MAX_NET_DEG;
  }
  return spread >= NOISE_SPREAD_DEG && net <= NOISE_MAX_NET_DEG;
};
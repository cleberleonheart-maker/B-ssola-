/**
 * Lógica pura da sensibilidade do detector de metais.
 *
 * O nível 1 é o mais sensível (variações pequenas do campo magnético disparam
 * a deteção) e o 5 o menos sensível (só alvos fortes e próximos disparam). O
 * padrão é o valor histórico — limiar 50 com ganho 300 — para os níveis ramificarem
 * a partir do que já existia sem o alterar.
 *
 * `gain` é o multiplicador aplicado à variação relativa face à linha de base;
 * `threshold` é o desvio (0–100) que dispara a deteção.
 */

export const METAL_SENS_MIN = 1;
export const METAL_SENS_MAX = 5;
export const METAL_SENS_DEFAULT = 3;

export type MetalSensitivity = { threshold: number; gain: number };

const TABLE: Record<number, MetalSensitivity> = {
  1: { threshold: 25, gain: 450 },
  2: { threshold: 37, gain: 375 },
  3: { threshold: 50, gain: 300 },
  4: { threshold: 62, gain: 240 },
  5: { threshold: 75, gain: 180 },
};

/** Sensibilidade de um nível; fora de 1–5 cai no padrão. */
export const metalSensitivity = (level: number): MetalSensitivity =>
  TABLE[level] ?? TABLE[METAL_SENS_DEFAULT];
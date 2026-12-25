import { normalizeHeading } from './compass';

/**
 * Matemática dos marcadores da Visão AR (câmara e anel gráfico).
 *
 * Era função de componente — sem teste e com `angularDiff` duplicado à mão.
 * Pura e testável: onde cada marcador cai no ecrã é aritmética de ângulos.
 */

/**
 * Desvio assinado (−180..180) entre dois rumos: de onde se olha (`from`)
 * para onde se quer apontar (`to`). O antípoda cai em −180 — a borda é a
 * fórmula histórica, fixada por teste.
 */
export const angularDiff = (from: number, to: number): number => {
  return (normalizeHeading(to - from) + 180) % 360 - 180;
};

/**
 * Posição horizontal de um marcador (0–100%) dentro do FOV actual: o centro
 * do ecrã é o rumo, ±FOV/2 são as bordas, fora fica saturado na beirada.
 */
export const markerLeftPct = (diff: number, fov: number): number => {
  const clamped = Math.max(-1, Math.min(1, diff / fov));
  return 50 + clamped * 50;
};

/**
 * Elevação acima/baixo do horizonte, com a seta a carregar o sinal (assim
 * `▼12°` em vez de `▼-12°`). Perto do zero degrau nenhum: fica `0°`.
 */
export const elevationText = (elevation: number): string => {
  const rounded = Math.round(elevation);
  if (rounded === 0) {
    return `${rounded}°`;
  }
  return `${rounded > 0 ? '▲' : '▼'}${Math.abs(rounded)}°`;
};

/** Rótulo do zoom: ×2 quando inteiro, ×1.5 com uma casa decimal. */
export const formatZoomLabel = (zoom: number): string => {
  const z = Math.round(zoom * 10) / 10;
  return z % 1 === 0 ? `×${z}` : `×${z.toFixed(1)}`;
};
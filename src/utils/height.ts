/**
 * Média de N leituras de ângulo de inclinação.
 *
 * Ao mirar um topo à mão, o tremor do braço faz cada leitura cair num valor
 * diferente; capturar uma só ("instantâneo") é capturar o tremor. A média das
 * últimas leituras estabiliza — com as limitações do caso: o ângulo é pequeno
 * e contínuo, então a média aritmética basta e não é preciso a circular usada
 * no rumo (que dá a volta aos 360°).
 */
export const meanAngle = (angles: number[]): number => {
  const valid = angles.filter(a => Number.isFinite(a));
  if (valid.length === 0) return 0;
  const sum = valid.reduce((acc, a) => acc + a, 0);
  return sum / valid.length;
};

/**
 * Elevação do aparelho em relação ao horizonte, em graus. Positivo =
 * apontando para cima, negativo = apontando para baixo.
 *
 * Vive aqui (e não no HeightView) porque o Teodolito e o autoteste também a
 * usam — lógica pura dentro de um componente obriga os testes a importar do
 * ficheiro errado.
 *
 * Deliberadamente NÃO divide por G: com atan2(lateral, normal) a norma se
 * cancela, então o resultado é idêntico se o sensor entregar m/s² (Android)
 * ou g (iOS, CMAccelerometerData.acceleration). Também fica correto com o
 * aparelho em movimento, não só em repouso.
 *
 * O eixo depende da orientação: em retrato, elevar o topo gira em torno de X
 * (usa Y); deitado, elevar gira em torno de Y (usa X). Ler um eixo fixo — o
 * bug original — devolvia sempre 0 em retrato, porque accel.x não varia quando
 * o aparelho é inclinado para cima nessa orientação.
 */
export const verticalAngle = (
  accel: { x: number; y: number; z: number },
  landscape: boolean,
): number => {
  const { x, y, z } = accel;
  if (![x, y, z].every(Number.isFinite)) {
    return 0;
  }
  const lateral = landscape ? x : y;
  const mag = Math.sqrt(x * x + y * y + z * z);
  if (!(mag > 0)) {
    // vetor nulo (sensor ainda não calibrado): reporta 0 em vez de NaN
    return 0;
  }
  // componente perpendicular ao eixo de elevação: resto da norma. O sinal é
  // negativo em ambas as orientações: com o aparelho retido (z > 0), elevar o
  // topo joga a componente lateral para valor negativo.
  const rest = Math.sqrt(Math.max(0, mag * mag - lateral * lateral));
  const raw = (Math.atan2(-lateral, rest) * 180) / Math.PI;
  return Number.isFinite(raw) ? raw : 0;
};

/**
 * Janela deslizante com as últimas N amostras de ângulo (a mais antiga sai).
 * `slice(-(n - 1))` com n=1 dá `slice(-0)` = o array inteiro, por isso o caso
 * limite é explícito.
 */
export const pushAngleSample = (
  buffer: number[],
  value: number,
  n: number,
): number[] => {
  if (n <= 0) {
    return [];
  }
  const keep = n - 1;
  return [...(keep === 0 ? [] : buffer.slice(-keep)), value];
};

/**
 * Limite, em graus, para a auto-detecção da convenção de inclinação (#65).
 *
 * Mirar o topo para o céu tem de dar um ângulo claramente positivo. Um valor
 * abaixo de −45° não é "apontou um pouco para baixo" — é o sensor a devolver o
 * sinal trocado (a nota de campo descreve o `verticalAngle` a dar negativo a
 * subir em algum hardware). A folga de 45° existe para o gesto real, nunca
 * perfeitamente vertical, não disparar a correção por engano.
 */
export const CONVENTION_THRESHOLD = -45;

/**
 * Diz se a leitura "topo para o céu" revela a convenção de inclinação
 * invertida. `skyAngle` é o `verticalAngle` cru capturado ao apontar o topo do
 * aparelho para cima.
 */
export const isInvertedConvention = (skyAngle: number): boolean =>
  Number.isFinite(skyAngle) && skyAngle <= CONVENTION_THRESHOLD;

/**
 * Aplica a convenção à leitura crua. A correção só troca o sinal: a
 * magnitude é a mesma, o que muda é o sentido (subir deixa de marcar negativo).
 */
export const applyConvention = (rawAngle: number, inverted: boolean): number =>
  inverted ? -rawAngle : rawAngle;

/**
 * Altura de um objeto por dois ângulos verticais e a distância horizontal.
 *
 * `top` e `base` em graus (positivo = apontando para cima), `distance` em
 * metros. Devolve a diferença de altura entre os dois pontos, ou `null` quando
 * falta leitura, a distância não é positiva ou o resultado dá negativo (base
 * capturada acima do topo — sinal de convenção invertida, que a tela avisa).
 */
export const heightFromAngles = (
  top: number | null,
  base: number | null,
  distance: number,
): number | null => {
  if (top === null || base === null || !(distance > 0)) return null;
  if (![top, base, distance].every(Number.isFinite)) return null;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const height = distance * (Math.tan(rad(top)) - Math.tan(rad(base)));
  return height >= 0 ? height : null;
};

import { normalizeHeading } from './compass';
import { haversine } from './geo';

export type Declination = {
  enabled: boolean;
  degrees: number;
};

export const DEFAULT_DECLINATION: Declination = {
  enabled: false,
  degrees: 0,
};

export const applyDeclination = (heading: number, decl: Declination) => {
  if (!decl.enabled) return heading;
  return normalizeHeading(heading + decl.degrees);
};

/**
 * Põe um azimute verdadeiro (Sol, Lua, bearing de GPS) no MESMO referencial
 * do rumo que a app mostra: com a correção ligada o rumo já é geográfico e o
 * azimute passa como está; desligada, o rumo é magnético e o azimute perde a
 * declinação. A regra estava escrita à mão em quatro sítios (CompassScreen e
 * useWaypoints) — um erro de sinal desalinhava todos os marcadores da Visão
 * AR de uma vez.
 */
export const toHeadingFrame = (azimuth: number, decl: Declination): number =>
  normalizeHeading(azimuth - (decl.enabled ? 0 : decl.degrees));

type ReferencePoint = {
  city: string;
  uf: string;
  lat: number;
  lon: number;
  decl: number;
};

const REFERENCE_POINTS: ReferencePoint[] = [
  { city: 'São Paulo', uf: 'SP', lat: -23.55, lon: -46.63, decl: -21 },
  { city: 'Rio de Janeiro', uf: 'RJ', lat: -22.9, lon: -43.17, decl: -22 },
  { city: 'Belo Horizonte', uf: 'MG', lat: -19.92, lon: -43.93, decl: -21 },
  { city: 'Brasília', uf: 'DF', lat: -15.79, lon: -47.88, decl: -19 },
  { city: 'Salvador', uf: 'BA', lat: -12.97, lon: -38.5, decl: -22 },
  { city: 'Recife', uf: 'PE', lat: -8.05, lon: -34.88, decl: -22 },
  { city: 'Fortaleza', uf: 'CE', lat: -3.72, lon: -38.54, decl: -22 },
  { city: 'Natal', uf: 'RN', lat: -5.79, lon: -35.2, decl: -23 },
  { city: 'João Pessoa', uf: 'PB', lat: -7.11, lon: -34.86, decl: -22 },
  { city: 'Manaus', uf: 'AM', lat: -3.11, lon: -60.02, decl: -12 },
  { city: 'Belém', uf: 'PA', lat: -1.45, lon: -48.49, decl: -9 },
  { city: 'Porto Alegre', uf: 'RS', lat: -30.03, lon: -51.22, decl: -14 },
  { city: 'Curitiba', uf: 'PR', lat: -25.42, lon: -49.26, decl: -16 },
  { city: 'Florianópolis', uf: 'SC', lat: -27.59, lon: -48.54, decl: -15 },
  { city: 'Goiânia', uf: 'GO', lat: -16.68, lon: -49.25, decl: -19 },
  { city: 'Campo Grande', uf: 'MS', lat: -20.44, lon: -54.64, decl: -14 },
  { city: 'Cuiabá', uf: 'MT', lat: -15.6, lon: -56.1, decl: -15 },
];

const GLOBAL_REFERENCE_POINTS: ReferencePoint[] = [
  { city: 'Lisboa', uf: 'PT', lat: 38.72, lon: -9.14, decl: -4.7 },
  { city: 'Porto', uf: 'PT', lat: 41.15, lon: -8.61, decl: -5.3 },
  { city: 'Faro', uf: 'PT', lat: 37.02, lon: -7.93, decl: -4.2 },
  { city: 'Madrid', uf: 'ES', lat: 40.42, lon: -3.7, decl: -3.4 },
  { city: 'Barcelona', uf: 'ES', lat: 41.39, lon: 2.17, decl: 1.5 },
  { city: 'Paris', uf: 'FR', lat: 48.86, lon: 2.35, decl: 1.5 },
  { city: 'Lyon', uf: 'FR', lat: 45.76, lon: 4.84, decl: 3 },
  { city: 'Londres', uf: 'GB', lat: 51.51, lon: -0.13, decl: 0.5 },
  { city: 'Edimburgo', uf: 'GB', lat: 55.95, lon: -3.19, decl: 1 },
  { city: 'Berlim', uf: 'DE', lat: 52.52, lon: 13.4, decl: 5.5 },
  { city: 'Zurique', uf: 'CH', lat: 47.37, lon: 8.54, decl: 4 },
  { city: 'Roma', uf: 'IT', lat: 41.9, lon: 12.5, decl: 4 },
  { city: 'Varsóvia', uf: 'PL', lat: 52.23, lon: 21.01, decl: 7 },
  { city: 'Oslo', uf: 'NO', lat: 59.91, lon: 10.75, decl: 7 },
  { city: 'Atenas', uf: 'GR', lat: 37.98, lon: 23.73, decl: 4.5 },
  { city: 'Istambul', uf: 'TR', lat: 41.01, lon: 28.98, decl: 5.5 },
  { city: 'Rabat', uf: 'MA', lat: 34.02, lon: -6.84, decl: -2 },
  { city: 'Cairo', uf: 'EG', lat: 30.04, lon: 31.24, decl: 4 },
  { city: 'Nairóbi', uf: 'KE', lat: -1.29, lon: 36.82, decl: -1 },
  { city: 'Cidade do Cabo', uf: 'ZA', lat: -33.92, lon: 18.42, decl: -16 },
  { city: 'Dubai', uf: 'AE', lat: 25.2, lon: 55.27, decl: 2 },
  { city: 'Mumbai', uf: 'IN', lat: 19.08, lon: 72.88, decl: -1 },
  { city: 'Singapura', uf: 'SG', lat: 1.35, lon: 103.82, decl: 0 },
  { city: 'Tóquio', uf: 'JP', lat: 35.68, lon: 139.69, decl: -7 },
  { city: 'Sydney', uf: 'AU', lat: -33.87, lon: 151.21, decl: -12 },
  { city: 'Auckland', uf: 'NZ', lat: -36.85, lon: 174.76, decl: -19 },
  { city: 'Honolulu', uf: 'US', lat: 21.31, lon: -157.86, decl: -10 },
  { city: 'Nova York', uf: 'US', lat: 40.71, lon: -74.01, decl: -13 },
  { city: 'Cidade do México', uf: 'MX', lat: 19.43, lon: -99.13, decl: -6 },
  { city: 'Bogotá', uf: 'CO', lat: 4.71, lon: -74.07, decl: -9 },
  { city: 'Lima', uf: 'PE', lat: -12.05, lon: -77.04, decl: -7 },
  { city: 'Santiago', uf: 'CL', lat: -33.45, lon: -70.67, decl: -7 },
  { city: 'Buenos Aires', uf: 'AR', lat: -34.6, lon: -58.38, decl: -10 },
  { city: 'Porto Velho', uf: 'BR', lat: -8.76, lon: -63.9, decl: -13 },
  { city: 'Boa Vista', uf: 'BR', lat: 2.82, lon: -60.67, decl: -16 },
  { city: 'Macapá', uf: 'BR', lat: 0.03, lon: -51.17, decl: -10 },
];

const nearestReference = (
  lat: number,
  lon: number,
  points: readonly ReferencePoint[],
) => {
  let best = null as null | { city: string; uf: string; decl: number; dist: number };
  for (const p of points) {
    const dist = haversine(lat, lon, p.lat, p.lon);
    if (!best || dist < best.dist) {
      best = { city: p.city, uf: p.uf, decl: p.decl, dist };
    }
  }
  return best;
};

export const suggestDeclination = (lat: number, lon: number) => {
  // Sem fix o app chega com (0,0); testar com `!` descartaria também o
  // equador (latitude exatamente 0), então vamos no mesmo padrão do resto.
  if (lat === 0 && lon === 0) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const brazilian = nearestReference(lat, lon, REFERENCE_POINTS);
  if (brazilian && brazilian.dist <= 1_500_000) return brazilian;
  return nearestReference(lat, lon, GLOBAL_REFERENCE_POINTS);
};
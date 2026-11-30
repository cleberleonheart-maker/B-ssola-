export type ColorScheme = {
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  primary: string;
  accent: string;
  north: string;
  border: string;
  success: string;
  danger: string;
  warning: string;
};

export type ThemeName =
  | 'space'
  | 'dark'
  | 'light'
  | 'minimal'
  | 'adventure'
  | 'neon'
  | 'night'
  | 'sun'
  | 'hyperglass';

export const themes: Record<ThemeName, ColorScheme> = {
  space: {
    background: '#04070F',
    surface: '#0A1224',
    surfaceAlt: '#13203F',
    text: '#E8F3FF',
    textMuted: '#7E95C4',
    primary: '#22D3EE',
    accent: '#A78BFA',
    north: '#FF4D6D',
    border: '#1B2C55',
    success: '#34D399',
    danger: '#FF5C7A',
    warning: '#FFC14D',
  },
  night: {
    background: '#0B0705',
    surface: '#170F0A',
    surfaceAlt: '#221812',
    text: '#F7E9DE',
    textMuted: '#A08970',
    primary: '#FFA96A',
    accent: '#FF7B54',
    north: '#FF6B6B',
    border: '#33200F',
    success: '#F0B27A',
    danger: '#FF5C39',
    warning: '#FFB347',
  },
  dark: {
    background: '#05070F',
    surface: '#0D1220',
    surfaceAlt: '#151B2E',
    text: '#EAF2FF',
    textMuted: '#7E8BB0',
    primary: '#39D6FF',
    accent: '#B48BFF',
    north: '#FF5C6C',
    border: '#1B2440',
    success: '#34E28C',
    danger: '#FF3B5C',
    warning: '#FFB020',
  },
  light: {
    background: '#F2F5FB',
    surface: '#FFFFFF',
    surfaceAlt: '#E8EDF7',
    text: '#1A2233',
    textMuted: '#6B7690',
    primary: '#00838F',
    accent: '#F9A825',
    north: '#D32F2F',
    border: '#DDE5F2',
    success: '#2E7D32',
    danger: '#C62828',
    warning: '#EF6C00',
  },
  minimal: {
    background: '#000000',
    surface: '#101010',
    surfaceAlt: '#1B1B1B',
    text: '#FFFFFF',
    textMuted: '#6E6E6E',
    primary: '#CFCFCF',
    accent: '#9E9E9E',
    north: '#FFFFFF',
    border: '#262626',
    success: '#DFDFDF',
    danger: '#DFDFDF',
    warning: '#9E9E9E',
  },
  adventure: {
    background: '#0E1F0C',
    surface: '#15281A',
    surfaceAlt: '#1D3422',
    text: '#F3F0DE',
    textMuted: '#93A28F',
    primary: '#7BC66E',
    accent: '#F2A33C',
    north: '#FF5B45',
    border: '#2A402B',
    success: '#8FD14F',
    danger: '#E5484D',
    warning: '#F2A33C',
  },
  neon: {
    background: '#03040B',
    surface: '#0A0D22',
    surfaceAlt: '#131840',
    text: '#EAF6FF',
    textMuted: '#7E8BC4',
    primary: '#00E5FF',
    accent: '#FF3DA9',
    north: '#FF4D6D',
    border: '#1F2450',
    success: '#00E98A',
    danger: '#FF1E4F',
    warning: '#FFB300',
  },
  // "Sol forte": contraste máximo para ler o ecrã com o sol em cima. Branco e
  // preto puros (21:1), bordas quase pretas para o conteúdo não se dissolver
  // no branco e cores saturadas escuras o bastante para passarem 4.5:1 sobre
  // branco — nada de cinzentos nem transparências, que é o que desaparece
  // primeiro debaixo do sol.
  sun: {
    background: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceAlt: '#E6E6E6',
    text: '#000000',
    textMuted: '#333333',
    primary: '#002DB3',
    accent: '#006B3C',
    north: '#D40000',
    border: '#1A1A1A',
    success: '#006B3C',
    danger: '#C40000',
    warning: '#8A5A00',
  },
  hyperglass: {
    background: '#08111F',
    surface: '#101B2E',
    surfaceAlt: '#17263D',
    text: '#F4F8FF',
    textMuted: '#97AACA',
    primary: '#5BE7FF',
    accent: '#A78BFA',
    north: '#FF5C7A',
    border: '#243B5E',
    success: '#34D399',
    danger: '#FF5C7A',
    warning: '#FBBF24',
  },
};

export const THEME_OPTIONS: { key: ThemeName; label: string }[] = [
  { key: 'space', label: 'Espacial' },
  { key: 'dark', label: 'Escuro' },
  { key: 'light', label: 'Claro' },
  { key: 'sun', label: 'Sol forte' },
  { key: 'minimal', label: 'Minimalista' },
  { key: 'adventure', label: 'Aventura' },
  { key: 'neon', label: 'Neon' },
  { key: 'night', label: 'Noturno' },
  { key: 'hyperglass', label: 'HyperGlass' },
];
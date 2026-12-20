import AsyncStorage from '@react-native-async-storage/async-storage';

import { logError } from './appError';
import { readJsonValidated, type Validator } from './safeStorage';
import type { TrackPoint, TrackPoi } from './trackService';

/**
 * Rascunho da gravação de trilha em andamento (ideia #114).
 *
 * A trilha só é gravada no `stop` — se o app morrer a meio (memória, o
 * usuário forçar-parar, a bateria), tudo o que foi percorrido fica só na
 * memória do `TrackView` e perde-se. Este rascunho é a cópia de segurança:
 * a gravação escreve aqui de vez em quando (não a cada ponto, para não
 * reescrever o JSON da trilha inteira a cada fix), e o `TrackView` pergunta
 * se quer retomar quando abre com um rascunho por recuperar.
 *
 * O rascunho é descartável de propósito: corromper, apagar ou não recuperar
 * não perde nada que já tenha sido salvo — a trilha completa só existe no
 * `trackService` depois do `stop`.
 */
const STORAGE_KEY = '@bussola/trackDraft';

export type TrackDraft = {
  /** Epoch ms do primeiro ponto — o `startedAt` da trilha que virá. */
  startedAt: number;
  points: TrackPoint[];
  pois: TrackPoi[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isNumero = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * O rascunho é validado de forma estrita: não há "lista que sobrevive" aqui
 * — um rascunho meio corrompido vale menos do que nenhum, porque retomar de
 * metade é pior do que recomeçar.
 */
const validateDraft: Validator<TrackDraft | null> = value => {
  if (!isRecord(value)) return null;
  if (!isNumero(value.startedAt)) return null;
  if (!Array.isArray(value.points)) return null;
  for (const ponto of value.points) {
    if (!isRecord(ponto)) return null;
    if (!isNumero(ponto.lat) || !isNumero(ponto.lon)) return null;
    if (!isNumero(ponto.ts)) return null;
  }
  if (!Array.isArray(value.pois)) return null;
  return value as TrackDraft;
};

/** O rascunho por recuperar, ou `null` se não há (ou está corrompido). */
export const loadDraft = async (): Promise<TrackDraft | null> =>
  readJsonValidated(STORAGE_KEY, validateDraft, null);

/**
 * Grava o rascunho. Falhar aqui não pode travar a gravação — o rascunho é
 * extra, e a trilha continua a viver na memória até ao `stop`.
 */
export const saveDraft = async (draft: TrackDraft): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch (error) {
    logError('trackDraft.save', error);
  }
};

/** Esquece o rascunho (trilha salva, descartada, ou retomada e perdida). */
export const clearDraft = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    logError('trackDraft.clear', error);
  }
};
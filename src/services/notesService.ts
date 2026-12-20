import { noteDeleted } from './syncTombstones';
import { readJsonValidated, updateJson, type Validator } from './safeStorage';

export type FieldNote = {
  id: string;
  text: string;
  lat: number;
  lon: number;
  alt: number | null;
  at: number;
  photoPath: string | null;
  /**
   * Referência da foto na nuvem (ideia #113): o `id` da linha em `photos` que
   * guarda os bytes. `null`/ausente = a foto ainda não subiu (ou não há). É
   * isto que viaja na nuvem; o `photoPath` acima é local e não sincroniza.
   */
  photoRef?: string | null;
  heading: number | null;
  cloudSynced: boolean;
};

const STORAGE_KEY = '@bussola/fieldNotes';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * Uma anotação só entra na lista se for uma anotação (ideia #114): id e texto
 * texto, coordenadas números finitos. Os campos que uma geração antiga não
 * conhecia (`heading`, `photoPath`, `cloudSynced`) podem faltar — o ecrã já
 * os tolera como ausentes.
 */
const validateNote = (value: unknown): FieldNote | null => {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || value.id.length === 0) return null;
  if (typeof value.text !== 'string') return null;
  if (typeof value.lat !== 'number' || !Number.isFinite(value.lat)) return null;
  if (typeof value.lon !== 'number' || !Number.isFinite(value.lon)) return null;
  return value as FieldNote;
};

/** A lista sobrevive a um item corrompido: o que não bate é descartado. */
const validateNoteList: Validator<FieldNote[]> = value => {
  if (!Array.isArray(value)) return null;
  const out: FieldNote[] = [];
  for (const item of value) {
    const note = validateNote(item);
    if (note) out.push(note);
  }
  return out;
};

export const loadNotes = async (): Promise<FieldNote[]> =>
  readJsonValidated(STORAGE_KEY, validateNoteList, []);

export const saveNote = async (note: FieldNote) => {
  const next = await updateJson(
    STORAGE_KEY,
    validateNoteList,
    [],
    list => [note, ...list],
  );
  return next;
};

export const deleteNote = async (id: string) => {
  const next = await updateJson(
    STORAGE_KEY,
    validateNoteList,
    [],
    list => list.filter(n => n.id !== id),
  );
  // Lápide para o sync apagar a linha na nuvem (ideia #18).
  await noteDeleted('notes', id);
  return next;
};

export const replaceNotes = async (list: FieldNote[]) =>
  updateJson(STORAGE_KEY, validateNoteList, [], () => list);

export const markSynced = async (id: string): Promise<FieldNote[]> => {
  const next = await updateJson(
    STORAGE_KEY,
    validateNoteList,
    [],
    list => list.map(n => (n.id === id ? { ...n, cloudSynced: true } : n)),
  );
  return next;
};

export const createNoteId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
import { NativeModules, Platform } from 'react-native';

import { fetchPhotos, pushPhotos } from './cloud';
import { logError } from './appError';
import type { FieldNote } from './notesService';

/**
 * Fotos das notas na nuvem (ideia #113).
 *
 * O que sincronizava era o CAMINHO local da foto (`photoPath`), não os bytes:
 * num aparelho novo o caminho não existe e a foto desaparecia. Este módulo
 * fecha o ciclo com a tabela `photos`:
 *
 *   - **Sobe** a foto quando há um ficheiro local e a nota ainda não tem
 *     `photoRef` (a referência na nuvem). O `id` da linha em `photos` é o
 *     `id` da própria nota — um por nota, sem tabela de pontes.
 *   - **Desce** a foto quando há `photoRef` mas o ficheiro local falta
 *     (`photoPath` nulo ou velho — é o caso do restauro noutro aparelho).
 *     Grava-a em `filesDir/photos` e Actualiza o `photoPath`.
 *
 * `photoPath` é local e deixa de sincronizar; o que viaja é o `photoRef`. Por
 * isso um download não obriga a push (não muda o payload), e um upload sim
 * (acrescenta o `photoRef` à nota) — é isso que `toPush` devolve.
 *
 * É best-effort: uma foto que não sobe ou não desce não parti o sync das
 * notas. O `logError` fica o rasto; o ecrã mostra a foto local que existir.
 */

type PhotoNative = {
  readPhoto?: (path: string) => Promise<string>;
  writePhoto?: (name: string, base64: string) => Promise<string>;
  photoExists?: (path: string) => Promise<boolean>;
};

/** O módulo nativo, lido a cada uso para ser substituível nos testes. */
const photoModule = (): PhotoNative | null => {
  if (Platform.OS !== 'android') return null;
  const m = (NativeModules as { Photo?: PhotoNative }).Photo;
  return m && typeof m.readPhoto === 'function' ? m : null;
};

/** A foto local existe? Barato: não lê bytes, só pergunta ao sistema. */
const localPhotoExists = async (
  path: string | null | undefined,
): Promise<boolean> => {
  if (!path) return false;
  const m = photoModule();
  if (!m?.photoExists) return false;
  try {
    return await m.photoExists(path);
  } catch {
    return false;
  }
};

const readPhotoBase64 = async (path: string): Promise<string | null> => {
  const m = photoModule();
  if (!m?.readPhoto) return null;
  try {
    return await m.readPhoto(path);
  } catch (error) {
    logError('photo.read', error);
    return null;
  }
};

const writePhotoLocal = async (
  name: string,
  base64: string,
): Promise<string | null> => {
  const m = photoModule();
  if (!m?.writePhoto) return null;
  try {
    return await m.writePhoto(name, base64);
  } catch (error) {
    logError('photo.write', error);
    return null;
  }
};

export type NotePhotoSync = {
  note: FieldNote;
  /** A foto subiu agora (a nota ganhou `photoRef` e tem de voltar à nuvem). */
  uploaded: boolean;
  /** A foto desceu agora (o `photoPath` local foi preenchido). */
  downloaded: boolean;
};

/**
 * Garante a foto de uma nota: sobe a que falta na nuvem e desce a que falta
 * no aparelho. Devolve a nota actualizada e o que aconteceu.
 */
export const syncNotePhoto = async (
  userId: string,
  note: FieldNote,
): Promise<NotePhotoSync> => {
  let current = note;
  let uploaded = false;
  let downloaded = false;

  // Sobe: há ficheiro local e a nuvem ainda não conhece a foto desta nota.
  if (
    !current.photoRef &&
    current.photoPath &&
    (await localPhotoExists(current.photoPath))
  ) {
    const base64 = await readPhotoBase64(current.photoPath);
    if (base64 && (await pushPhotos(userId, [{ id: current.id, data: base64 }]))) {
      current = { ...current, photoRef: current.id };
      uploaded = true;
    }
  }

  // Desce: a nuvem conhece a foto, mas neste aparelho o ficheiro falta.
  if (current.photoRef && !(await localPhotoExists(current.photoPath))) {
    const mapa = await fetchPhotos(userId, [current.photoRef]);
    const base64 = mapa[current.photoRef];
    if (base64) {
      const local = await writePhotoLocal(`${current.photoRef}.jpg`, base64);
      if (local) {
        current = { ...current, photoPath: local };
        downloaded = true;
      }
    }
  }

  return { note: current, uploaded, downloaded };
};

export type NotesPhotoSyncResult = {
  notes: FieldNote[];
  /** Houve alguma foto a mais ou a menos? */
  changed: boolean;
  /** As notas cujo `photoRef` mudou e têm de voltar à nuvem. */
  toPush: FieldNote[];
};

/**
 * Sincroniza as fotos de uma lista de notas. Nota sem foto (`photoPath` e
 * `photoRef` ausentes) é um no-op barato — o ciclo corre só sobre as que têm
 * algo para fazer.
 */
export const syncNotesPhotos = async (
  userId: string,
  notes: FieldNote[],
): Promise<NotesPhotoSyncResult> => {
  const out: FieldNote[] = [];
  const toPush: FieldNote[] = [];
  let changed = false;
  for (const note of notes) {
    if (!note.photoPath && !note.photoRef) {
      out.push(note);
      continue;
    }
    const r = await syncNotePhoto(userId, note);
    out.push(r.note);
    if (r.uploaded || r.downloaded) changed = true;
    if (r.uploaded) toPush.push(r.note);
  }
  return { notes: out, changed, toPush };
};
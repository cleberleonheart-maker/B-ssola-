import { NativeModules, Platform } from 'react-native';

import {
  syncNotePhoto,
  syncNotesPhotos,
} from '../src/services/photoSyncService';
import { pushPhotos, fetchPhotos } from '../src/services/cloud';
import type { FieldNote } from '../src/services/notesService';

/**
 * Fotos das notas na nuvem (ideia #113).
 *
 * O que se prova aqui é a decisão, não o bytes: a foto sobe quando há ficheiro
 * local e a nuvem ainda não a conhece, desce quando há `photoRef` e o
 * ficheiro falta, e uma falha da nuvem nunca rebenta nem marca como feito o
 * que não foi. O nativo e a nuvem são mocks — o Kotlin corre no aparelho e o
 * Supabase no CI.
 */

jest.mock('../src/services/cloud', () => ({
  pushPhotos: jest.fn(),
  fetchPhotos: jest.fn(),
}));

const mockPush = pushPhotos as jest.Mock;
const mockFetch = fetchPhotos as jest.Mock;

type PhotoNative = {
  readPhoto: jest.Mock;
  writePhoto: jest.Mock;
  photoExists: jest.Mock;
};

const setupPhoto = (): PhotoNative => {
  const native: PhotoNative = {
    readPhoto: jest.fn().mockResolvedValue('Zm90bw=='),
    writePhoto: jest.fn().mockResolvedValue('file:///data/photos/x.jpg'),
    photoExists: jest.fn().mockResolvedValue(false),
  };
  (NativeModules as Record<string, unknown>).Photo = native;
  return native;
};

const nota = (over: Partial<FieldNote> = {}): FieldNote => ({
  id: 'n1',
  text: 'Pedra',
  lat: 41.15,
  lon: -8.61,
  alt: null,
  at: 1,
  photoPath: null,
  photoRef: null,
  heading: null,
  cloudSynced: false,
  ...over,
});

describe('photoSyncService', () => {
  let native: PhotoNative;

  beforeAll(() => {
    // O módulo nativo de fotos só existe no Android; o jest-preset corre em iOS.
    Object.defineProperty(Platform, 'OS', {
      value: 'android',
      configurable: true,
      writable: true,
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    native = setupPhoto();
  });

  afterEach(() => {
    delete (NativeModules as Record<string, unknown>).Photo;
  });

  it('sobe a foto local quando a nota ainda não tem photoRef', async () => {
    native.photoExists.mockResolvedValue(true);
    mockPush.mockResolvedValue(true);

    const r = await syncNotePhoto('u1', nota({ photoPath: 'file:///foto.jpg' }));

    expect(native.readPhoto).toHaveBeenCalledWith('file:///foto.jpg');
    expect(mockPush).toHaveBeenCalledWith('u1', [
      { id: 'n1', data: 'Zm90bw==' },
    ]);
    expect(r.note.photoRef).toBe('n1');
    expect(r.uploaded).toBe(true);
    expect(r.downloaded).toBe(false);
  });

  it('não sobe nada quando a foto local não existe', async () => {
    native.photoExists.mockResolvedValue(false);

    const r = await syncNotePhoto('u1', nota({ photoPath: 'file:///sumiu.jpg' }));

    expect(mockPush).not.toHaveBeenCalled();
    expect(r.note.photoRef).toBeNull();
    expect(r.uploaded).toBe(false);
  });

  it('não ressobe o que já tem photoRef', async () => {
    native.photoExists.mockResolvedValue(true);

    const r = await syncNotePhoto(
      'u1',
      nota({ photoPath: 'file:///foto.jpg', photoRef: 'n1' }),
    );

    expect(mockPush).not.toHaveBeenCalled();
    expect(r.uploaded).toBe(false);
  });

  it('descarrega a foto quando há photoRef e o ficheiro local falta', async () => {
    native.photoExists.mockResolvedValue(false);
    native.writePhoto.mockResolvedValue('file:///novo.jpg');
    mockFetch.mockResolvedValue({ n1: 'Zm90bw==' });

    const r = await syncNotePhoto('u1', nota({ photoPath: null, photoRef: 'n1' }));

    expect(mockFetch).toHaveBeenCalledWith('u1', ['n1']);
    expect(native.writePhoto).toHaveBeenCalledWith('n1.jpg', 'Zm90bw==');
    expect(r.note.photoPath).toBe('file:///novo.jpg');
    expect(r.downloaded).toBe(true);
    expect(r.uploaded).toBe(false);
  });

  it('não descarrega quando a foto local já existe', async () => {
    native.photoExists.mockResolvedValue(true);

    const r = await syncNotePhoto(
      'u1',
      nota({ photoPath: 'file:///foto.jpg', photoRef: 'n1' }),
    );

    expect(mockFetch).not.toHaveBeenCalled();
    expect(r.downloaded).toBe(false);
  });

  it('nota sem foto é um no-op', async () => {
    const r = await syncNotePhoto('u1', nota());

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(r.uploaded).toBe(false);
    expect(r.downloaded).toBe(false);
  });

  it('falha da nuvem não rebenta: a nota fica como estava', async () => {
    native.photoExists.mockResolvedValue(true);
    mockPush.mockResolvedValue(false);

    const r = await syncNotePhoto('u1', nota({ photoPath: 'file:///foto.jpg' }));

    expect(r.note.photoRef).toBeNull();
    expect(r.uploaded).toBe(false);
  });

  it('syncNotesPhotos agrega: toPush só com upload, download preenche photoPath', async () => {
    native.photoExists.mockImplementation(
      async (path: string) => path === 'file:///local1.jpg',
    );
    mockPush.mockResolvedValue(true);
    mockFetch.mockResolvedValue({ n2: 'Zm90bw==' });
    native.writePhoto.mockResolvedValue('file:///novo2.jpg');

    const r = await syncNotesPhotos('u1', [
      nota({ id: 'n1', photoPath: 'file:///local1.jpg' }),
      nota({ id: 'n2', photoPath: null, photoRef: 'n2' }),
      nota({ id: 'n3' }),
    ]);

    expect(r.changed).toBe(true);
    expect(r.toPush.map(n => n.id)).toEqual(['n1']);
    expect(r.notes.find(n => n.id === 'n1')?.photoRef).toBe('n1');
    expect(r.notes.find(n => n.id === 'n2')?.photoPath).toBe('file:///novo2.jpg');
    expect(r.notes.find(n => n.id === 'n3')?.photoRef).toBeNull();
  });

  it('sem módulo nativo (iOS ou falta do Photo) não faz nada e não rebenta', async () => {
    delete (NativeModules as Record<string, unknown>).Photo;

    const r = await syncNotePhoto('u1', nota({ photoPath: 'file:///foto.jpg' }));

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(r.uploaded).toBe(false);
    expect(r.downloaded).toBe(false);
  });
});
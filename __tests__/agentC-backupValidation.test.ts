import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  applyBackup,
  BACKUP_FILE_VERSION,
  buildBackup,
  inspectBackup,
} from '../src/services/backupService';
import {
  loadNotes,
  saveNote,
  type FieldNote,
} from '../src/services/notesService';
import {
  loadTracks,
  saveTrack,
  type RecordedTrack,
} from '../src/services/trackService';
import {
  loadWaypoints,
  saveWaypoint,
  type Waypoint,
} from '../src/services/waypointsService';

const envelope = (data: unknown) =>
  JSON.stringify({
    app: 'bussola',
    fileVersion: BACKUP_FILE_VERSION,
    exportedAt: '2026-11-30T10:00:00.000Z',
    data,
  });

const wp = (id: string): Waypoint => ({
  id,
  name: 'Marco',
  latitude: 1,
  longitude: 2,
  altitude: null,
  createdAt: 1,
});

const track = (id: string): RecordedTrack => ({
  id,
  name: 'Ida',
  startedAt: 1,
  endedAt: 2,
  points: [{ lat: 1, lon: 2, alt: null, ts: 1 }],
  pois: [],
  distance: 0,
  eleGain: 0,
  eleLoss: 0,
  maxAlt: null,
  minAlt: null,
  maxSpeedKmh: 0,
});

const note = (id: string): FieldNote => ({
  id,
  text: 'Pedra',
  lat: 1,
  lon: 2,
  alt: null,
  at: 1,
  photoPath: null,
  heading: null,
  cloudSynced: false,
});

describe('agentC — validação do conteúdo do backup', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('recusa trilha sem points com detalhe do item', async () => {
    const raw = envelope({ tracks: [{ id: 't1', name: 'Quebrada' }] });

    expect(inspectBackup(raw)).toEqual({
      ok: false,
      error: 'invalid',
      detail: expect.stringContaining('tracks[0].points'),
    });
    await expect(applyBackup(raw)).resolves.toEqual({
      ok: false,
      error: 'invalid',
      detail: expect.stringContaining('tracks[0].points'),
    });
    expect(await loadTracks()).toEqual([]);
  });

  it('recusa cada ponto com coordenadas ou tempo inválidos', async () => {
    const comLatTexto = envelope({
      tracks: [{ id: 't1', name: 'Ida', points: [{ lat: '1', lon: 2, ts: 1 }] }],
    });
    const semTs = envelope({
      tracks: [{ id: 't1', name: 'Ida', points: [{ lat: 1, lon: 2 }] }],
    });

    expect(inspectBackup(comLatTexto)).toEqual({
      ok: false,
      error: 'invalid',
      detail: expect.stringContaining('tracks[0].points[0]'),
    });
    expect(inspectBackup(semTs)).toEqual({
      ok: false,
      error: 'invalid',
      detail: expect.stringContaining('tracks[0].points[0].ts'),
    });
  });

  it('valida os poi de cada trilha quando presentes', async () => {
    const raw = envelope({
      tracks: [
        {
          id: 't1',
          name: 'Ida',
          points: [],
          pois: [{ id: 'p1', lat: 1, lon: 2, ts: 'agora', note: 'poi' }],
        },
      ],
    });

    expect(inspectBackup(raw)).toEqual({
      ok: false,
      error: 'invalid',
      detail: expect.stringContaining('tracks[0].pois[0].ts'),
    });
  });

  it('recusa waypoint sem coordenadas utilizáveis', async () => {
    const raw = envelope({
      waypoints: [{ id: 'w1', name: 'Sem ponto', altitude: null }],
    });

    await expect(applyBackup(raw)).resolves.toEqual({
      ok: false,
      error: 'invalid',
      detail: expect.stringContaining('waypoints[0]'),
    });
    expect(await loadWaypoints()).toEqual([]);
  });

  it('recusa nota com latitude inválida', async () => {
    const raw = envelope({
      notes: [{ id: 'n1', text: 'Pedra', lat: 'norte', lon: 2 }],
    });

    expect(inspectBackup(raw)).toEqual({
      ok: false,
      error: 'invalid',
      detail: expect.stringContaining('notes[0]'),
    });
  });

  it('recusa coleção que não é lista, com o nome da coleção', async () => {
    const raw = envelope({ waypoints: { id: 'w1' } });

    expect(inspectBackup(raw)).toEqual({
      ok: false,
      error: 'invalid',
      detail: expect.stringContaining('waypoints'),
    });
  });

  it('aceita waypoints antigos com lat/lon e trilhas sem poi', async () => {
    const raw = envelope({
      waypoints: [{ id: 'w1', name: 'Marco', lat: 1, lon: 2, createdAt: 1 }],
      tracks: [{ id: 't1', name: 'Ida', points: [] }],
      notes: [{ id: 'n1', text: 'Pedra', lat: 1, lon: 2, at: 1 }],
    });

    expect(inspectBackup(raw).ok).toBe(true);
    await expect(applyBackup(raw)).resolves.toEqual({ ok: true });
    expect((await loadWaypoints())[0].name).toBe('Marco');
    expect(await loadTracks()).toHaveLength(1);
    expect((await loadNotes())[0].text).toBe('Pedra');
  });

  it('o que buildBackup exporta continua a ser aceito depois de gravar dados', async () => {
    await saveWaypoint(wp('w1'));
    await saveTrack(track('t1'));
    await saveNote(note('n1'));

    const raw = await buildBackup();

    expect(inspectBackup(raw).ok).toBe(true);
    await expect(applyBackup(raw)).resolves.toEqual({ ok: true });
    expect(await loadWaypoints()).toHaveLength(1);
    expect(await loadTracks()).toHaveLength(1);
    expect(await loadNotes()).toHaveLength(1);
  });
});

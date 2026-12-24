import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, Platform } from 'react-native';

import {
  BACKGROUND_PERMISSIONS,
  clearLocalPrivacyData,
  collectPrivacySnapshot,
} from '../src/services/privacyService';
import { saveWaypoint, loadWaypoints, type Waypoint } from '../src/services/waypointsService';
import { saveNote, loadNotes, type FieldNote } from '../src/services/notesService';
import { saveTrack, loadTracks, type RecordedTrack } from '../src/services/trackService';
import { appendWhereabouts, loadWhereabouts } from '../src/services/whereaboutsService';
import { clearLastLocation, setLastLocation } from '../src/services/lastLocation';

/**
 * Central de privacidade (ideia #139).
 *
 * O que se testa aqui é o contrato do ecrã: o retrato conta o que está no
 * aparelho, a limpeza apaga os dados de localização e actividade sem deixar
 * coleções pela meio, e uma falha no módulo nativo de fotos não impede a
 * limpeza do resto nem faz o ecrã dizer "tudo limpo" quando não foi.
 */

const waypoint = (id: string): Waypoint => ({
  id,
  name: `Ponto ${id}`,
  latitude: 41.15,
  longitude: -8.61,
  altitude: null,
  createdAt: 1,
});

const note = (id: string, photoPath: string | null): FieldNote => ({
  id,
  text: `Nota ${id}`,
  lat: 41.15,
  lon: -8.61,
  alt: null,
  at: 1,
  photoPath,
  photoRef: null,
  heading: null,
  cloudSynced: false,
});

const track = (id: string, withPoiPhoto: boolean): RecordedTrack => ({
  id,
  name: `Trilha ${id}`,
  startedAt: 1,
  endedAt: 2,
  points: [{ lat: 41.15, lon: -8.61, alt: null, ts: 1 }],
  pois: [
    {
      id: `poi-${id}`,
      lat: 41.15,
      lon: -8.61,
      alt: null,
      ts: 1,
      note: 'POI',
      photoPath: withPoiPhoto ? 'file:///data/photos/poi.jpg' : null,
    },
  ],
  distance: 0,
  eleGain: 0,
  eleLoss: 0,
  maxAlt: null,
  minAlt: null,
  maxSpeedKmh: 0,
});

const setupNative = (clearPhotos: jest.Mock) => {
  (NativeModules as Record<string, unknown>).Photo = { clearPhotos };
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
};

beforeEach(async () => {
  await AsyncStorage.clear();
  clearLastLocation();
});

describe('collectPrivacySnapshot', () => {
  it('conta waypoints, trilhas, notas, fotos, posição e onde estive', async () => {
    await saveWaypoint(waypoint('w1'));
    await saveWaypoint(waypoint('w2'));
    await saveNote(note('n1', 'file:///data/photos/n1.jpg'));
    await saveNote(note('n2', null));
    await saveTrack(track('t1', true));
    await appendWhereabouts({
      id: 'wb1',
      lat: 41.15,
      lon: -8.61,
      ts: Date.now(),
    });
    setLastLocation(41.15, -8.61);

    const s = await collectPrivacySnapshot();
    expect(s.waypoints).toBe(2);
    expect(s.tracks).toBe(1);
    expect(s.notes).toBe(2);
    expect(s.photos).toBe(2); // 1 nota + 1 POI
    expect(s.position).toBe(true);
    expect(s.whereabouts).toBe(1);
  });
});

describe('clearLocalPrivacyData', () => {
  it('apaga as coleções locais e as fotos do aparelho', async () => {
    const clearPhotos = jest.fn().mockResolvedValue(2);
    setupNative(clearPhotos);

    await saveWaypoint(waypoint('w1'));
    await saveNote(note('n1', 'file:///data/photos/n1.jpg'));
    await saveTrack(track('t1', true));
    await appendWhereabouts({ id: 'wb1', lat: 41.15, lon: -8.61, ts: Date.now() });
    setLastLocation(41.15, -8.61);

    expect(await clearLocalPrivacyData()).toBe(true);
    expect(await loadWaypoints()).toEqual([]);
    expect(await loadNotes()).toEqual([]);
    expect(await loadTracks()).toEqual([]);
    expect(await loadWhereabouts()).toEqual([]);
    expect(clearPhotos).toHaveBeenCalledTimes(1);

    const s = await collectPrivacySnapshot();
    expect(s.position).toBe(false);
    expect(s.photos).toBe(0);
  });

  it('reporta limpeza incompleta se apagar fotos falhar, sem deixar de apagar o resto', async () => {
    const clearPhotos = jest.fn().mockRejectedValue(new Error('disco'));
    setupNative(clearPhotos);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await saveWaypoint(waypoint('w1'));
    expect(await clearLocalPrivacyData()).toBe(false);
    expect(await loadWaypoints()).toEqual([]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('inventário de permissões', () => {
  it('lista as permissões de segundo plano com chaves de tradução', () => {
    expect(BACKGROUND_PERMISSIONS.length).toBeGreaterThan(0);
    BACKGROUND_PERMISSIONS.forEach(p => {
      expect(p.labelKey).toMatch(/^privacy_perm_/);
      expect(p.descKey).toMatch(/^privacy_perm_/);
    });
  });
});

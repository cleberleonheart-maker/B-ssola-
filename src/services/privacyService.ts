import { NativeModules, Platform } from 'react-native';

import { clearAlertsCache } from './alertsCache';
import { logError } from './appError';
import { clearEmfSurvey } from './emfSurveyService';
import { clearLastLocation, getLastLocation } from './lastLocation';
import { loadNotes, replaceNotes } from './notesService';
import { clearPressureHistory } from './pressureHistoryService';
import { clearSensorLog } from './sensorLogService';
import { clearDraft } from './trackDraftService';
import { loadTracks, replaceTracks } from './trackService';
import { loadWaypoints, replaceWaypoints } from './waypointsService';
import { clearWhereabouts, loadWhereabouts } from './whereaboutsService';

/**
 * Central de privacidade (ideia #139).
 *
 * A informação estava espalhada por várias telas e não havia um sítio único
 * que respondesse "o que é que esta app guarda sobre mim?" e "o que é que
 * posso apagar agora?". Este módulo junta as duas respostas:
 *
 *   - **Retrato**: contagens do que vive no aparelho (waypoints, trilhas,
 *     notas, fotos, última posição, "onde estive"), lidas pelos serviços que
 *     já validam o armazenamento. Uma falha de leitura não impede o resto.
 *   - **Limpeza local**: apaga os dados de localização e actividade guardados
 *     no aparelho, incluindo os ficheiros de foto em `filesDir/photos`, sem
 *     tocar nas preferências, no PIN, na conta nem na nuvem. Para apagar a
 *     conta e os dados na nuvem há o botão próprio em Conta (#101).
 */

export type PrivacySnapshot = {
  waypoints: number;
  tracks: number;
  notes: number;
  /** Notas e POIs de trilha que guardam foto (local ou referência na nuvem). */
  photos: number;
  /** Há uma última posição guardada. */
  position: boolean;
  /** Pontos do histórico "onde estive". */
  whereabouts: number;
};

export type BackgroundPermission = {
  icon: string;
  labelKey: string;
  descKey: string;
};

/**
 * O que a app pode usar quando não está ao primeiro plano. A lista é fixa e
 * honesta: não é um pedido de permissão, é o inventário do que já pode correr.
 */
export const BACKGROUND_PERMISSIONS: BackgroundPermission[] = [
  {
    icon: '📍',
    labelKey: 'privacy_perm_location',
    descKey: 'privacy_perm_location_desc',
  },
  {
    icon: '🔔',
    labelKey: 'privacy_perm_notifications',
    descKey: 'privacy_perm_notifications_desc',
  },
  {
    icon: '📷',
    labelKey: 'privacy_perm_camera',
    descKey: 'privacy_perm_camera_desc',
  },
  {
    icon: '🎙️',
    labelKey: 'privacy_perm_mic',
    descKey: 'privacy_perm_mic_desc',
  },
];

type PhotoNative = {
  clearPhotos?: () => Promise<number>;
};

const nativePhotoModule = (): PhotoNative | null => {
  if (Platform.OS !== 'android') return null;
  const m = (NativeModules as { Photo?: PhotoNative }).Photo;
  return m && typeof m.clearPhotos === 'function' ? m : null;
};

/**
 * Apaga os bytes das fotos em `filesDir/photos`. A falha é registada **e
 * relançada**: `clearLocalPrivacyData` precisa dela para não dizer "tudo
 * limpo" quando as fotos sobreviveram. Os outros passos correm na mesma —
 * o `Promise.allSettled` de quem chama é que faz o melhor esforço.
 */
export const clearLocalPhotos = async (): Promise<void> => {
  const m = nativePhotoModule();
  if (!m?.clearPhotos) return;
  try {
    await m.clearPhotos();
  } catch (error) {
    logError('privacy.photos', error);
    throw error;
  }
};

/** Lê uma coleção, registando a falha sem impedir as outras contagens. */
const countOrEmpty = async <T>(
  scope: string,
  load: () => Promise<T[]>,
): Promise<T[]> => {
  try {
    return await load();
  } catch (error) {
    logError(scope, error);
    return [];
  }
};

/** O retrato do que está guardado no aparelho neste momento. */
export const collectPrivacySnapshot = async (): Promise<PrivacySnapshot> => {
  const [waypoints, tracks, notes, whereabouts] = await Promise.all([
    countOrEmpty('privacy.waypoints', loadWaypoints),
    countOrEmpty('privacy.tracks', loadTracks),
    countOrEmpty('privacy.notes', loadNotes),
    countOrEmpty('privacy.whereabouts', loadWhereabouts),
  ]);

  const poiPhotos = tracks.reduce(
    (total, track) =>
      total + track.pois.filter(poi => !!poi.photoPath).length,
    0,
  );
  const notePhotos = notes.filter(note => !!note.photoPath || !!note.photoRef)
    .length;

  return {
    waypoints: waypoints.length,
    tracks: tracks.length,
    notes: notes.length,
    photos: notePhotos + poiPhotos,
    position: getLastLocation() !== null,
    whereabouts: whereabouts.length,
  };
};

/**
 * Apaga os dados locais de localização e actividade. Devolve `false` se
 * alguma limpeza falhou (os restantes passos ainda correm), para o ecrã não
 * dizer "tudo limpo" quando não foi.
 */
export const clearLocalPrivacyData = async (): Promise<boolean> => {
  const results = await Promise.allSettled([
    replaceWaypoints([]),
    replaceTracks([]),
    replaceNotes([]),
    clearDraft(),
    clearWhereabouts(),
    clearAlertsCache(),
    clearEmfSurvey(),
    clearLocalPhotos(),
  ]);

  clearLastLocation();
  clearSensorLog();
  clearPressureHistory();

  let ok = true;
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      ok = false;
      logError(`privacy.clear.${index}`, result.reason);
    }
  });
  return ok;
};

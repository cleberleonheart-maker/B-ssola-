import {
  deleteCloudRecords,
  ensureCloudUser,
  fetchCloudNotes,
  fetchCloudTracks,
  fetchCloudWaypoints,
  pushNotes,
  pushTracks,
  pushWaypoints,
  type CloudRecord,
} from './cloud';
import {
  clearDeletedIds,
  loadDeletedIds,
  type SyncCollection,
} from './syncTombstones';
import {
  loadWaypoints,
  replaceWaypoints,
  type Waypoint,
} from './waypointsService';
import { loadNotes, replaceNotes, type FieldNote } from './notesService';
import {
  loadTracks,
  replaceTracks,
  type RecordedTrack,
  type TrackPoint,
  type TrackPoi,
} from './trackService';
import { syncNotesPhotos } from './photoSyncService';
import { normalizeFence } from '../utils/geofence';
import { normalizeGroupName } from '../utils/waypointGroups';

/**
 * Sincronização de dados com a nuvem (ideia #18).
 *
 * O que existia até aqui: escrita sem leitura. `pushNotes` e `pushTracks` eram
 * chamados por botões à mão, e `fetchCloudNotes`/`fetchCloudTracks` não tinham
 * nenhum chamador — de um telemóvel para o outro, só a memória da assistente
 * viajava. E os waypoints não falavam com a nuvem de modo nenhum: mudar de
 * aparelho perdia-os por completo.
 *
 * Este módulo fecha isso com um ciclo pull → merge → push, que é o mesmo em
 * três coleções (pontos, anotações, trilhas):
 *
 *   1. lê o local e o da nuvem (uma só conta anónima, a de `ensureCloudUser`);
 *   2. junta por `id` — os itens que só existem na nuvem entram (é o que
 *      recupera um aparelho novo), e quando os dois lados mudaram desde a última
 *      sincronização o vencedor é determinístico e o empate é devolvido em
 *      `conflicts`;
 *   3. grava o resultado localmente e sobe só o que mudou (comparação do
 *      payload) — um arranque sem novidades não empurra trilhas inteiras de
 *      novo;
 *   4. apaga na nuvem os itens com lápide local (ver `syncTombstones`).
 *
 * O `upsert` é idempotente e o merge nunca remove linhas, portanto uma falha de
 * rede a meio não parte nada: o pior que acontece é o arranque seguinte
 * repetir. Isso é o "aviso de offline" do #18 — o painel de Configurações lê o
 * resultado por `cloudSyncStatus` em vez de prometer que correu.
 *
 * Limitação conhecida: o "Substituir" de um backup (`applyBackup`) troca as
 * listas sem gravar lápides, e o sync seguinte volta a juntar o que estava na
 * nuvem. Substituir por engano continua a recuperar-se com "Mesclar"; apagar
 * item a item propaga normalmente.
 */

export type SyncState = 'ok' | 'offline' | 'fail';

/** O que o `cloud.ts` devolve por linha: o `id` da chave e o payload em `data`. */
type CloudRecordLite = { id: string; data: unknown; updatedAt: string | null };

export type SyncConflict = {
  collection: SyncCollection;
  id: string;
  updatedAt: string | null;
  winner: 'local' | 'remote';
};

export type CloudSyncResult = {
  waypoints: Waypoint[];
  notes: FieldNote[];
  tracks: RecordedTrack[];
  state: SyncState;
  conflicts: SyncConflict[];
};

type SeenItem = { updatedAt: string | null; payload: string };
type SeenMap = Partial<Record<SyncCollection, Record<string, SeenItem>>>;

let lastSync: { at: number; state: SyncState; conflicts: SyncConflict[] } | null =
  null;
const seen: SeenMap = {};

/** Estado do último sync, para o painel de Configurações (ideia #99). */
export const cloudSyncStatus = (): {
  at: number;
  state: SyncState;
  conflicts: SyncConflict[];
} | null => lastSync;

/**
 * Junta duas listas por `id` sem olhar para timestamps.
 *
 * É o mesmo desenho do `mergeById` do backup (#70), mas com o vencedor ao
 * contrário: ali quem restaura quer o que trouxe; aqui o item local é o estado
 * que a pessoa tem à frente. A ordem do local preserva-se; os itens só da nuvem
 * entram no fim. A resolução de conflitos usa `mergeCloudItemsWithConflicts`.
 */
export const mergeCloudItems = <T extends { id: string }>(
  local: T[],
  remote: T[],
): T[] => {
  const byId = new Map<string, T>();
  for (const item of local) byId.set(item.id, item);
  for (const item of remote) if (!byId.has(item.id)) byId.set(item.id, item);
  return [...byId.values()];
};

export const mergeCloudItemsWithConflicts = <T extends { id: string }>(args: {
  collection: SyncCollection;
  local: T[];
  remote: T[];
  remoteRecords: CloudRecordLite[];
  previous: Record<string, SeenItem>;
  encode: (item: T) => unknown;
  onConflict: (conflict: SyncConflict) => void;
}): T[] => {
  const merged = mergeCloudItems(args.local, args.remote);
  for (const item of args.local) {
    const record = args.remoteRecords.find(r => r.id === item.id);
    if (!record) continue;
    const anterior = args.previous[item.id];
    if (!anterior) continue;
    const payloadLocal = JSON.stringify(args.encode(item));
    const payloadRemoto = JSON.stringify(record.data);
    if (payloadLocal === payloadRemoto) continue;
    const localMudou = payloadLocal !== anterior.payload;
    const remotoMudou =
      record.updatedAt !== anterior.updatedAt || payloadRemoto !== anterior.payload;
    if (!localMudou && !remotoMudou) continue;

    let winner: 'local' | 'remote';
    if (!localMudou) {
      winner = 'remote';
    } else if (!remotoMudou) {
      winner = 'local';
    } else if (record.updatedAt !== anterior.updatedAt) {
      winner = (record.updatedAt ?? '') > (anterior.updatedAt ?? '') ? 'remote' : 'local';
    } else {
      winner = payloadLocal > payloadRemoto ? 'local' : 'remote';
    }

    if (localMudou && remotoMudou) {
      args.onConflict({
        collection: args.collection,
        id: item.id,
        updatedAt: record.updatedAt,
        winner,
      });
    }
    if (winner === 'remote') {
      const remoto = args.remote.find(r => r.id === item.id);
      const indice = merged.findIndex(m => m.id === item.id);
      if (remoto && indice >= 0) merged[indice] = remoto;
    }
  }
  return merged;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const asNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const asString = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const decodeWaypoint = (record: CloudRecordLite): Waypoint | null => {
  const d = record.data;
  if (!isRecord(d)) return null;
  const latitude = asNumber(d.latitude);
  const longitude = asNumber(d.longitude);
  if (latitude === null || longitude === null) return null;
  return {
    id: record.id,
    name: asString(d.name),
    latitude,
    longitude,
    altitude: asNumber(d.altitude),
    createdAt: asNumber(d.createdAt) ?? 0,
    // Regras da cerca (ideia #137): vem normalizado, porque o payload é de
    // fora — um backup à mão ou um aparelho antigo podem trazer qualquer coisa.
    fence: normalizeFence(d.fence),
    // Grupo do ponto (ideia #131): mesmo tratamento — normaliza o que vier.
    group: normalizeGroupName(d.group),
  };
};

const encodeWaypoint = (wp: Waypoint): unknown => {
  // O fence só entra no payload quando tem algo: um `fence: null` fixo faria
  // todo ponto antigo (que sobeu sem o campo) parecer modificado em cada
  // sync, e o "sobe só o que mudou" virava "sobe tudo outra vez".
  const fence = normalizeFence(wp.fence);
  // Mesmo critério do fence (ideia #137): o grupo só entra no payload quando
  // tem valor — um `group: null` fixo faria todo ponto antigo parecer
  // modificado em cada sync.
  const group = normalizeGroupName(wp.group);
  const data: Record<string, unknown> = {
    name: wp.name,
    latitude: wp.latitude,
    longitude: wp.longitude,
    altitude: wp.altitude,
    createdAt: wp.createdAt,
  };
  if (fence) data.fence = fence;
  if (group) data.group = group;
  return data;
};

const decodeNote = (record: CloudRecordLite): FieldNote | null => {
  const d = record.data;
  if (!isRecord(d)) return null;
  const lat = asNumber(d.lat);
  const lon = asNumber(d.lon);
  if (lat === null || lon === null) return null;
  return {
    id: record.id,
    text: asString(d.text),
    lat,
    lon,
    alt: asNumber(d.alt),
    at: asNumber(d.at) ?? 0,
    // O photoPath é local (ideia #113): já não sincroniza — o caminho de um
    // aparelho não existe noutro. O que vem da nuvem é o photoRef, e o
    // photoSyncService é que materializa o ficheiro local a partir dele.
    photoPath: null,
    photoRef: typeof d.photoRef === 'string' ? d.photoRef : null,
    heading: asNumber(d.heading),
    // Veio da nuvem: já está sincronizada, mesmo que o sinal tenha vindo do
    // `push` de outro aparelho.
    cloudSynced: true,
  };
};

const encodeNote = (note: FieldNote): unknown => {
  const data: Record<string, unknown> = {
    text: note.text,
    lat: note.lat,
    lon: note.lon,
    alt: note.alt,
    at: note.at,
    heading: note.heading,
  };
  // O photoRef só entra quando há foto na nuvem: um `photoRef: null` fixo faria
  // toda nota sem foto parecer modificada em cada sync — o mesmo truque do
  // fence em `encodeWaypoint`.
  if (note.photoRef) data.photoRef = note.photoRef;
  return data;
};

const decodeTrack = (record: CloudRecordLite): RecordedTrack | null => {
  const d = record.data;
  if (!isRecord(d) || typeof d.name !== 'string' || !Array.isArray(d.points)) {
    return null;
  }
  return {
    id: record.id,
    name: d.name,
    startedAt: asNumber(d.startedAt) ?? 0,
    endedAt: asNumber(d.endedAt) ?? 0,
    points: d.points as TrackPoint[],
    // As trilhas antigas foram subidas sem POIs nem extremos (o botão do
    // `TrackView` mandava só o essencial). O que faltar entra a zero em vez de
    // deitar a trilha fora — o viewer e o mapa aguentam uma trilha sem POIs.
    pois: Array.isArray(d.pois) ? (d.pois as TrackPoi[]) : [],
    distance: asNumber(d.distance) ?? 0,
    eleGain: asNumber(d.eleGain) ?? 0,
    eleLoss: asNumber(d.eleLoss) ?? 0,
    maxAlt: asNumber(d.maxAlt),
    minAlt: asNumber(d.minAlt),
    maxSpeedKmh: asNumber(d.maxSpeedKmh) ?? 0,
  };
};

const encodeTrack = (track: RecordedTrack): unknown => ({
  name: track.name,
  startedAt: track.startedAt,
  endedAt: track.endedAt,
  points: track.points,
  pois: track.pois,
  distance: track.distance,
  eleGain: track.eleGain,
  eleLoss: track.eleLoss,
  maxAlt: track.maxAlt,
  minAlt: track.minAlt,
  maxSpeedKmh: track.maxSpeedKmh,
});

type CollectionPlan<T> = {
  name: SyncCollection;
  load: () => Promise<T[]>;
  replace: (items: T[]) => Promise<void>;
  fetch: (userId: string) => Promise<CloudRecord[]>;
  push: (
    userId: string,
    items: { id: string; data: unknown }[],
  ) => Promise<boolean>;
  decode: (record: CloudRecordLite) => T | null;
  encode: (item: T) => unknown;
};

const syncCollection = async <T extends { id: string }>(
  plan: CollectionPlan<T>,
): Promise<{ list: T[]; state: SyncState; conflicts: SyncConflict[] }> => {
  const local = await plan.load();
  const userId = await ensureCloudUser();
  if (!userId) {
    // Sem conta/sessão não há nuvem para falar. O local fica como está — é o
    // mesmo caminho da memória da assistente quando a nuvem está desligada.
    return { list: local, state: 'offline', conflicts: [] };
  }

  const remoteRecords = await plan.fetch(userId);
  const deleted = await loadDeletedIds(plan.name);
  const mortos = new Set(Object.keys(deleted));

  const remote: T[] = [];
  const remoteData = new Map<string, unknown>();
  const registos: CloudRecordLite[] = [];
  for (const record of remoteRecords) {
    const lite: CloudRecordLite = {
      id: record.id,
      data: record.data,
      updatedAt: record.updated_at,
    };
    registos.push(lite);
    remoteData.set(record.id, record.data);
    if (mortos.has(record.id)) continue;
    const item = plan.decode(lite);
    if (item) remote.push(item);
  }

  const previous = seen[plan.name] ?? {};
  const conflicts: SyncConflict[] = [];
  const merged = mergeCloudItemsWithConflicts({
    collection: plan.name,
    local,
    remote,
    remoteRecords: registos,
    previous,
    encode: plan.encode,
    onConflict: conflict => {
      conflicts.push(conflict);
      console.warn('[cloudSync] conflito', conflict);
    },
  });
  await plan.replace(merged);

  const proximoVisto: Record<string, SeenItem> = {};
  for (const item of merged) {
    const lite = registos.find(r => r.id === item.id);
    proximoVisto[item.id] = {
      updatedAt: lite?.updatedAt ?? previous[item.id]?.updatedAt ?? null,
      payload: JSON.stringify(plan.encode(item)),
    };
  }
  seen[plan.name] = proximoVisto;

  let state: SyncState = 'ok';

  const changed = merged
    .filter(item => {
      const anterior = remoteData.get(item.id);
      if (anterior === undefined) return true;
      return JSON.stringify(anterior) !== JSON.stringify(plan.encode(item));
    })
    .map(item => ({ id: item.id, data: plan.encode(item) }));
  if (changed.length > 0) {
    const ok = await plan.push(userId, changed);
    if (!ok) state = 'fail';
  }

  const idsMortos = Object.keys(deleted);
  if (idsMortos.length > 0) {
    const ok = await deleteCloudRecords(plan.name, userId, idsMortos);
    // Só esquece a lápide quando a nuvem confirma: apagá-la antes seria
    // ressuscitar a linha no arranque seguinte.
    if (ok) await clearDeletedIds(plan.name, idsMortos);
    else state = 'fail';
  }

  return { list: merged, state, conflicts };
};

const WAYPOINTS_PLAN: CollectionPlan<Waypoint> = {
  name: 'waypoints',
  load: loadWaypoints,
  replace: async items => {
    await replaceWaypoints(items);
  },
  fetch: fetchCloudWaypoints,
  push: pushWaypoints,
  decode: decodeWaypoint,
  encode: encodeWaypoint,
};

const NOTES_PLAN: CollectionPlan<FieldNote> = {
  name: 'notes',
  load: loadNotes,
  replace: async items => {
    await replaceNotes(items);
  },
  fetch: fetchCloudNotes,
  push: pushNotes,
  decode: decodeNote,
  encode: encodeNote,
};

const TRACKS_PLAN: CollectionPlan<RecordedTrack> = {
  name: 'tracks',
  load: loadTracks,
  replace: async items => {
    await replaceTracks(items);
  },
  fetch: fetchCloudTracks,
  push: pushTracks,
  decode: decodeTrack,
  encode: encodeTrack,
};

const pior = (states: SyncState[]): SyncState =>
  states.includes('fail')
    ? 'fail'
    : states.includes('offline')
      ? 'offline'
      : 'ok';

/**
 * Sincroniza as três coleções e devolve as listas já unidas.
 *
 * Sequencial de propósito: partilham o mesmo `ensureCloudUser` (uma sessão
 * anónima) e não há vantagem em mandar três idas à rede em paralelo a partir do
 * arranque da app, onde já há trabalho a competir por rede e bateria.
 */
export const syncAllCollections = async (): Promise<CloudSyncResult> => {
  const waypoints = await syncCollection(WAYPOINTS_PLAN);
  const notes = await syncCollection(NOTES_PLAN);
  const tracks = await syncCollection(TRACKS_PLAN);

  // Fotos das notas (ideia #113): sobe as que faltam na nuvem e descas as que
  // faltam neste aparelho. Corre por último e é best-effort — as coleções já
  // ficaram gravadas, e uma foto que falhe não as parti. O `photoRef` que
  // acabou de subir volta à nuvem para os outros aparelhos o conhecerem.
  const userId = await ensureCloudUser();
  if (userId) {
    const fotos = await syncNotesPhotos(userId, notes.list);
    if (fotos.changed) {
      await replaceNotes(fotos.notes);
      if (fotos.toPush.length > 0) {
        const ok = await pushNotes(
          userId,
          fotos.toPush.map(n => ({ id: n.id, data: encodeNote(n) })),
        );
        if (!ok) {
          console.warn('[cloudSync] falha ao reenviar o photoRef das notas');
        }
      }
      notes.list = fotos.notes;
    }
  }

  const state = pior([waypoints.state, notes.state, tracks.state]);
  const conflicts = [
    ...waypoints.conflicts,
    ...notes.conflicts,
    ...tracks.conflicts,
  ];
  lastSync = { at: Date.now(), state, conflicts };
  return {
    waypoints: waypoints.list,
    notes: notes.list,
    tracks: tracks.list,
    state,
    conflicts,
  };
};

/**
 * Só os waypoints, para chamar logo a seguir a guardar ou apagar um ponto.
 *
 * Devolve a lista final para quem tem o `waypoints` em estado (o
 * `CompassScreen`) a poder actualizar sem uma segunda leitura.
 */
export const syncWaypoints = async (): Promise<Waypoint[]> => {
  const result = await syncCollection(WAYPOINTS_PLAN);
  lastSync = {
    at: Date.now(),
    state: result.state,
    conflicts: result.conflicts,
  };
  return result.list;
};

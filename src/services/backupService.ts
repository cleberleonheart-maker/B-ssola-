import {
  loadDeclination,
  saveDeclination,
  loadWindCal,
  saveWindCal,
  loadVoiceGuide,
  saveVoiceGuide,
  loadUseMils,
  saveUseMils,
  loadUnitSystem,
  saveUnitSystem,
  loadAppMode,
  saveAppMode,
  loadVirtualWp,
  saveVirtualWp,
  type AppMode,
  type WindCal,
} from './preferencesService';
import {
  loadWaypoints,
  replaceWaypoints,
  type Waypoint,
} from './waypointsService';
import {
  loadTracks,
  replaceTracks,
  type RecordedTrack,
} from './trackService';
import { loadNotes, replaceNotes, type FieldNote } from './notesService';
import { loadFov, saveFov } from './fovService';
import { normalizeFence } from '../utils/geofence';
import { carSpotService, type CarSpot } from './carSpotService';
import {
  getTotals,
  setTotals,
  type DayTotal,
} from './odometerService';
import type { Declination } from '../utils/declination';
import type { UnitSystem } from '../utils/units';

export const BACKUP_FILE_VERSION = 1;

export type BackupData = {
  waypoints: Waypoint[];
  tracks: RecordedTrack[];
  notes: FieldNote[];
  declination: Declination;
  windCal: WindCal;
  fov: number;
  voiceGuide: boolean;
  useMils: boolean;
  unitSystem: UnitSystem;
  appMode: AppMode;
  virtualWpName: string | null;
  carSpot: CarSpot | null;
  odometer: { lastDays: DayTotal[] };
};

type BackupEnvelope = {
  app: 'bussola';
  fileVersion: number;
  exportedAt: string;
  data: BackupData;
};

export const buildBackup = async (): Promise<string> => {
  const [
    waypoints,
    tracks,
    notes,
    declination,
    windCal,
    fov,
    voiceGuide,
    useMils,
    unitSystem,
    appMode,
    virtualWpId,
    carSpot,
    totals,
  ] = await Promise.all([
    loadWaypoints(),
    loadTracks(),
    loadNotes(),
    loadDeclination(),
    loadWindCal(),
    loadFov(),
    loadVoiceGuide(),
    loadUseMils(),
    loadUnitSystem(),
    loadAppMode(),
    loadVirtualWp(),
    carSpotService.load(),
    getTotals(),
  ]);

  let virtualWpName: string | null = null;
  if (virtualWpId) {
    const wp = waypoints.find(w => w.id === virtualWpId);
    virtualWpName = wp ? wp.name : null;
  }

  const envelope: BackupEnvelope = {
    app: 'bussola',
    fileVersion: BACKUP_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      waypoints,
      tracks,
      notes,
      declination,
      windCal,
      fov,
      voiceGuide,
      useMils,
      unitSystem,
      appMode,
      virtualWpName,
      carSpot,
      odometer: { lastDays: totals.lastDays },
    },
  };
  return JSON.stringify(envelope, null, 2);
};

/**
 * `invalid` = não é um backup do Bússola (JSON quebrado, `app` errado, `data`
 * ausente). `unsupported_version` = é um backup, mas de outra geração do
 * formato. `write_failed` = o arquivo era válido mas uma gravação falhou no
 * meio (ver `detail`).
 *
 * Os três são diferentes na cara do usuário: o primeiro diz "não consegui ler",
 * o segundo diz "esse arquivo vem de uma versão do app que você não tem" e o
 * terceiro diz "não consegui gravar". Colapsar os dois primeiros fazia um
 * backup do futuro ser aplicado como se fosse do presente — o
 * `!parsed.fileVersion` antigo aceitava 99.
 */
export type BackupError = 'invalid' | 'unsupported_version' | 'write_failed';
export type BackupResult =
  | { ok: true }
  | { ok: false; error: BackupError; detail?: string };

/**
 * `replace` aplica o backup por cima dos dados atuais (o comportamento de
 * sempre). `merge` junta as coleções (pontos, trilhas, anotações) sem apagar o
 * que já cá está: a ideia #70 — importar sem perder por engano o que já era
 * bom. As preferências de valor único (declinação, calibrações, ajustes) não
 * têm como se "juntar", por isso são aplicadas nos dois modos.
 */
export type BackupMode = 'replace' | 'merge';

/** O que o backup traz, para a pré-visualização antes de aplicar (#70). */
export type BackupSummary = {
  waypoints: number;
  tracks: number;
  notes: number;
};

export type BackupInspection =
  | { ok: true; summary: BackupSummary; data: BackupData }
  | { ok: false; error: BackupError; detail?: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isNumero = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const validateWaypoint = (value: unknown, caminho: string): string | null => {
  if (!isRecord(value)) return `${caminho}: esperado um objeto`;
  if (typeof value.id !== 'string' || value.id.length === 0) {
    return `${caminho}.id: esperado texto não vazio`;
  }
  if (typeof value.name !== 'string') {
    return `${caminho}.name: esperado texto`;
  }
  const atual = isNumero(value.latitude) && isNumero(value.longitude);
  const antigo = isNumero(value.lat) && isNumero(value.lon);
  if (!atual && !antigo) {
    return `${caminho}: coordenadas inválidas`;
  }
  if (value.altitude != null && !isNumero(value.altitude)) {
    return `${caminho}.altitude: esperado número ou nulo`;
  }
  if (value.createdAt != null && !isNumero(value.createdAt)) {
    return `${caminho}.createdAt: esperado número`;
  }
  // As regras da cerca (ideia #137) são opcionais; se vierem, têm de ser um
  // objeto — o restore normaliza os campos por dentro (ver `normalizeFence`).
  if (
    value.fence != null &&
    (typeof value.fence !== 'object' || Array.isArray(value.fence))
  ) {
    return `${caminho}.fence: esperado objeto ou nulo`;
  }
  return null;
};

const validatePoint = (value: unknown, caminho: string): string | null => {
  if (!isRecord(value)) return `${caminho}: esperado um objeto`;
  if (!isNumero(value.lat) || !isNumero(value.lon)) {
    return `${caminho}: lat/lon inválidos`;
  }
  if (!isNumero(value.ts)) {
    return `${caminho}.ts: esperado número`;
  }
  if (value.alt != null && !isNumero(value.alt)) {
    return `${caminho}.alt: esperado número ou nulo`;
  }
  return null;
};

const validatePoi = (value: unknown, caminho: string): string | null => {
  if (!isRecord(value)) return `${caminho}: esperado um objeto`;
  if (typeof value.id !== 'string' || value.id.length === 0) {
    return `${caminho}.id: esperado texto não vazio`;
  }
  if (!isNumero(value.lat) || !isNumero(value.lon)) {
    return `${caminho}: lat/lon inválidos`;
  }
  if (!isNumero(value.ts)) {
    return `${caminho}.ts: esperado número`;
  }
  if (typeof value.note !== 'string') {
    return `${caminho}.note: esperado texto`;
  }
  if (value.photoPath != null && typeof value.photoPath !== 'string') {
    return `${caminho}.photoPath: esperado texto ou nulo`;
  }
  return null;
};

const validateTrack = (value: unknown, caminho: string): string | null => {
  if (!isRecord(value)) return `${caminho}: esperado um objeto`;
  if (typeof value.id !== 'string' || value.id.length === 0) {
    return `${caminho}.id: esperado texto não vazio`;
  }
  if (typeof value.name !== 'string') {
    return `${caminho}.name: esperado texto`;
  }
  if (!Array.isArray(value.points)) {
    return `${caminho}.points: esperada uma lista`;
  }
  for (let i = 0; i < value.points.length; i += 1) {
    const erro = validatePoint(value.points[i], `${caminho}.points[${i}]`);
    if (erro) return erro;
  }
  if (value.pois !== undefined) {
    if (!Array.isArray(value.pois)) return `${caminho}.pois: esperada uma lista`;
    for (let i = 0; i < value.pois.length; i += 1) {
      const erro = validatePoi(value.pois[i], `${caminho}.pois[${i}]`);
      if (erro) return erro;
    }
  }
  for (const campo of [
    'startedAt',
    'endedAt',
    'distance',
    'eleGain',
    'eleLoss',
    'maxSpeedKmh',
  ]) {
    if (value[campo] !== undefined && !isNumero(value[campo])) {
      return `${caminho}.${campo}: esperado número`;
    }
  }
  for (const campo of ['maxAlt', 'minAlt']) {
    if (value[campo] != null && !isNumero(value[campo])) {
      return `${caminho}.${campo}: esperado número ou nulo`;
    }
  }
  return null;
};

const validateNote = (value: unknown, caminho: string): string | null => {
  if (!isRecord(value)) return `${caminho}: esperado um objeto`;
  if (typeof value.id !== 'string' || value.id.length === 0) {
    return `${caminho}.id: esperado texto não vazio`;
  }
  if (typeof value.text !== 'string') {
    return `${caminho}.text: esperado texto`;
  }
  if (!isNumero(value.lat) || !isNumero(value.lon)) {
    return `${caminho}: lat/lon inválidos`;
  }
  if (value.at !== undefined && !isNumero(value.at)) {
    return `${caminho}.at: esperado número`;
  }
  if (value.alt != null && !isNumero(value.alt)) {
    return `${caminho}.alt: esperado número ou nulo`;
  }
  if (value.photoPath != null && typeof value.photoPath !== 'string') {
    return `${caminho}.photoPath: esperado texto ou nulo`;
  }
  // O backup leva a REFERÊNCIA da foto (photoRef), não os bytes — os bytes
  // vivem na tabela `photos` da nuvem (ideia #113). Restauro sem nuvem fica
  // com um photoRef órfão, que o photoSyncService ignora sem rebentar.
  if (value.photoRef != null && typeof value.photoRef !== 'string') {
    return `${caminho}.photoRef: esperado texto ou nulo`;
  }
  if (value.heading != null && !isNumero(value.heading)) {
    return `${caminho}.heading: esperado número ou nulo`;
  }
  if (value.cloudSynced !== undefined && typeof value.cloudSynced !== 'boolean') {
    return `${caminho}.cloudSynced: esperado booleano`;
  }
  return null;
};

const validateBackupData = (
  value: Record<string, unknown>,
): { ok: true; data: Partial<BackupData> } | { ok: false; detail: string } => {
  const colecoes: {
    chave: string;
    validar: (item: unknown, caminho: string) => string | null;
  }[] = [
    { chave: 'waypoints', validar: validateWaypoint },
    { chave: 'tracks', validar: validateTrack },
    { chave: 'notes', validar: validateNote },
  ];
  for (const { chave, validar } of colecoes) {
    const itens = value[chave];
    if (itens === undefined) continue;
    if (!Array.isArray(itens)) {
      return { ok: false, detail: `${chave}: esperada uma lista` };
    }
    for (let i = 0; i < itens.length; i += 1) {
      const erro = validar(itens[i], `${chave}[${i}]`);
      if (erro) return { ok: false, detail: erro };
    }
  }
  return { ok: true, data: value as Partial<BackupData> };
};

/**
 * Valida o envelope e devolve o `data` já tipado. Partilhado por
 * `inspectBackup` e `applyBackup` para que a pré-visualização e a aplicação
 * nunca discordem sobre o que é um backup válido.
 */
const parseEnvelope = (
  raw: string,
):
  | { ok: true; data: Partial<BackupData> }
  | { ok: false; error: BackupError; detail?: string } => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (!isRecord(parsed) || parsed.app !== 'bussola') {
    return { ok: false, error: 'invalid' };
  }
  if (
    parsed.fileVersion !== BACKUP_FILE_VERSION ||
    !Number.isInteger(parsed.fileVersion)
  ) {
    return { ok: false, error: 'unsupported_version' };
  }
  if (!isRecord(parsed.data)) {
    return { ok: false, error: 'invalid' };
  }
  const conteudo = validateBackupData(parsed.data);
  if (!conteudo.ok) {
    return { ok: false, error: 'invalid', detail: conteudo.detail };
  }
  return conteudo;
};

/**
 * Lê o backup sem gravar nada: devolve o resumo para o ecrã de
 * pré-visualização (quantos pontos, trilhas e anotações vêm) ou o erro pelo
 * qual seria recusado. Síncrono de propósito — é só leitura.
 */
export const inspectBackup = (raw: string): BackupInspection => {
  const parsed = parseEnvelope(raw);
  if (!parsed.ok) {
    return parsed.detail
      ? { ok: false, error: parsed.error, detail: parsed.detail }
      : { ok: false, error: parsed.error };
  }
  const data = parsed.data;
  return {
    ok: true,
    summary: {
      waypoints: Array.isArray(data.waypoints) ? data.waypoints.length : 0,
      tracks: Array.isArray(data.tracks) ? data.tracks.length : 0,
      notes: Array.isArray(data.notes) ? data.notes.length : 0,
    },
    data: data as BackupData,
  };
};

/**
 * Junta duas listas por `id`, preservando a ordem do que já existe e deixando
 * o item do backup ganhar quando o `id` coincide (quem restaura quer o valor
 * que trouxe, não o que estava). Itens novos entram no fim.
 */
const mergeById = <T extends { id: string }>(current: T[], incoming: T[]): T[] => {
  const byId = new Map<string, T>();
  for (const item of current) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  return [...byId.values()];
};

/**
 * Converte um waypoint do backup para o formato atual do ecrã.
 *
 * Backups antigos gravavam `lat`/`lon` em vez de `latitude`/`longitude` (o
 * `validateWaypoint` aceita os dois), e o `loadWaypoints` de hoje valida o
 * formato atual: sem esta conversão, um backup antigo restaurava pontos que
 * o ecrã depois descartava por não terem coordenadas.
 */
const normalizarWaypoint = (wp: unknown): Waypoint | null => {
  if (!isRecord(wp)) return null;
  const lat = isNumero(wp.latitude)
    ? wp.latitude
    : isNumero(wp.lat)
      ? wp.lat
      : null;
  const lon = isNumero(wp.longitude)
    ? wp.longitude
    : isNumero(wp.lon)
      ? wp.lon
      : null;
  if (lat === null || lon === null) return null;
  return {
    ...(wp as object),
    latitude: lat,
    longitude: lon,
    // O fence volta normalizado: um backup à mão pode trazer qualquer coisa
    // dentro dele, e o ecrã e o nativo têm de receber só o que é válido.
    fence: normalizeFence(wp.fence),
  } as Waypoint;
};

export const applyBackup = async (
  raw: string,
  options: { mode?: BackupMode } = {},
): Promise<BackupResult> => {
  const parsed = parseEnvelope(raw);
  if (!parsed.ok) {
    return parsed.detail
      ? { ok: false, error: parsed.error, detail: parsed.detail }
      : { ok: false, error: parsed.error };
  }
  const data = parsed.data;
  const mode = options.mode ?? 'replace';

  try {
    if (Array.isArray(data.waypoints)) {
      const incoming = (data.waypoints as Waypoint[])
        .map(normalizarWaypoint)
        .filter((wp): wp is Waypoint => wp !== null);
      await replaceWaypoints(
        mode === 'merge' ? mergeById(await loadWaypoints(), incoming) : incoming,
      );
    }
    if (Array.isArray(data.tracks)) {
      const incoming = data.tracks as RecordedTrack[];
      await replaceTracks(
        mode === 'merge' ? mergeById(await loadTracks(), incoming) : incoming,
      );
    }
    if (Array.isArray(data.notes)) {
      const incoming = data.notes as FieldNote[];
      await replaceNotes(
        mode === 'merge' ? mergeById(await loadNotes(), incoming) : incoming,
      );
    }
    if (isRecord(data.declination)) {
      await saveDeclination(data.declination as Declination);
    }
    if (isRecord(data.windCal)) {
      await saveWindCal(data.windCal as WindCal);
    }
    if (typeof data.fov === 'number') {
      await saveFov(data.fov);
    }
    if (typeof data.voiceGuide === 'boolean') {
      await saveVoiceGuide(data.voiceGuide);
    }
    if (typeof data.useMils === 'boolean') {
      await saveUseMils(data.useMils);
    }
    if (data.unitSystem === 'metric' || data.unitSystem === 'imperial') {
      await saveUnitSystem(data.unitSystem);
    }
    if (typeof data.appMode === 'string') {
      await saveAppMode(data.appMode as AppMode);
    }
    if (isRecord(data.carSpot)) {
      await carSpotService.save(data.carSpot as CarSpot);
    } else {
      await carSpotService.clear();
    }
    if (isRecord(data.odometer) && Array.isArray(data.odometer.lastDays)) {
      const map: Record<string, number> = {};
      for (const entry of data.odometer.lastDays) {
        if (isRecord(entry) && typeof entry.day === 'string' && typeof entry.meters === 'number') {
          map[entry.day] = entry.meters;
        }
      }
      await setTotals(map);
    }
    if (data.virtualWpName && Array.isArray(data.waypoints)) {
      const wp = (data.waypoints as Waypoint[]).find(
        w => w.name === data.virtualWpName,
      );
      await saveVirtualWp(wp ? wp.id : null);
    } else {
      await saveVirtualWp(null);
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: 'write_failed',
      detail: error instanceof Error ? error.message : 'unknown',
    };
  }
};
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Vibration,
  Alert,
} from 'react-native';
import { useThemeColors } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { formatDistance, haversine, initialBearing, normalizeAzimuth, hasLocationFix } from '../utils/geo';
import { altitudeValue, altitudeUnit } from '../utils/units';
import {
  distanceToTrackPath,
  polylineSegments,
  projectTrack,
  toPixel,
} from '../utils/trackProjection';
import { cardinalOf, formatAzimuth } from '../utils/compass';
import { elevationProfile, serializeTrackToGpx } from '../utils/gpx';
import TrendChart from './TrendChart';
import { shareTrackGpx } from '../services/trackShare';
import { shareTrackLink } from '../services/trackLinkShare';
import TargetNavBar from './TargetNavBar';
import TrackPoiModal from './TrackPoiModal';
import type { LocationFix } from '../services/locationService';
import {
  loadTracks,
  saveTrack,
  deleteTrack,
  createTrackId,
  createPoiId,
  computeTrackStats,
  simplifyPath,
  formatDuration,
  trackCloudPayload,
  type TrackPoint,
  type TrackPoi,
  type RecordedTrack,
} from '../services/trackService';
import { ensureCloudUser, pushTracks } from '../services/cloud';
import { flushOdometer } from '../services/odometerService';
import { logError, reportActionError } from '../services/appError';
import {
  clearDraft,
  loadDraft,
  saveDraft,
} from '../services/trackDraftService';
import { sunEvents } from '../utils/astro';
import {
  estimateReturnBeforeDark,
  formatClock,
} from '../utils/returnBeforeDark';
import { showReturnBeforeDarkNotification } from '../services/notifications';

const MIN_SEGMENT_M = 3;
const MIN_GAP_MS = 1000;
const ARRIVE_BACK_METERS = 15;
// distância ao traço que conta como "sair da rota" no retorno pela trilha
const OFF_ROUTE_METERS = 30;
// A cada quantos pontos a gravação deixa um rascunho em disco (ideia #114):
// de 10 em 10, o JSON da trilha não é reescrito a cada fix, e a perda
// máxima se o app morrer a meio é de ~10 pontos.
const DRAFT_EVERY_POINTS = 10;

// A caixa da pré-visualização. A projeção usa estes números e não os seus
// próprios: quando os dois viviam separados, o desenho saía 2x mais largo que
// a caixa (o `280` servia de referência nos dois eixos e havia um `* 2.04`
// sem justificação) e o trilho transbordava por cima do cartão.
const PREVIEW_WIDTH = 280;
const PREVIEW_HEIGHT = 168;
const PREVIEW_VIEWPORT = {
  width: PREVIEW_WIDTH,
  height: PREVIEW_HEIGHT,
  padding: 16,
};

type Props = {
  location: LocationFix;
  heading?: number;
  mils?: boolean;
};

type DrawPoint = { x: number; y: number; alt: number | null };

const TrackView = ({ location, heading = 0, mils = false }: Props) => {
  const colors = useThemeColors();
  const { t } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const label = (key: string, fallback: string) => {
    const text = t(key);
    return text === key ? fallback : text;
  };

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [saved, setSaved] = useState<RecordedTrack[]>([]);
  const [cloudMsg, setCloudMsg] = useState<string | null>(null);
  const [navId, setNavId] = useState<string | 'live' | null>(null);
  const [pois, setPois] = useState<TrackPoi[]>([]);
  const [poiModal, setPoiModal] = useState(false);

  const pointsRef = useRef<TrackPoint[]>([]);
  const poisRef = useRef<TrackPoi[]>([]);
  const lastPtRef = useRef<TrackPoint | null>(null);
  const startedAtRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // O `stop` também corre no desmontar (para salvar a gravação em andamento)
  // e precisa do tradutor sem que isso mude as dependências do efeito de
  // limpeza — um `t` nas deps faria o cleanup correr a cada mudança de
  // idioma e salvar a trilha no meio da gravação.
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    void loadTracks()
      .then(setSaved)
      .catch(error => logError('tracks.load', error));
  }, []);

  /**
   * Recuperação de gravação interrompida (ideia #114): o rascunho só existe
   * se a app morreu a meio de uma gravação. Perguntar antes de descartar —
   * o que foi percorrido pode ser o único registo daquele caminho.
   *
   * Corre uma vez por montagem: o `resumeAskedRef` evita que a mudança de
   * idioma (que recria o efeito) volte a perguntar por cima de uma pergunta
   * que já está na tela.
   */
  const resumeAskedRef = useRef(false);
  useEffect(() => {
    if (resumeAskedRef.current) return;
    resumeAskedRef.current = true;
    void (async () => {
      const draft = await loadDraft();
      if (!draft) return;
      if (draft.points.length < 2) {
        // Um rascunho de um ponto só não vale a pena perguntar.
        void clearDraft();
        return;
      }
      Alert.alert(
        tRef.current('err_track_resume_title'),
        tRef.current('err_track_resume_body'),
        [
          {
            text: tRef.current('err_track_resume_no'),
            style: 'cancel',
            onPress: () => {
              void clearDraft();
              setCloudMsg(tRef.current('err_track_resume_discarded'));
            },
          },
          {
            text: tRef.current('err_track_resume_ok'),
            onPress: () => {
              pointsRef.current = draft.points;
              poisRef.current = draft.pois;
              lastPtRef.current = draft.points[draft.points.length - 1];
              startedAtRef.current = draft.startedAt;
              setPoints(draft.points);
              setPois(draft.pois);
              setRecording(true);
              if (timerRef.current) {
                clearInterval(timerRef.current);
              }
              timerRef.current = setInterval(() => {
                setElapsed(Date.now() - startedAtRef.current);
              }, 1000);
              setCloudMsg(tRef.current('err_track_resume_done'));
            },
          },
        ],
      );
    })();
  }, []);

  const start = useCallback(() => {
    if (!location || (location.latitude === 0 && location.longitude === 0)) {
      return;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    const first: TrackPoint = {
      lat: location.latitude,
      lon: location.longitude,
      alt: location.altitude,
      ts: Date.now(),
    };
    pointsRef.current = [first];
    lastPtRef.current = first;
    startedAtRef.current = Date.now();
    poisRef.current = [];
    setPois([]);
    setPoints([first]);
    setRecording(true);
    // O rascunho nasce no primeiro ponto: se o app morrer antes do primeiro
    // intervalo de gravação, ao menos o sítio de partida fica recuperável.
    void saveDraft({
      startedAt: startedAtRef.current,
      points: pointsRef.current,
      pois: [],
    });
    timerRef.current = setInterval(() => {
      setElapsed(Date.now() - startedAtRef.current);
    }, 1000);
  }, [location]);

  const hasFix = hasLocationFix(location);

  const addPoi = useCallback(
    (note: string, photoPath: string | null) => {
      if (!location || !hasFix) return;
      const poi: TrackPoi = {
        id: createPoiId(),
        lat: location.latitude,
        lon: location.longitude,
        alt: location.altitude,
        ts: Date.now(),
        note,
        photoPath,
      };
      poisRef.current = [...poisRef.current, poi];
      setPois(poisRef.current);
    },
    [location, hasFix],
  );

  const stop = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const pts = pointsRef.current;
    setRecording(false);
    // Fim de gravação é um ponto de repouso conhecido: o odômetro pode ter até
    // 1,5 s de distância ainda só no debounce do serviço, e uma trilha recém
    // salva é exatamente quando se olha o odômetro. Sem isto, o total da tela
    // podia não bater com a distância da trilha que a pessoa acabou de gravar.
    flushOdometer().catch(error => logError('odometer.flush', error));
    if (pts.length < 2) {
      // Gravação sem trilha: o rascunho cumpriu o papel, pode ir.
      void clearDraft();
      return;
    }
    const stats = computeTrackStats(pts);
    const d = new Date();
    const track: RecordedTrack = {
      id: createTrackId(),
      name: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
      startedAt: pts[0].ts,
      endedAt: pts[pts.length - 1].ts,
      points: pts,
      pois: poisRef.current,
      ...stats,
    };
    saveTrack(track)
      .then(list => {
        setSaved(list);
        // Só limpa o rascunho depois de a trilha estar salva: se a gravação
        // falhar, o rascunho fica para o próximo arranque recuperar — apagar
        // antes seria perder a gravação duas vezes.
        void clearDraft();
      })
      .catch(error =>
        reportActionError(tRef.current, 'track.save', error, 'err_save_track'),
      );
    pointsRef.current = [];
    poisRef.current = [];
    lastPtRef.current = null;
    setPoints([]);
    setPois([]);
    setRecording(false);
    setElapsed(0);
  }, []);

  // Evita vazar o intervalo e perder a gravação ao desmontar (ex.: trocar de
  // modo): `stop()` salva a trilha em andamento em vez de descartá-la.
  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const discard = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    void clearDraft();
    pointsRef.current = [];
    poisRef.current = [];
    lastPtRef.current = null;
    setPoints([]);
    setPois([]);
    setRecording(false);
    setElapsed(0);
  }, []);

  useEffect(() => {
    if (!recording || !location) {
      return;
    }
    if (location.latitude === 0 && location.longitude === 0) {
      return;
    }
    const now = Date.now();
    const last = lastPtRef.current;
    if (last) {
      const d = Math.hypot(
        (last.lat - location.latitude) * 111000,
        (last.lon - location.longitude) * 111000 * Math.cos((location.latitude * Math.PI) / 180),
      );
      if (d < MIN_SEGMENT_M || now - last.ts < MIN_GAP_MS) {
        return;
      }
    }
    const pt: TrackPoint = {
      lat: location.latitude,
      lon: location.longitude,
      alt: location.altitude,
      ts: now,
    };
    lastPtRef.current = pt;
    pointsRef.current = [...pointsRef.current, pt];
    setPoints(pointsRef.current);
    // Rascunho de vez em quando (ideia #114): de 10 em 10 pontos, para não
    // reescrever o JSON da trilha inteira a cada fix. Se o app morrer a
    // meio, perde-se no máximo estes 10 pontos.
    if (pointsRef.current.length % DRAFT_EVERY_POINTS === 0) {
      void saveDraft({
        startedAt: startedAtRef.current,
        points: pointsRef.current,
        pois: poisRef.current,
      });
    }
  }, [location, recording]);

  const liveStats = useMemo(() => computeTrackStats(points), [points]);
  const liveProfile = useMemo(() => elevationProfile(points), [points]);

  // Pôr do sol na posição atual (ideia #23). Só depende do sítio: dentro do
  // mesmo dia, a hora-limite muda por causa do ritmo, não do sol.
  const sunset = useMemo(() => {
    if (!hasFix) return null;
    return sunEvents(new Date(), location.latitude, location.longitude).sunset;
  }, [hasFix, location.latitude, location.longitude]);

  const returnDark = useMemo(() => {
    if (!recording || points.length < 2 || !hasFix) return null;
    const startPoint = points[0];
    return estimateReturnBeforeDark({
      traveledMeters: liveStats.distance,
      elapsedMs: elapsed,
      returnMeters: haversine(
        location.latitude,
        location.longitude,
        startPoint.lat,
        startPoint.lon,
      ),
      now: Date.now(),
      sunset,
    });
  }, [
    recording,
    points,
    hasFix,
    liveStats.distance,
    elapsed,
    location.latitude,
    location.longitude,
    sunset,
  ]);

  // Aviso uma vez por sessão, quando a hora-limite passa.
  const lateNotifiedRef = useRef(false);
  useEffect(() => {
    if (!recording) {
      lateNotifiedRef.current = false;
      return;
    }
    if (sunset && returnDark?.late && !lateNotifiedRef.current) {
      lateNotifiedRef.current = true;
      showReturnBeforeDarkNotification(formatClock(sunset), t).catch(error =>
        logError('track.returnDark', error),
      );
    }
  }, [recording, returnDark, sunset, t]);

  const drawPoints = useMemo(() => {
    const pts = points.length > 0 ? points : saved[0]?.points ?? [];
    if (pts.length === 0) return { points: [] as DrawPoint[], projection: null };
    const simplified = simplifyPath(pts, 0.00002);
    const maxDraw = 500;
    const step = Math.max(1, Math.ceil(simplified.length / maxDraw));
    const drawn = simplified.filter((_, i) => i % step === 0 || i === simplified.length - 1);
    const projection = projectTrack(drawn, PREVIEW_VIEWPORT);
    return {
      points: projection.points.map((q, i) => ({
        x: q.x,
        y: q.y,
        alt: drawn[i].alt,
      })) as DrawPoint[],
      projection,
    };
  }, [points, saved]);

  const previewPois = useMemo(
    () => (points.length > 0 ? pois : saved[0]?.pois ?? []),
    [points, pois, saved],
  );

  const poiPixels = useMemo(() => {
    if (!drawPoints.projection) return [] as { poi: TrackPoi; x: number; y: number }[];
    const out: { poi: TrackPoi; x: number; y: number }[] = [];
    for (const poi of previewPois) {
      const px = toPixel(drawPoints.projection, PREVIEW_VIEWPORT, poi.lat, poi.lon);
      if (
        px !== null &&
        px.x >= 0 &&
        px.x <= PREVIEW_WIDTH &&
        px.y >= 0 &&
        px.y <= PREVIEW_HEIGHT
      ) {
        out.push({ poi, x: px.x, y: px.y });
      }
    }
    return out;
  }, [drawPoints.projection, previewPois]);

  const segments = useMemo(
    () =>
      polylineSegments(
        drawPoints.points.map(({ x, y }) => ({ x, y })),
      ),
    [drawPoints],
  );

  const removeTrack = useCallback(
    async (id: string) => {
      try {
        const next = await deleteTrack(id);
        setSaved(next);
        setCloudMsg(null);
        if (navId === id) {
          setNavId(null);
        }
      } catch (error) {
        reportActionError(t, 'track.delete', error, 'err_delete_track');
      }
    },
    [navId, t],
  );

  const uploadTrack = useCallback(async (track: RecordedTrack) => {
    try {
      const userId = await ensureCloudUser();
      if (!userId) {
        setCloudMsg(t('track_cloud_disabled'));
        return;
      }
      const ok = await pushTracks(userId, [
        {
          id: track.id,
          data: trackCloudPayload(track),
        },
      ]);
      setCloudMsg(ok ? t('track_cloud_ok') : t('track_cloud_fail'));
    } catch {
      setCloudMsg(t('track_cloud_fail'));
    }
  }, [t]);

  const shareLink = useCallback(async (track: RecordedTrack) => {
    try {
      const result = await shareTrackLink(track);
      if (result.ok) {
        setCloudMsg(t('track_link_ok'));
      } else if (result.reason === 'cloud') {
        setCloudMsg(t('track_cloud_disabled'));
      } else {
        setCloudMsg(t('track_link_fail'));
      }
    } catch {
      setCloudMsg(t('track_link_fail'));
    }
  }, [t]);

  const exportTrack = useCallback(async (track: RecordedTrack) => {
    try {
      const ok = await shareTrackGpx(
        track.name,
        serializeTrackToGpx({
          ...track,
          points: simplifyPath(track.points, 0.00002),
        }),
      );
      setCloudMsg(ok ? t('track_gpx_ok') : t('track_cloud_fail'));
    } catch {
      setCloudMsg(t('track_cloud_fail'));
    }
  }, [t]);

  const navTrack: RecordedTrack | 'live' | null =
    navId === 'live' ? 'live' : saved.find(tr => tr.id === navId) ?? null;
  const navActive = navId !== null && !!navTrack;

  const navPath = useMemo(() => {
    const src = navTrack === 'live' ? points : navTrack ? navTrack.points : [];
    return simplifyPath(src).slice().reverse();
  }, [navTrack, points]);

  const navTarget = useMemo(() => {
    if (!navTrack || navPath.length === 0 || !hasFix) {
      return null;
    }
    const meLat = location.latitude;
    const meLon = location.longitude;
    const home = navPath[navPath.length - 1];
    const total = haversine(meLat, meLon, home.lat, home.lon);
    const arrived = total <= ARRIVE_BACK_METERS;
    let best = 0;
    let bestD = Infinity;
    const quick = (i: number) => {
      const p = navPath[i];
      const dy = (p.lat - meLat) * 111000;
      const dx =
        (p.lon - meLon) * 111000 * Math.cos((meLat * Math.PI) / 180);
      return Math.hypot(dx, dy);
    };
    for (let i = 0; i < navPath.length; i++) {
      const d = quick(i);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const aimIndex = Math.min(best + 1, navPath.length - 1);
    const aim = arrived ? home : navPath[aimIndex];
    const distance = arrived
      ? total
      : haversine(meLat, meLon, aim.lat, aim.lon);
    const bearing = initialBearing(meLat, meLon, aim.lat, aim.lon);
    const relative = normalizeAzimuth(bearing - heading);
    const straightBearing = initialBearing(meLat, meLon, home.lat, home.lon);
    const straightRelative = normalizeAzimuth(straightBearing - heading);
    return {
      arrived,
      distance,
      relative,
      straight: {
        arrived,
        distance: total,
        bearing: straightBearing,
        relative: straightRelative,
      },
    };
  }, [navTrack, navPath, location.latitude, location.longitude, heading, hasFix]);

  // Fora da rota: distância ao traço (polilinha, não só vértices) durante o
  // retorno. O rumo devolvido diz para onde voltar.
  const offRoute = useMemo(() => {
    if (!navActive || !hasFix || navPath.length === 0) {
      return null;
    }
    return distanceToTrackPath(location.latitude, location.longitude, navPath);
  }, [navActive, navPath, hasFix, location.latitude, location.longitude]);

  const offRouteNow = offRoute != null && offRoute.meters > OFF_ROUTE_METERS;
  const wasOffRouteRef = useRef(false);

  useEffect(() => {
    if (offRouteNow && !wasOffRouteRef.current) {
      Vibration.vibrate(300);
    }
    wasOffRouteRef.current = offRouteNow;
  }, [offRouteNow]);

  const startNav = useCallback((target: string | 'live') => {
    setNavId(prev => (prev === target ? null : target));
  }, []);

  const [shortcut, setShortcut] = useState(false);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.intro}>
        <Text style={[styles.emoji, styles.emojiBig]}>🥾</Text>
        <Text style={[styles.title, { color: colors.text }]}>
          {t('track_title')}
        </Text>
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          {t('track_hint')}
        </Text>
      </View>

      <View style={[styles.card, { borderColor: colors.primary + '44' }]}>
        {hasFix ? (
          <View style={styles.statsGrid}>
            <View style={styles.statCell}>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                {t('track_dist')}
              </Text>
              <Text style={[styles.statValue, { color: colors.primary }]}>
                {formatDistance(liveStats.distance)}
              </Text>
            </View>
            <View style={styles.statCell}>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                {t('track_time')}
              </Text>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {recording ? formatDuration(elapsed) : '—'}
              </Text>
            </View>
            <View style={styles.statCell}>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                {t('track_gain')}
              </Text>
              <Text style={[styles.statValue, { color: colors.success }]}>
                +{altitudeValue(liveStats.eleGain)} {altitudeUnit()}
              </Text>
            </View>
            <View style={styles.statCell}>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                {t('track_loss')}
              </Text>
              <Text style={[styles.statValue, { color: colors.north }]}>
                -{altitudeValue(liveStats.eleLoss)} {altitudeUnit()}
              </Text>
            </View>
          </View>
        ) : (
          <Text style={[styles.noFix, { color: colors.textMuted }]}>
            {t('track_no_gps')}
          </Text>
        )}

        {recording && returnDark && sunset && (
          <View
            style={[
              styles.returnCard,
              { borderColor: returnDark.late ? colors.danger : colors.accent },
            ]}>
            <Text
              style={[
                styles.returnTitle,
                { color: returnDark.late ? colors.danger : colors.accent },
              ]}>
              🌇 {t('track_return_dark_title')}
            </Text>
            <Text style={[styles.returnText, { color: colors.text }]}>
              {returnDark.late
                ? t('track_return_dark_late', { sunset: formatClock(sunset) })
                : t('track_return_dark_body', {
                    time: formatClock(returnDark.turnBackAt),
                    pace: returnDark.paceMinPerKm.toFixed(1),
                    sunset: formatClock(sunset),
                  })}
            </Text>
          </View>
        )}

        {points.length >= 2 && (
          <View style={styles.canvas}>
            {segments.map((seg, i) => (
              <View
                key={i}
                style={[
                  styles.segment,
                  {
                    left: seg.x,
                    top: seg.y,
                    width: Math.max(seg.w, 2),
                    backgroundColor: colors.primary,
                    transform: [{ rotate: `${seg.a}deg` }],
                  },
                ]}
              />
            ))}
            {drawPoints.points.length > 0 && (
              <>
                <View
                  style={[
                    styles.dot,
                    {
                      left: drawPoints.points[0].x - 4,
                      top: drawPoints.points[0].y - 4,
                      backgroundColor: colors.success,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.dot,
                    {
                      left: drawPoints.points[drawPoints.points.length - 1].x - 4,
                      top: drawPoints.points[drawPoints.points.length - 1].y - 4,
                      backgroundColor: colors.north,
                    },
                  ]}
                />
              </>
            )}
            {poiPixels.map(({ poi, x, y }) => (
              <View
                key={poi.id}
                style={[styles.poiPin, { left: x - 11, top: y - 18 }]}>
                <Text style={styles.poiEmoji}>📍</Text>
              </View>
            ))}
          </View>
        )}

        {liveProfile.length >= 2 && (
          <View style={[styles.profileBox, { borderColor: colors.border }]}>
            <Text style={[styles.profileLabel, { color: colors.textMuted }]}>
              {label('track_elevation_profile', 'Perfil de elevação')}
            </Text>
            <TrendChart data={liveProfile} color={colors.accent} height={54} />
          </View>
        )}

        {navActive && navPath.length >= 2 ? (
          <View style={styles.navWrap}>
            {navTarget && (
              <>
                {offRoute && offRouteNow && (
                  <View
                    style={[styles.offRouteCard, { borderColor: colors.danger }]}>
                    <Text style={[styles.offRouteTitle, { color: colors.danger }]}>
                      {t('track_offroute')}
                    </Text>
                    <Text style={[styles.offRouteText, { color: colors.text }]}>
                      {t('track_offroute_hint', {
                        bearing: formatAzimuth(offRoute.bearing, mils),
                        cardinal: cardinalOf(offRoute.bearing).short,
                        distance: formatDistance(offRoute.meters),
                      })}
                    </Text>
                  </View>
                )}
                <TargetNavBar
                  name={`🏠 ${navTrack === 'live' ? t('track_back_live') : navTrack ? navTrack.name : ''}`}
                  distance={navTarget.distance}
                  relative={navTarget.relative}
                  arrived={navTarget.arrived}
                  mils={mils}
                />
                <Pressable
                  onPress={() => setShortcut(s => !s)}
                  style={[
                    styles.shortcutBtn,
                    { borderColor: shortcut ? colors.success : colors.border },
                  ]}>
                  <Text
                    style={[
                      styles.shortcutBtnText,
                      { color: shortcut ? colors.success : colors.textMuted },
                    ]}>
                    ⚡ {shortcut ? t('track_short_off') : t('track_short_on')}
                  </Text>
                </Pressable>
                {shortcut && (
                  <View style={[styles.shortcutRow, { borderColor: colors.success + '44' }]}>
                    <Text style={[styles.shortcutText, { color: colors.text }]}>
                      ⚡ {t('track_short')}:{' '}
                      <Text style={styles.navDistance}>
                        {formatDistance(navTarget.straight.distance)}
                      </Text>
                      {'  '}
                      <Text style={styles.navBearing}>
                        {formatAzimuth(navTarget.straight.bearing, mils)}
                        {cardinalOf(navTarget.straight.bearing).short} {'↩️'}
                        {formatAzimuth(navTarget.straight.bearing + 180, mils)}
                        {cardinalOf(navTarget.straight.bearing + 180).short}
                      </Text>
                    </Text>
                    <Text style={[styles.shortcutHint, { color: colors.textMuted }]}>
                      {t('track_short_hint')}
                    </Text>
                  </View>
                )}
              </>
            )}
            <Pressable
              onPress={() => setNavId(null)}
              style={[styles.navStop, { borderColor: colors.border }]}>
              <Text style={[styles.navStopText, { color: colors.danger }]}>
                {t('track_back_stop')}
              </Text>
            </Pressable>
          </View>
        ) : (
          navActive && (
            <Text style={[styles.navHint, { color: colors.textMuted }]}>
              {t('track_back_hint')}
            </Text>
          )
        )}

        <View style={styles.controls}>
          {!recording ? (
            <Pressable
              onPress={start}
              disabled={!hasFix}
              style={[
                styles.primaryButton,
                {
                  backgroundColor: hasFix ? colors.primary : colors.surfaceAlt,
                },
              ]}>
              <Text
                style={[
                  styles.primaryButtonText,
                  { color: hasFix ? colors.background : colors.textMuted },
                ]}>
                {t('track_start')}
              </Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                onPress={() => setPoiModal(true)}
                disabled={!hasFix}
                style={[
                  styles.secondaryButton,
                  { borderColor: hasFix ? colors.primary : colors.surfaceAlt },
                ]}>
                <Text
                  style={[
                    styles.secondaryButtonText,
                    { color: hasFix ? colors.primary : colors.textMuted },
                  ]}>
                  📍 {t('poi_mark')}
                </Text>
              </Pressable>
              <Pressable
                onPress={stop}
                style={[styles.primaryButton, { backgroundColor: colors.success }]}>
                <Text style={[styles.primaryButtonText, { color: colors.background }]}>
                  {t('track_stop')}
                </Text>
              </Pressable>
              <Pressable
                onPress={discard}
                style={[styles.secondaryButton, { borderColor: colors.border }]}>
                <Text style={[styles.secondaryButtonText, { color: colors.danger }]}>
                  {t('track_discard')}
                </Text>
              </Pressable>
              {points.length >= 2 && navActive && (
                <Pressable
                  onPress={() => startNav('live')}
                  style={[
                    styles.secondaryButton,
                    { borderColor: navId === 'live' ? colors.success : colors.border },
                  ]}>
                  <Text
                    style={[
                      styles.secondaryButtonText,
                      { color: navId === 'live' ? colors.success : colors.north },
                    ]}>
                    {navId === 'live' ? t('track_back_stop') : t('track_back_live_start')}
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </View>
      </View>
      <TrackPoiModal
        visible={poiModal}
        latitude={location.latitude}
        longitude={location.longitude}
        altitude={location.altitude}
        hasFix={hasFix}
        onSave={addPoi}
        onClose={() => setPoiModal(false)}
      />

      {saved.length > 0 && (
        <View style={[styles.savedCard, { borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {t('track_saved')}
          </Text>

          {saved.map(track => {
            const profile = elevationProfile(track.points);
            return (
              <View key={track.id} style={styles.savedBlock}>
                <View
                  style={[styles.savedRow, { borderColor: colors.border }]}>
              <View style={styles.savedInfo}>
                <Text style={[styles.savedName, { color: colors.text }]}>
                  {track.name}
                </Text>
                <Text style={[styles.savedMeta, { color: colors.textMuted }]}>
                  {formatDistance(track.distance)} · {formatDuration(track.endedAt - track.startedAt)}{' '}
                  · +{altitudeValue(track.eleGain)}/-{altitudeValue(track.eleLoss)} {altitudeUnit()}
                  {(track.pois ?? []).length > 0
                    ? ` · 📍 ${track.pois!.length}`
                    : ''}
                </Text>
              </View>
              <Pressable
                onPress={() => uploadTrack(track)}
                style={[styles.smallButton, { borderColor: colors.primary }]}>
                <Text style={[styles.smallButtonText, { color: colors.primary }]}>
                  {t('track_upload')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => exportTrack(track)}
                style={[styles.smallButton, { borderColor: colors.accent }]}>
                <Text style={[styles.smallButtonText, { color: colors.accent }]}>
                  {t('track_gpx')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => shareLink(track)}
                style={[styles.smallButton, { borderColor: colors.success }]}>
                <Text style={[styles.smallButtonText, { color: colors.success }]}>
                  {t('track_link')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => startNav(track.id)}
                style={[
                  styles.smallButton,
                  { borderColor: navId === track.id ? colors.success : colors.north },
                ]}>
                <Text
                  style={[
                    styles.smallButtonText,
                    { color: navId === track.id ? colors.success : colors.north },
                  ]}>
                  {navId === track.id ? t('track_back_stop') : `← ${t('track_back')}`}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => removeTrack(track.id)}
                style={[styles.smallButton, { borderColor: colors.danger }]}>
                <Text style={[styles.smallButtonText, { color: colors.danger }]}>
                  {t('track_delete')}
                </Text>
              </Pressable>
                </View>
                {profile.length >= 2 ? (
                  <View style={[styles.profileBox, { borderColor: colors.border }]}>
                    <Text style={[styles.profileLabel, { color: colors.textMuted }]}>
                      {label('track_elevation_profile', 'Perfil de elevação')}
                    </Text>
                    <TrendChart data={profile} color={colors.accent} height={54} />
                  </View>
                ) : track.points.length >= 2 ? (
                  <Text style={[styles.profileHint, { color: colors.textMuted }]}>
                    {label('track_no_elevation', 'Sem dados de altitude')}
                  </Text>
                ) : null}
              </View>
            );
          })}

          {cloudMsg && (
            <Text style={[styles.cloudMsg, { color: colors.primary }]}>
              {cloudMsg}
            </Text>
          )}
        </View>
      )}
    </ScrollView>
  );
};

const createStyles = (colors: {
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  primary: string;
  accent: string;
  success: string;
  danger: string;
  north: string;
  border: string;
}) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.lg,
    },
    intro: {
      alignItems: 'center',
      marginVertical: spacing.md,
    },
    emoji: {
      marginBottom: spacing.xs,
    },
    emojiBig: {
      fontSize: 34,
    },
    segment: {
      position: 'absolute',
      height: 2,
      borderRadius: 1,
    },
    navDistance: {
      color: colors.primary,
      fontWeight: '800',
    },
    navBearing: {
      color: colors.accent,
      fontWeight: '800',
    },
    title: {
      fontSize: 22,
      fontWeight: '900',
    },
    hint: {
      fontSize: 12,
      textAlign: 'center',
      lineHeight: 18,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.md,
    },
    card: {
      borderWidth: 1,
      borderRadius: radius.lg,
      padding: spacing.md,
      backgroundColor: colors.surface + 'B3',
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    statCell: {
      width: '50%',
      paddingVertical: spacing.sm,
    },
    statLabel: {
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    statValue: {
      fontSize: 22,
      fontWeight: '900',
      marginTop: 2,
    },
    noFix: {
      textAlign: 'center',
      paddingVertical: spacing.md,
      fontSize: 13,
    },
    returnCard: {
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginTop: spacing.sm,
    },
    returnTitle: {
      fontSize: 14,
      fontWeight: '900',
    },
    returnText: {
      fontSize: 12,
      fontWeight: '600',
      marginTop: 2,
      lineHeight: 17,
    },
    canvas: {
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      alignSelf: 'center',
      marginVertical: spacing.md,
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    dot: {
      position: 'absolute',
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    poiPin: {
      position: 'absolute',
    },
    poiEmoji: {
      fontSize: 16,
    },
    controls: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: spacing.sm,
    },
    navWrap: {
      marginTop: spacing.md,
    },
    offRouteCard: {
      borderWidth: 2,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginBottom: spacing.sm,
      alignItems: 'center',
    },
    offRouteTitle: {
      fontSize: 15,
      fontWeight: '900',
    },
    offRouteText: {
      fontSize: 14,
      fontWeight: '700',
      marginTop: 2,
      textAlign: 'center',
    },
    navHint: {
      fontSize: 12,
      fontWeight: '600',
      textAlign: 'center',
      marginTop: spacing.md,
    },
    navStop: {
      alignSelf: 'center',
      borderRadius: radius.full,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
      marginTop: spacing.sm,
    },
    navStopText: {
      fontSize: 12,
      fontWeight: '800',
    },
    shortcutBtn: {
      alignSelf: 'center',
      borderRadius: radius.full,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: 4,
      marginTop: spacing.xs,
    },
    shortcutBtnText: {
      fontSize: 12,
      fontWeight: '800',
    },
    shortcutRow: {
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginTop: spacing.sm,
    },
    shortcutText: {
      fontSize: 14,
      fontWeight: '600',
      textAlign: 'center',
    },
    shortcutHint: {
      fontSize: 11,
      fontWeight: '600',
      textAlign: 'center',
      marginTop: 2,
    },
    primaryButton: {
      borderRadius: radius.full,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md,
      marginHorizontal: spacing.xs,
    },
    primaryButtonText: {
      fontSize: 15,
      fontWeight: '800',
    },
    secondaryButton: {
      borderRadius: radius.full,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderWidth: 1,
      marginHorizontal: spacing.xs,
    },
    secondaryButtonText: {
      fontSize: 14,
      fontWeight: '800',
    },
    profileBox: {
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
      marginTop: spacing.sm,
    },
    profileLabel: {
      fontSize: 11,
      fontWeight: '800',
      marginBottom: 6,
    },
    profileHint: {
      fontSize: 11,
      textAlign: 'center',
      marginTop: 6,
    },
    savedCard: {
      borderWidth: 1,
      borderRadius: radius.lg,
      padding: spacing.md,
      marginTop: spacing.md,
      backgroundColor: colors.surface + 'B3',
    },
    savedBlock: {
      marginBottom: spacing.sm,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '800',
      marginBottom: spacing.sm,
    },
    savedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      borderWidth: 1,
      borderRadius: radius.md,
      padding: spacing.sm,
      marginBottom: spacing.sm,
    },
    savedInfo: {
      flex: 1,
      marginRight: spacing.sm,
    },
    savedName: {
      fontSize: 14,
      fontWeight: '800',
    },
    savedMeta: {
      fontSize: 11,
      fontWeight: '600',
      marginTop: 2,
    },
    smallButton: {
      borderWidth: 1,
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      marginLeft: spacing.xs,
    },
    smallButtonText: {
      fontSize: 11,
      fontWeight: '800',
    },
    cloudMsg: {
      fontSize: 12,
      fontWeight: '700',
      textAlign: 'center',
      marginTop: spacing.sm,
    },
  });

export default TrackView;
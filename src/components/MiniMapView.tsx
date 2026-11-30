import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  TextInput,
  Dimensions,
  StyleSheet,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useThemeColors } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { cardinalOf, formatAzimuth, formatCoord } from '../utils/compass';
import { formatDistance, haversine, hasLocationFix } from '../utils/geo';
import { formatAccuracy } from '../utils/units';
import {
  niceScaleBar,
  polylineSegments,
  projectTrack,
  toPixel,
  type GeoPoint,
  type ProjectedPoint,
  type Segment,
  type Viewport,
} from '../utils/trackProjection';
import { parseBaseMapGeoJson } from '../utils/trackImport';
import type { LocationFix } from '../services/locationService';

/**
 * Mini mapa que funciona sem rede nenhuma.
 *
 * Não há tiles, não há `react-native-maps`, não há pedidos: o desenho é uma
 * função pura das coordenadas em `utils/trackProjection`, a mesma que a página
 * `web/live.html` traz escrita em JavaScript. Sem um basemap não há ruas nem
 * nomes de rua — o que há é a sua posição, o rumo, o círculo de precisão, a
 * escala e o breadcrumb do que andou desde que abriu o ecrã.
 *
 * A janela é centrada na posição e tem largura fixa (`spanMeters`): o mapa
 * segue a pessoa em vez de se ajustar ao caminho, que é o que se quer quando
 * se está a tentar orientação no sitio.
 *
 * A ausência de base cartográfica é a decisão por omissão (ideia #93): zero
 * pedidos, zero tiles, funciona sem rede. Quem importa um GeoJSON passa a ver
 * linhas e caminhos desenhados com a mesma projeção, também sem rede.
 */

const MIN_STEP_METERS = 5;
const MIN_GAP_MS = 2000;
const MAX_BREADCRUMBS = 500;

/** Zoom inicial: janela de 400 m, com três níveis. */
const SPAN_LEVELS = [400, 150, 50];
const BASEMAP_KEY = '@bussola/offline_basemap';

export const mapSideFor = (windowWidth: number): number =>
  Math.max(200, Math.min(windowWidth - spacing.lg * 2, 360));

type Props = {
  active: boolean;
  location: LocationFix;
  heading?: number;
  baseMapGeoJson?: string;
};

const MiniMapView = ({ active, location, heading, baseMapGeoJson }: Props) => {
  const colors = useThemeColors();
  const { t } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const label = (
    key: string,
    fallback: string,
    params?: Record<string, string | number>,
  ) => {
    const text = t(key, params);
    return text === key ? fallback : text;
  };

  const side = useMemo(() => mapSideFor(Dimensions.get('window').width), []);

  const [spanIndex, setSpanIndex] = useState(0);
  const spanMeters = SPAN_LEVELS[spanIndex];
  const zoomIn = () => setSpanIndex(i => Math.min(i + 1, SPAN_LEVELS.length - 1));
  const zoomOut = () => setSpanIndex(i => Math.max(i - 1, 0));

  const [storedBaseMap, setStoredBaseMap] = useState<string | null>(null);
  const [baseInput, setBaseInput] = useState('');
  const [showBaseInput, setShowBaseInput] = useState(false);
  const [baseError, setBaseError] = useState<string | null>(null);
  const baseMap = baseMapGeoJson ?? storedBaseMap;

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(BASEMAP_KEY)
      .then(raw => {
        if (mounted) setStoredBaseMap(raw);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const applyBaseMap = () => {
    const lines = parseBaseMapGeoJson(baseInput);
    if (!lines || lines.length === 0) {
      setBaseError(label('map_base_bad', 'GeoJSON inválido ou sem linhas.'));
      return;
    }
    AsyncStorage.setItem(BASEMAP_KEY, baseInput).catch(() => {});
    setStoredBaseMap(baseInput);
    setShowBaseInput(false);
    setBaseError(null);
  };

  const clearBaseMap = () => {
    AsyncStorage.removeItem(BASEMAP_KEY).catch(() => {});
    setStoredBaseMap(null);
    setBaseInput('');
    setShowBaseInput(false);
    setBaseError(null);
  };

  const [crumbs, setCrumbs] = useState<GeoPoint[]>([]);
  const lastRef = useRef<{ lat: number; lon: number; ts: number } | null>(null);

  const hasFix = hasLocationFix(location);

  /**
   * O breadcrumb só aceita um ponto novo quando a pessoa andou `MIN_STEP_METERS`
   * e passou `MIN_GAP_MS`. Sem isto, um GPS parado a oscilar um metro enchia
   * a lista de 500 pontos em minutos e o desenho deixava de servir.
   */
  useEffect(() => {
    if (!active || !hasFix) return;
    const now = Date.now();
    const here = { lat: location.latitude, lon: location.longitude };
    const last = lastRef.current;

    if (last) {
      const moved = haversine(last.lat, last.lon, here.lat, here.lon);
      if (moved < MIN_STEP_METERS || now - last.ts < MIN_GAP_MS) return;
    }

    lastRef.current = { ...here, ts: now };
    setCrumbs(prev => {
      const next = [...prev, here];
      return next.length > MAX_BREADCRUMBS ? next.slice(next.length - MAX_BREADCRUMBS) : next;
    });
  }, [active, hasFix, location.latitude, location.longitude]);

  useEffect(() => {
    if (active) return;
    lastRef.current = null;
    setCrumbs([]);
  }, [active]);

  // A posição entra na projeção como dois primitivos, não como um objecto: o
  // `useMemo` dependia de `me?.lat`/`me?.lon` com o objecto `me` fechado no
  // dentro, o que o eslint marca como dependência em falta — e tê-lo
  // dependente do objecto recalcula a projeção em cada render, já que `me` é
  // novo de cada vez.
  const meLat = hasFix ? location.latitude : null;
  const meLon = hasFix ? location.longitude : null;
  const me: GeoPoint | null = meLat == null || meLon == null ? null : { lat: meLat, lon: meLon };

  const viewport = useMemo<Viewport>(
    () => ({
      width: side,
      height: side,
      padding: 14,
      center:
        meLat == null || meLon == null
          ? undefined
          : { lat: meLat, lon: meLon },
      spanMeters,
    }),
    [side, meLat, meLon, spanMeters],
  );

  const projection = useMemo(() => {
    const here = viewport.center;
    const path = here ? [...crumbs, here] : [];
    return projectTrack(path, viewport);
  }, [crumbs, viewport]);

  const baseSegments = useMemo(() => {
    if (!baseMap) return [] as Segment[];
    const lines = parseBaseMapGeoJson(baseMap);
    if (!lines) return [] as Segment[];
    const segments: Segment[] = [];
    for (const line of lines.slice(0, 240)) {
      const step = Math.max(1, Math.ceil(line.length / 160));
      const sampled = line.filter(
        (_, index) => index % step === 0 || index === line.length - 1,
      );
      const projected = sampled
        .map(coord => toPixel(projection, viewport, coord[1], coord[0]))
        .filter((point): point is ProjectedPoint => point !== null);
      segments.push(...polylineSegments(projected, 1));
      if (segments.length >= 1200) break;
    }
    return segments.slice(0, 1200);
  }, [baseMap, projection, viewport]);

  const trail = useMemo(
    () => polylineSegments(projection.points.slice(0, -1)),
    [projection.points],
  );
  const here = me ? projection.points[projection.points.length - 1] : null;
  const bar = useMemo(() => niceScaleBar(projection, side, 0.25), [projection, side]);

  const accuracyRadius =
    location.accuracy != null && location.accuracy > 0
      ? Math.max(4, Math.min(location.accuracy * projection.scale, side / 2))
      : null;

  const walked = useMemo(() => {
    let total = 0;
    for (let i = 1; i < crumbs.length; i++) {
      total += haversine(crumbs[i - 1].lat, crumbs[i - 1].lon, crumbs[i].lat, crumbs[i].lon);
    }
    return total;
  }, [crumbs]);

  // `cardinalOf` devolve `{ short, full }`: sem o `.short` o template
  // interpolava "[object Object]" no lugar da direção.
  const headingText =
    heading == null
      ? t('map_heading_none')
      : `${formatAzimuth(heading, false)} ${cardinalOf(heading).short}`;

  return (
    <View style={styles.wrap}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={styles.emoji}>🧭</Text>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.text }]}>{t('map_title')}</Text>
          <Text style={[styles.hint, { color: colors.textMuted }]}>{t('map_hint')}</Text>
        </View>
      </View>

      <View
        style={[
          styles.canvas,
          {
            width: side,
            height: side,
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.border,
          },
        ]}>
        {hasFix && projection.scale > 0 ? (
          <>
            {baseSegments.map((seg, i) => (
              <View
                key={`base-${i}`}
                style={[
                  styles.baseSegment,
                  {
                    left: seg.x,
                    top: seg.y,
                    width: seg.w,
                    backgroundColor: colors.border,
                    transform: [{ rotate: `${seg.a}deg` }],
                  },
                ]}
              />
            ))}

            {trail.map((seg, i) => (
              <View
                key={i}
                style={[
                  styles.segment,
                  {
                    left: seg.x,
                    top: seg.y,
                    width: seg.w,
                    backgroundColor: colors.primary,
                    transform: [{ rotate: `${seg.a}deg` }],
                  },
                ]}
              />
            ))}

            {accuracyRadius != null && here && (
              <View
                style={[
                  styles.accuracyCircle,
                  {
                    left: here.x - accuracyRadius,
                    top: here.y - accuracyRadius,
                    width: accuracyRadius * 2,
                    height: accuracyRadius * 2,
                    borderRadius: accuracyRadius,
                    borderColor: colors.textMuted,
                  },
                ]}
              />
            )}

            {heading != null && here && (
              <View
                style={[
                  styles.headingMarker,
                  {
                    left: here.x - 26,
                    top: here.y - 26,
                    transform: [{ rotate: `${heading}deg` }],
                  },
                ]}>
                <View style={[styles.northNeedle, { backgroundColor: colors.north }]} />
              </View>
            )}

            {here && (
              <View
                style={[
                  styles.hereDot,
                  {
                    left: here.x - 5,
                    top: here.y - 5,
                    backgroundColor: colors.success,
                    borderColor: colors.surfaceAlt,
                  },
                ]}
              />
            )}

            <Text style={[styles.north, { color: colors.textMuted }]}>N</Text>

            {bar && (
              <View style={[styles.scaleBar, styles.scaleBarOffset]}>
                <View
                  style={[styles.scaleLine, { width: bar.pixels, borderColor: colors.text }]}
                />
                <Text style={[styles.scaleText, { color: colors.text }]}>
                  {formatDistance(bar.meters)}
                </Text>
              </View>
            )}
          </>
        ) : (
          <Text style={[styles.noFix, { color: colors.textMuted }]}>{t('map_no_fix')}</Text>
        )}
      </View>

      <View style={styles.zoomRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label('map_zoom_out', 'Diminuir zoom')}
          onPress={zoomOut}
          style={[styles.zoomBtn, { borderColor: colors.border }]}>
          <Text style={[styles.zoomGlyph, { color: colors.text }]}>−</Text>
        </Pressable>
        <Text style={[styles.zoomLabel, { color: colors.textMuted }]}>
          {formatDistance(spanMeters)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label('map_zoom_in', 'Aumentar zoom')}
          onPress={zoomIn}
          style={[
            styles.zoomBtn,
            spanIndex === SPAN_LEVELS.length - 1
              ? styles.zoomBtnDim
              : styles.zoomBtnReady,
          ]}>
          <Text style={[styles.zoomGlyph, { color: colors.text }]}>+</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label('map_base_import', 'Importar base cartográfica')}
          onPress={() => {
            setShowBaseInput(visible => !visible);
            setBaseError(null);
          }}
          style={[styles.zoomBtn, { borderColor: colors.border }]}>
          <Text style={[styles.zoomGlyph, { color: colors.text }]}>🗺</Text>
        </Pressable>
      </View>

      {showBaseInput && (
        <View style={[styles.basePanel, { borderColor: colors.border }]}>
          <Text style={[styles.baseTitle, { color: colors.text }]}>
            {label('map_base_title', 'Base cartográfica offline')}
          </Text>
          <TextInput
            multiline
            value={baseInput}
            onChangeText={setBaseInput}
            placeholder={label(
              'map_base_placeholder',
              'Cole aqui um GeoJSON com linhas, estradas ou caminhos',
            )}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={label('map_base_input_label', 'GeoJSON da base')}
            textAlignVertical="top"
            style={[
              styles.baseInput,
              {
                color: colors.text,
                borderColor: colors.border,
              },
            ]}
          />
          {baseError && (
            <Text style={[styles.baseError, { color: colors.danger }]}>
              {baseError}
            </Text>
          )}
          <View style={styles.baseActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label('map_base_clear', 'Limpar base')}
              onPress={clearBaseMap}
              style={[styles.baseBtn, { borderColor: colors.border }]}>
              <Text style={[styles.baseBtnText, { color: colors.textMuted }]}>
                {label('map_base_clear', 'Limpar')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label('map_base_use', 'Usar base')}
              onPress={applyBaseMap}
              style={[styles.baseBtn, { borderColor: colors.primary }]}>
              <Text style={[styles.baseBtnText, { color: colors.primary }]}>
                {label('map_base_use', 'Usar')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label('map_base_close', 'Fechar')}
              onPress={() => setShowBaseInput(false)}
              style={styles.baseBtn}>
              <Text style={[styles.baseBtnText, { color: colors.textMuted }]}>
                {label('map_base_close', 'Fechar')}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/*
       * Sem fix não há bloco de leitura. Mostrar `0.000000 N 0.000000 E` seria
       * inventar uma posição — e a Null Island é um sítio real no Atlântico,
       * não um "desconhecido". Quem não tem GPS lê a linha "à espera do GPS…"
       * acima e não recebe coordenadas inventadas.
       */}
      {hasFix && me ? (
        <View style={[styles.readout, { borderColor: colors.border }]}>
          <Row
            label={t('map_coords')}
            value={formatCoord(me.lat, true)}
            second={formatCoord(me.lon, false)}
          />
          <Row
            label={t('map_accuracy')}
            value={
              location.accuracy != null ? `±${formatAccuracy(location.accuracy)}` : t('map_unknown')
            }
          />
          <Row label={t('map_heading')} value={headingText} />
          <Row
            label={t('map_walked')}
            value={walked > 0 ? formatDistance(walked) : t('map_no_track')}
          />
        </View>
      ) : null}

      <Text style={[styles.offline, { color: colors.textMuted }]}>
        {baseMap
          ? label(
              'map_base_active',
              'Base offline carregada: linhas e caminhos importados.',
            )
          : t('map_offline')}
      </Text>
    </View>
  );
};

const Row = ({
  label,
  value,
  second,
}: {
  label: string;
  value: string;
  second?: string;
}) => {
  const colors = useThemeColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: colors.text }]}>
        {value}
        {second ? `  ${second}` : ''}
      </Text>
    </View>
  );
};

const createStyles = (colors: ReturnType<typeof useThemeColors>) =>
  StyleSheet.create({
    wrap: {
      paddingBottom: spacing.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingBottom: spacing.sm,
      marginBottom: spacing.md,
      borderBottomWidth: 1,
    },
    headerText: {
      flex: 1,
      marginLeft: spacing.sm,
    },
    emoji: {
      fontSize: 26,
    },
    title: {
      fontSize: 16,
      fontWeight: '800',
    },
    hint: {
      fontSize: 12,
      marginTop: 2,
    },
    canvas: {
      alignSelf: 'center',
      borderRadius: radius.md,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    north: {
      position: 'absolute',
      top: 6,
      left: 10,
      fontSize: 11,
      fontWeight: '800',
    },
    scaleBar: {
      position: 'absolute',
    },
    scaleBarOffset: {
      bottom: 10,
      left: 12,
    },
    segment: {
      position: 'absolute',
      height: 2,
      borderRadius: 1,
    },
    baseSegment: {
      position: 'absolute',
      height: 1,
      borderRadius: 1,
      opacity: 0.8,
    },
    accuracyCircle: {
      position: 'absolute',
      borderWidth: 1,
      opacity: 0.5,
    },
    headingMarker: {
      position: 'absolute',
      width: 52,
      height: 52,
    },
    northNeedle: {
      position: 'absolute',
      left: 25,
      top: 0,
      width: 2,
      height: 14,
    },
    hereDot: {
      position: 'absolute',
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: 2,
    },
    zoomBtnReady: {
      borderColor: colors.border,
      opacity: 1,
    },
    zoomBtnDim: {
      borderColor: colors.border,
      opacity: 0.35,
    },
    scaleLine: {
      height: 5,
      borderBottomWidth: 2,
      borderLeftWidth: 2,
      borderRightWidth: 2,
    },
    scaleText: {
      fontSize: 10,
      fontWeight: '700',
      marginTop: 1,
    },
    noFix: {
      fontSize: 13,
      fontWeight: '600',
    },
    zoomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.sm,
    },
    zoomBtn: {
      width: 38,
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderRadius: radius.full,
    },
    zoomGlyph: {
      fontSize: 22,
      fontWeight: '800',
    },
    zoomLabel: {
      marginHorizontal: spacing.md,
      fontSize: 12,
      fontWeight: '700',
      minWidth: 64,
      textAlign: 'center',
    },
    basePanel: {
      marginTop: spacing.sm,
      borderWidth: 1,
      borderRadius: radius.md,
      padding: spacing.sm,
    },
    baseTitle: {
      fontSize: 12,
      fontWeight: '800',
      marginBottom: spacing.xs,
    },
    baseInput: {
      borderWidth: 1,
      borderRadius: radius.sm,
      padding: spacing.sm,
      fontSize: 12,
      maxHeight: 110,
    },
    baseError: {
      fontSize: 11,
      fontWeight: '700',
      marginTop: spacing.xs,
    },
    baseActions: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.xs,
    },
    baseBtn: {
      borderWidth: 1,
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
    },
    baseBtnText: {
      fontSize: 11,
      fontWeight: '800',
    },
    readout: {
      marginTop: spacing.md,
      borderTopWidth: 1,
      paddingTop: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 4,
    },
    rowLabel: {
      fontSize: 12,
      fontWeight: '700',
    },
    rowValue: {
      fontSize: 13,
      fontWeight: '800',
    },
    offline: {
      fontSize: 11,
      textAlign: 'center',
      marginTop: spacing.sm,
    },
  });

export default MiniMapView;
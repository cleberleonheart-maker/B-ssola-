import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  Animated,
  StyleSheet,
  Vibration,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import {
  magnetometer,
  setUpdateIntervalForType,
  SensorTypes,
} from 'react-native-sensors';
import { useThemeColors } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { useRepetitiveBeep, soundAvailable } from '../services/sound';
import {
  clearMetalCalibration,
  loadMetalCalibration,
  loadMetalSensitivity,
  saveMetalCalibration,
  saveMetalSensitivity,
} from '../services/metalCalibrationService';
import {
  METAL_SENS_MAX,
  METAL_SENS_DEFAULT,
  metalSensitivity,
} from '../utils/metalDetector';
import TrendChart from './TrendChart';

const CAL_SAMPLES = 32;
const CAL_INTERVAL = 160;
const DETECT_INTERVAL = 100;
// mesma taxa usada pela bússola em CompassScreen; restaurada ao desmontar
const DEFAULT_SENSOR_INTERVAL = 200;
const FILTER_ALPHA = 0.85;
const NEEDLE_ALPHA = 0.92;
const BASELINE_ADAPT = 0.025;
// histórico do desvio na taxa da deteção (100 ms): 6 s de varrimento
const HISTORY_MAX = 60;

type GuideState = 'guide' | 'calibrating' | 'ready' | 'running';

type Props = {
  active: boolean;
};

const MetalDetectorView = ({ active }: Props) => {
  const colors = useThemeColors();
  const { t } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [guideState, setGuideState] = useState<GuideState>('guide');
  const [progress, setProgress] = useState(0);
  const [baseline, setBaseline] = useState(0);
  const [deviation, setDeviation] = useState(0);
  const [µT, setµT] = useState(0);
  const [detected, setDetected] = useState(false);
  const [sensLevel, setSensLevel] = useState(METAL_SENS_DEFAULT);
  const [peak, setPeak] = useState(0);
  const [detections, setDetections] = useState(0);
  const [history, setHistory] = useState<number[]>([]);

  const sens = metalSensitivity(sensLevel);
  const beepEnabled = active && guideState === 'running' && soundAvailable;
  const beepStrength = detected
    ? 1
    : Math.max(0, (deviation - sens.threshold * 0.3) / 100);
  const beepFreq = 280 + Math.pow(Math.min(1, beepStrength), 1.5) * 680;
  const beepInterval = Math.max(30, 900 - Math.pow(Math.min(1, beepStrength), 1.5) * 850);
  useRepetitiveBeep({
    intervalMs: beepInterval,
    frequency: beepFreq,
    durationMs: 28,
    enabled: beepEnabled && beepStrength > 0,
  });

  const needleAnim = useRef(new Animated.Value(0)).current;
  const filteredRef = useRef(0);
  const baselineRef = useRef(0);
  const needleSmoothedRef = useRef(0);
  const detectorSubRef = useRef<ReturnType<typeof magnetometer.subscribe> | null>(null);
  const calSubRef = useRef<ReturnType<typeof magnetometer.subscribe> | null>(null);
  const calCountRef = useRef(0);
  const calSumRef = useRef(0);
  const prevDetectedRef = useRef(false);
  const sensRef = useRef(metalSensitivity(METAL_SENS_DEFAULT));
  const peakRef = useRef(0);
  const detectionsRef = useRef(0);
  const historyRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      detectorSubRef.current?.unsubscribe();
      calSubRef.current?.unsubscribe();
      // setUpdateIntervalForType é global por tipo e o observable é singleton:
      // sem restaurar, a bússola passa a ler o magnetômetro na taxa da
      // detecção até reiniciar o app
      setUpdateIntervalForType(SensorTypes.magnetometer, DEFAULT_SENSOR_INTERVAL);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([loadMetalCalibration(), loadMetalSensitivity()]).then(
      ([cal, savedSens]) => {
        if (cancelled) {
          return;
        }
        setSensLevel(savedSens);
        sensRef.current = metalSensitivity(savedSens);
        if (cal) {
          baselineRef.current = cal.baseline;
          setBaseline(cal.baseline);
          setGuideState('ready');
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    needleAnim.setValue(0);
    Animated.timing(needleAnim, {
      toValue: Math.min(1, Math.max(0, deviation / 100)),
      duration: 140,
      useNativeDriver: false,
    }).start();
  }, [deviation, needleAnim]);

  const startCalibration = useCallback(() => {
    setGuideState('calibrating');
    setProgress(0);
    calCountRef.current = 0;
    calSumRef.current = 0;
    setUpdateIntervalForType(SensorTypes.magnetometer, CAL_INTERVAL);

    calSubRef.current = magnetometer.subscribe({
      next: ({ x, y, z }: { x: number; y: number; z: number }) => {
        const mag = Math.sqrt(x ** 2 + y ** 2 + z ** 2);
        calSumRef.current += mag;
        calCountRef.current += 1;
        const p = Math.min(1, calCountRef.current / CAL_SAMPLES);
        if (calCountRef.current % 4 === 0) setProgress(p);
        if (calCountRef.current >= CAL_SAMPLES) {
          const avg = calSumRef.current / CAL_SAMPLES;
          baselineRef.current = avg;
          setBaseline(avg);
          saveMetalCalibration({ baseline: avg, savedAt: Date.now() }).catch(
            () => {},
          );
          calSubRef.current?.unsubscribe();
          setProgress(1);
          setGuideState('ready');
          setUpdateIntervalForType(SensorTypes.magnetometer, DETECT_INTERVAL);
        }
      },
      error: () => {
        calSubRef.current?.unsubscribe();
        calSubRef.current = null;
        setProgress(0);
        setGuideState('guide');
        setUpdateIntervalForType(SensorTypes.magnetometer, DETECT_INTERVAL);
      },
    });
  }, []);

  const beginDetection = useCallback(() => {
    // a taxa é global por tipo de sensor: sem a definir aqui, com baseline
    // guardada a deteção arrancava com a taxa que o modo anterior deixou
    // (a bússola usa 200 ms) — resposta a metade da velocidade
    setUpdateIntervalForType(SensorTypes.magnetometer, DETECT_INTERVAL);
    filteredRef.current = baselineRef.current;
    needleSmoothedRef.current = 0;
    prevDetectedRef.current = false;
    peakRef.current = 0;
    setPeak(0);
    detectionsRef.current = 0;
    setDetections(0);
    historyRef.current = [];
    setHistory([]);
    setGuideState('running');
  }, []);

  const changeSensitivity = useCallback((level: number) => {
    // a ref é atualizada na hora: o callback do sensor lê dela e esperar
    // pelo re-render deixava o nível velho ativo por mais algumas amostras
    sensRef.current = metalSensitivity(level);
    setSensLevel(level);
    void saveMetalSensitivity(level);
  }, []);

  /**
   * Apaga a linha de base e volta ao guia.
   *
   * "Re-calibrar" refaz a medição, o que exige 32 amostras com o aparelho
   * parado e longe de metal. Isso não resolve o caso em que a calibração ficou
   * boa mas o ambiente mudou (dentro do carro, mesa com objeto de metal, casa
   * nova): aí o que se quer é esquecer a referência antiga, não medir outra. Sem
   * isto a única saída era reinstalar o app — `clearMetalCalibration` existia
   * desde o começo, sem chamador.
   */
  const resetBaseline = useCallback(() => {
    detectorSubRef.current?.unsubscribe();
    detectorSubRef.current = null;
    baselineRef.current = 0;
    setBaseline(0);
    setDetected(false);
    setµT(0);
    setDeviation(0);
    clearMetalCalibration()
      .then(() => setGuideState('guide'))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!active || guideState !== 'running') return;

    detectorSubRef.current = magnetometer.subscribe({
      next: ({ x, y, z }: { x: number; y: number; z: number }) => {
        const raw = Math.sqrt(x ** 2 + y ** 2 + z ** 2);
        const ema = filteredRef.current * FILTER_ALPHA + raw * (1 - FILTER_ALPHA);
        filteredRef.current = ema;

        const cfg = sensRef.current;
        const devRaw = Math.max(
          0,
          ((ema - baselineRef.current) / Math.max(baselineRef.current, 1)) *
            cfg.gain,
        );
        const devClamped = Math.min(100, devRaw);
        needleSmoothedRef.current =
          needleSmoothedRef.current * NEEDLE_ALPHA +
          devClamped * (1 - NEEDLE_ALPHA);

        const isDetected = devClamped >= cfg.threshold;
        if (isDetected && !prevDetectedRef.current) {
          Vibration.vibrate(120);
          detectionsRef.current += 1;
          setDetections(detectionsRef.current);
        }
        prevDetectedRef.current = isDetected;
        setDetected(isDetected);

        // pico da sessão: a agulha suavizada pode não chegar ao limiar num
        // spike rápido ao passar sobre o alvo; o pico guarda o máximo atingido
        if (devClamped > peakRef.current) {
          peakRef.current = devClamped;
          setPeak(Math.round(devClamped));
        }

        if (!isDetected && devClamped < cfg.threshold * 0.6) {
          baselineRef.current += (ema - baselineRef.current) * BASELINE_ADAPT;
        }

        historyRef.current = [
          ...historyRef.current.slice(-(HISTORY_MAX - 1)),
          Math.round(devClamped),
        ];
        setHistory(historyRef.current);

        setµT(Math.round(ema * 10) / 10);
        setDeviation(Math.round(needleSmoothedRef.current * 10) / 10);
      },
      error: () => {
        detectorSubRef.current?.unsubscribe();
        setGuideState('guide');
      },
    });

    return () => {
      detectorSubRef.current?.unsubscribe();
    };
  }, [active, guideState]);

  useEffect(() => {
    if (!active) {
      detectorSubRef.current?.unsubscribe();
      calSubRef.current?.unsubscribe();
      prevDetectedRef.current = false;
      if (guideState === 'running') setGuideState('guide');
      needleAnim.setValue(0);
      setDeviation(0);
      setDetected(false);
      peakRef.current = 0;
      setPeak(0);
      detectionsRef.current = 0;
      setDetections(0);
      historyRef.current = [];
      setHistory([]);
    }
  }, [active, guideState, needleAnim]);

  const needleDeg = needleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-90deg', '90deg'],
  });

  const statusLabel = !active
    ? ''
    : detected
      ? t('md_detected')
      : guideState === 'running'
        ? t('md_clear')
        : '';

  const statusColor = detected ? colors.north : colors.success;

  return (
    <View style={styles.container}>
      {guideState !== 'running' ? (
        <View style={styles.guideWrap}>
          {guideState === 'guide' && (
            <>
              <Text style={styles.guideEmoji}>🧲</Text>
              <Text style={[styles.guideTitle, { color: colors.text }]}>
                {t('md_cal_title')}
              </Text>
              <Text style={[styles.guideHint, { color: colors.textMuted }]}>
                {t('md_cal_step1_hint')}
              </Text>
              <Pressable
                onPress={startCalibration}
                style={[styles.guideButton, { backgroundColor: colors.primary }]}>
                <Text style={[styles.guideButtonText, { color: colors.background }]}>
                  {t('md_cal_start')}
                </Text>
              </Pressable>
            </>
          )}

          {guideState === 'calibrating' && (
            <>
              <ActivityIndicator color={colors.primary} size="large" />
              <Text style={[styles.guideTitle, { color: colors.text, marginTop: spacing.md }]}>
                {t('md_cal_measuring')}
              </Text>
              <View style={styles.progressBar}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.round(progress * 100)}%`, backgroundColor: colors.primary },
                  ]}
                />
              </View>
              <Text style={[styles.guideHint, { color: colors.textMuted }]}>
                {Math.round(progress * 100)}%
              </Text>
            </>
          )}

          {guideState === 'ready' && (
            <>
              <Text style={styles.guideEmoji}>✅</Text>
              <Text style={[styles.guideTitle, { color: colors.text }]}>
                {t('md_cal_done')}
              </Text>
              <View style={[styles.baselineBox, { backgroundColor: colors.surfaceAlt }]}>
                <Text style={[styles.baselineLabel, { color: colors.textMuted }]}>
                  {t('md_baseline')}
                </Text>
                <Text style={[styles.baselineValue, { color: colors.text }]}>
                  {baseline.toFixed(1)} µT
                </Text>
              </View>
              <Pressable
                onPress={beginDetection}
                style={[styles.guideButton, { backgroundColor: colors.primary }]}>
                <Text style={[styles.guideButtonText, { color: colors.background }]}>
                  {t('md_cal_start_detection')}
                </Text>
              </Pressable>
              <Pressable
                onPress={resetBaseline}
                style={[styles.ghostButton, { borderColor: colors.border }]}>
                <Text style={[styles.ghostButtonText, { color: colors.textMuted }]}>
                  {t('md_reset_baseline')}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      ) : (
        <View style={styles.gaugeWrap}>
          <View style={styles.arcContainer}>
            <View style={[styles.arc, { borderColor: colors.border }]} />
            <Animated.View
              style={[
                styles.needle,
                { transform: [{ rotate: needleDeg }] },
              ]}
            />
            <View style={[styles.pivot, { backgroundColor: colors.accent }]} />
          </View>

          <View style={styles.valueRow}>
            <Text style={[styles.valueText, { color: colors.text }]}>
              {µT.toFixed(1)}
            </Text>
            <Text style={[styles.valueUnit, { color: colors.textMuted }]}>µT</Text>
          </View>

          <View style={[styles.statusBadge, { backgroundColor: statusColor + '22' }]}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>
              {statusLabel}
            </Text>
          </View>

          <View style={styles.devBar}>
            <View
              style={[
                styles.devFill,
                {
                  width: `${Math.min(100, deviation)}%`,
                  backgroundColor: statusColor,
                },
              ]}
            />
            {peak > 0 && (
              <View
                style={[
                  styles.peakMark,
                  {
                    left: `${Math.min(100, peak)}%`,
                    backgroundColor: colors.text,
                  },
                ]}
              />
            )}
          </View>

          <View style={styles.statsRow}>
            <Text style={[styles.statsText, { color: colors.textMuted }]}>
              {t('md_peak')}: {peak}
            </Text>
            <Text style={[styles.statsText, { color: colors.textMuted }]}>
              {t('md_detections', { n: detections })}
            </Text>
          </View>

          {history.length >= 2 && (
            <View
              style={[styles.historyBox, { backgroundColor: colors.surfaceAlt }]}
            >
              <Text style={[styles.historyLabel, { color: colors.textMuted }]}>
                {t('md_history')}
              </Text>
              <TrendChart
                data={history}
                color={statusColor}
                height={34}
                min={0}
                max={100}
              />
            </View>
          )}

          <View style={styles.sensWrap}>
            <Text style={[styles.sensLabel, { color: colors.textMuted }]}>
              {t('md_sensitivity')}
            </Text>
            <View style={styles.sensRow}>
              {Array.from({ length: METAL_SENS_MAX }, (_, i) => i + 1).map(
                pos => {
                  // a barra enche da esquerda para a direita: mais cheia =
                  // mais sensível; o nível é o inverso da posição
                  const level = METAL_SENS_MAX + 1 - pos;
                  const on = pos <= METAL_SENS_MAX + 1 - sensLevel;
                  return (
                    <Pressable
                      key={pos}
                      onPress={() => changeSensitivity(level)}
                      hitSlop={6}
                      style={[
                        styles.sensSeg,
                        {
                          backgroundColor: on
                            ? colors.primary
                            : colors.surfaceAlt,
                          borderColor: on ? colors.primary : colors.border,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('md_sensitivity')}: ${level}`}
                      accessibilityState={{ selected: level === sensLevel }}
                    />
                  );
                },
              )}
            </View>
          </View>

          <Text style={[styles.autoText, { color: colors.textMuted }]}>
            ⟳ {t('md_auto')}
          </Text>

          <Pressable
            onPress={startCalibration}
            style={[styles.recalButton, { borderColor: colors.border }]}>
            <Text style={[styles.recalText, { color: colors.text }]}>
              {t('md_recal')}
            </Text>
          </Pressable>
          <Pressable
            onPress={resetBaseline}
            style={[styles.recalButton, { borderColor: colors.border }]}>
            <Text style={[styles.recalText, { color: colors.textMuted }]}>
              {t('md_reset_baseline')}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};

const GAUGE_SIZE = 220;
const ARC_H = GAUGE_SIZE / 2;
const ARC_BORDER = 10;

const createStyles = (_colors: {
  background: string;
  border: string;
  text: string;
  textMuted: string;
  north: string;
  accent: string;
  primary: string;
  surfaceAlt: string;
  success: string;
}) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    guideWrap: {
      alignItems: 'center',
      maxWidth: 320,
    },
    guideEmoji: {
      fontSize: 44,
      marginBottom: spacing.md,
    },
    guideTitle: {
      fontSize: 20,
      fontWeight: '800',
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    guideHint: {
      fontSize: 13,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: spacing.lg,
      paddingHorizontal: spacing.sm,
    },
    guideButton: {
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md,
      borderRadius: radius.full,
    },
    guideButtonText: {
      fontSize: 15,
      fontWeight: '800',
    },
    progressBar: {
      width: 200,
      height: 8,
      borderRadius: 4,
      backgroundColor: 'rgba(255,255,255,0.08)',
      marginTop: spacing.md,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 4,
    },
    baselineBox: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      alignItems: 'center',
      marginBottom: spacing.lg,
    },
    baselineLabel: {
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
    },
    baselineValue: {
      fontSize: 28,
      fontWeight: '900',
      marginTop: spacing.xs,
    },
    gaugeWrap: {
      alignItems: 'center',
      width: GAUGE_SIZE,
    },
    arcContainer: {
      width: GAUGE_SIZE,
      height: ARC_H + 4,
      overflow: 'hidden',
      alignItems: 'center',
    },
    arc: {
      position: 'absolute',
      top: 0,
      width: GAUGE_SIZE,
      height: GAUGE_SIZE,
      borderRadius: GAUGE_SIZE / 2,
      borderWidth: ARC_BORDER,
      borderBottomWidth: 0,
    },
    needle: {
      position: 'absolute',
      bottom: 0,
      left: GAUGE_SIZE / 2 - 1.5,
      width: 3,
      height: ARC_H - 20,
      backgroundColor: '#EF4444',
      borderRadius: 1.5,
      transformOrigin: 'bottom',
    },
    pivot: {
      position: 'absolute',
      bottom: -5,
      left: GAUGE_SIZE / 2 - 7,
      width: 14,
      height: 14,
      borderRadius: 7,
    },
    valueRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      marginTop: spacing.md,
    },
    valueText: {
      fontSize: 34,
      fontWeight: '900',
    },
    valueUnit: {
      fontSize: 14,
      fontWeight: '700',
      marginLeft: spacing.xs,
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      marginTop: spacing.sm,
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginRight: spacing.sm,
    },
    statusText: {
      fontSize: 13,
      fontWeight: '800',
    },
    devBar: {
      width: GAUGE_SIZE,
      height: 6,
      borderRadius: 3,
      backgroundColor: 'rgba(255,255,255,0.08)',
      marginTop: spacing.md,
      overflow: 'hidden',
    },
    devFill: {
      height: '100%',
      borderRadius: 3,
    },
    peakMark: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 2,
      borderRadius: 1,
      marginLeft: -1,
      opacity: 0.9,
    },
    statsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      width: GAUGE_SIZE,
      marginTop: spacing.sm,
    },
    statsText: {
      fontSize: 11,
      fontWeight: '700',
    },
    historyBox: {
      width: GAUGE_SIZE,
      paddingHorizontal: spacing.sm,
      paddingTop: spacing.xs,
      paddingBottom: spacing.sm,
      borderRadius: radius.md,
      marginTop: spacing.sm,
    },
    historyLabel: {
      fontSize: 10,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 1,
      marginBottom: spacing.xs,
    },
    sensWrap: {
      width: GAUGE_SIZE,
      marginTop: spacing.sm,
    },
    sensLabel: {
      fontSize: 10,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 1,
      marginBottom: spacing.xs,
    },
    sensRow: {
      flexDirection: 'row',
      gap: 4,
    },
    sensSeg: {
      flex: 1,
      height: 10,
      borderRadius: 5,
      borderWidth: 1,
    },
    autoText: {
      fontSize: 11,
      fontWeight: '700',
      marginTop: spacing.sm,
    },
    recalButton: {
      marginTop: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
      borderWidth: 1,
    },
    recalText: {
      fontSize: 13,
      fontWeight: '800',
    },
    ghostButton: {
      marginTop: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
      borderWidth: 1,
    },
    ghostButtonText: {
      fontSize: 13,
      fontWeight: '700',
    },
  });

export default MetalDetectorView;
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useThemeColors } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { normalizeHeading, cardinalOf } from '../utils/compass';
import {
  applyConvention,
  meanAngle,
  pushAngleSample,
  verticalAngle,
} from '../utils/height';
import { angleDiff } from '../utils/triangulate';
import {
  loadTheodoliteMarks,
  loadTiltInverted,
  saveTheodoliteMarks,
} from '../services/preferencesService';

type Props = {
  heading: number;
  declination: { enabled: boolean; degrees: number };
  accel: { x: number; y: number; z: number };
};

const RETICLE_R = 110;
// janela de média das capturas de VR: ~1 s à taxa de 5 Hz do acelerómetro
const CAPTURE_N = 5;

const TheodoliteView = ({ heading, declination, accel }: Props) => {
  const colors = useThemeColors();
  const { t } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // o eixo do ângulo vertical depende da orientação do ecrã: congelado no
  // arranque (o useMemo com [] de antes), rodar o telemóvel a meio da
  // medição lia o VR do eixo errado
  const { width, height } = useWindowDimensions();
  const landscape = width > height;

  // convenção de inclinação (#65): algum hardware devolve o sinal trocado ao
  // subir. O HeightView é onde o usuário a descobre e corrige; o teodolito
  // aplica o que está guardado — sem isto era o único modo a ignorá-la, e o
  // ▲/▼ invertia-se com a Altura correta ao lado.
  const [inverted, setInverted] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadTiltInverted().then(v => {
      if (alive) setInverted(v);
    });
    return () => {
      alive = false;
    };
  }, []);

  const vrLive = applyConvention(verticalAngle(accel, landscape), inverted);
  const vr = Math.round(vrLive * 10) / 10;

  // as capturas (HOLD e marcas) gravam a média das últimas leituras, não o
  // instantâneo: à taxa de 5 Hz do acelerómetro, o tremor da mão entrava
  // todo no ΔVR. O ecrã continua a mostrar o valor vivo — só o que se
  // grava é médio.
  const vrSamplesRef = useRef<number[]>([]);
  useEffect(() => {
    vrSamplesRef.current = pushAngleSample(
      vrSamplesRef.current,
      vrLive,
      CAPTURE_N,
    );
  }, [vrLive]);
  const captureVr = useCallback(
    () => Math.round(meanAngle(vrSamplesRef.current) * 10) / 10,
    [],
  );

  const [mode, setMode] = useState<'simple' | 'advanced'>('simple');
  const [held, setHeld] = useState<{ hr: number; vr: number } | null>(null);
  const [markA, setMarkA] = useState<{ hr: number; vr: number } | null>(null);
  const [markB, setMarkB] = useState<{ hr: number; vr: number } | null>(null);

  // as marcas A/B sobrevivem à troca de modo: em campo, ir espreitar a
  // bússola com uma medição feita não pode custar a medição
  useEffect(() => {
    let alive = true;
    void loadTheodoliteMarks().then(({ a, b }) => {
      if (!alive) return;
      setMarkA(a);
      setMarkB(b);
    });
    return () => {
      alive = false;
    };
  }, []);

  // o rumo chega do useSensors já com a declinação aplicada: ligado =
  // geográfico, desligado = magnético. O código antigo calculava as duas
  // referências e usava uma — a outra era sempre código morto.
  const useTrue = declination.enabled;
  const hr = normalizeHeading(heading);

  const displayHr = held ? held.hr : hr;
  const displayVr = held ? held.vr : vr;

  // ΔHR pelo angleDiff já testado (arco mínimo 0–180, trata 359↔1): o
  // min(|normalize|, 360−|normalize|) inline era uma reimplementação à mão
  const deltaHr =
    markA && markB
      ? Math.round(angleDiff(markA.hr, markB.hr) * 10) / 10
      : null;
  const deltaVr =
    markA && markB ? Math.round(Math.abs(markB.vr - markA.vr) * 10) / 10 : null;

  const toggleHold = useCallback(() => {
    const frozen = { hr, vr: captureVr() };
    setHeld(prev => (prev ? null : frozen));
  }, [hr, captureVr]);

  const mark = useCallback(() => {
    // grava o valor exibido: com HOLD ativo as marcas devem refletir o que o
    // usuário está vendo na tela, não o ângulo vivo
    const nextHr = displayHr;
    const nextVr = held ? displayVr : captureVr();
    let nextA = markA;
    let nextB = markB;
    if (markA && !markB) {
      nextB = { hr: nextHr, vr: nextVr };
    } else {
      nextA = { hr: nextHr, vr: nextVr };
      nextB = null;
    }
    setMarkA(nextA);
    setMarkB(nextB);
    void saveTheodoliteMarks({ a: nextA, b: nextB });
    // limpa a janela para a marca seguinte não misturar amostras desta
    vrSamplesRef.current = [];
  }, [displayHr, displayVr, held, markA, markB, captureVr]);

  const clearMarks = useCallback(() => {
    setMarkA(null);
    setMarkB(null);
    void saveTheodoliteMarks({ a: null, b: null });
  }, []);

  const ticks = useMemo(() => {
    const result: { key: number; angle: number }[] = [];
    for (let a = 0; a < 360; a += 30) result.push({ key: a, angle: a });
    return result;
  }, []);

  const cardinal = cardinalOf(displayHr);

  const markLabel = markA
    ? markB
      ? t('th_add_mark')
      : t('th_second_mark')
    : t('th_first_mark');

  return (
    <View style={styles.container}>
      <View style={styles.modeToggle}>
        <Pressable
          onPress={() => setMode('simple')}
          accessibilityRole="radio"
          accessibilityState={{ selected: mode === 'simple' }}
          style={[styles.modeChip, mode === 'simple' && { backgroundColor: colors.primary }]}>
          <Text
            style={[styles.modeChipText, mode === 'simple' && { color: colors.background }]}>
            {t('th_mode_simple')}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setMode('advanced')}
          accessibilityRole="radio"
          accessibilityState={{ selected: mode === 'advanced' }}
          style={[styles.modeChip, mode === 'advanced' && { backgroundColor: colors.primary }]}>
          <Text
            style={[styles.modeChipText, mode === 'advanced' && { color: colors.background }]}>
            {t('th_mode_advanced')}
          </Text>
        </Pressable>
      </View>

      <View style={styles.reticleArea}>
        <View style={[styles.reticleOuter, { borderColor: colors.border }]}>
          {mode === 'advanced' && (
            <>
              <View style={[styles.reticleInner, { borderColor: colors.border }]} />
              {ticks.map(tick => (
                <View
                  key={tick.key}
                  style={[
                    styles.tick,
                    tick.angle % 90 === 0 && styles.tickMajor,
                    {
                      transform: [
                        { rotate: `${tick.angle}deg` },
                        { translateY: -RETICLE_R + 10 },
                        { rotate: `-${tick.angle}deg` },
                      ],
                    },
                  ]}
                />
              ))}
            </>
          )}
          <View
            style={[
              styles.reticleH,
              { backgroundColor: colors.border },
            ]}
          />
          <View
            style={[
              styles.reticleV,
              { backgroundColor: colors.border },
            ]}
          />
          <View style={[styles.reticleDot, { backgroundColor: colors.accent }]} />

          {!held && (
            <View style={styles.aimBox}>
              <Text style={[styles.aimText, { color: colors.text }]}>◎</Text>
            </View>
          )}
        </View>

        <View style={styles.readout}>
          <View style={styles.hrBox}>
            <Text style={[styles.unitLabel, { color: colors.textMuted }]}>HR</Text>
            <Text style={[styles.bigNumber, { color: colors.text }]}>
              {displayHr.toFixed(1)}°
            </Text>
            <Text style={[styles.subLabel, { color: colors.textMuted }]}>
              {cardinal.short} · {useTrue ? t('ui_geo_north') : t('ui_mag_north')} {displayHr.toFixed(1)}°
            </Text>
          </View>
          <View style={[styles.vSep, { backgroundColor: colors.border }]} />
          <View style={styles.vrBox}>
            <Text style={[styles.unitLabel, { color: colors.textMuted }]}>VR</Text>
            <Text style={[styles.bigNumber, { color: colors.text }]}>
              {displayVr.toFixed(1)}°
            </Text>
            <Text style={[styles.subLabel, { color: colors.textMuted }]}>
              {displayVr > 0.5 ? '▲' : displayVr < -0.5 ? '▼' : '●'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.controls}>
        <Pressable
          onPress={toggleHold}
          accessibilityRole="switch"
          accessibilityState={{ checked: held != null }}
          style={[
            styles.ctlButton,
            held && { backgroundColor: colors.warning },
          ]}>
          <Text style={styles.ctlEmoji}>{held ? '🔓' : '🔒'}</Text>
          <Text style={[styles.ctlLabel, { color: colors.text }]}>
            {held ? t('th_release') : t('th_hold')}
          </Text>
        </Pressable>

        <Pressable
          onPress={mark}
          accessibilityRole="button"
          accessibilityLabel={markLabel}
          style={[styles.ctlButton, { backgroundColor: colors.primary + '22' }]}>
          <Text style={styles.ctlEmoji}>📌</Text>
          <Text style={[styles.ctlLabel, { color: colors.text }]}>
            {markLabel}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.marksBox, { backgroundColor: colors.surfaceAlt }]}>
        <View style={styles.markRow}>
          <Text style={[styles.markLabel, { color: colors.textMuted }]}>A</Text>
          <Text style={[styles.markValue, { color: colors.text }]}>
            {markA ? `${markA.hr.toFixed(1)}° / ${markA.vr.toFixed(1)}°` : '—'}
          </Text>
          <Text style={[styles.markLabel, { color: colors.textMuted }]}>B</Text>
          <Text style={[styles.markValue, { color: colors.text }]}>
            {markB ? `${markB.hr.toFixed(1)}° / ${markB.vr.toFixed(1)}°` : '—'}
          </Text>
        </View>
        <View style={styles.markRow}>
          <Text style={[styles.deltaValue, { color: colors.accent }]}>
            ΔHR {deltaHr != null ? `${deltaHr}°` : '—'}
          </Text>
          <Text style={[styles.deltaValue, { color: colors.accent }]}>
            ΔVR {deltaVr != null ? `${deltaVr}°` : '—'}
          </Text>
          {(markA || markB) && (
            <Pressable
              onPress={clearMarks}
              accessibilityRole="button"
              accessibilityLabel={t('th_clear')}
              style={styles.clearButton}>
              <Text style={[styles.clearText, { color: colors.textMuted }]}>
                {t('th_clear')}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
};

const createStyles = (colors: {
  background: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  primary: string;
  warning: string;
  surfaceAlt: string;
}) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.md,
    },
    modeToggle: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.full,
      padding: 3,
    },
    modeChip: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.full,
    },
    modeChipText: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.textMuted,
    },
    reticleArea: {
      alignItems: 'center',
    },
    reticleOuter: {
      width: RETICLE_R * 2,
      height: RETICLE_R * 2,
      borderRadius: RETICLE_R,
      borderWidth: 3,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    reticleInner: {
      position: 'absolute',
      width: RETICLE_R * 1.4,
      height: RETICLE_R * 1.4,
      borderRadius: RETICLE_R * 0.7,
      borderWidth: 1,
    },
    tick: {
      position: 'absolute',
      top: '50%',
      left: '50%',
      width: 2,
      height: 8,
      backgroundColor: colors.border,
      marginTop: -4,
      marginLeft: -1,
    },
    tickMajor: {
      height: 12,
      backgroundColor: colors.accent,
    },
    reticleH: {
      position: 'absolute',
      width: '100%',
      height: 1.5,
    },
    reticleV: {
      position: 'absolute',
      height: '100%',
      width: 1.5,
    },
    reticleDot: {
      position: 'absolute',
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    aimBox: {
      position: 'absolute',
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 2,
      borderColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    aimText: {
      fontSize: 16,
    },
    readout: {
      flexDirection: 'row',
      alignItems: 'stretch',
      marginTop: spacing.lg,
      width: '100%',
      maxWidth: 320,
    },
    hrBox: {
      flex: 2,
      alignItems: 'center',
    },
    vrBox: {
      flex: 1,
      alignItems: 'center',
    },
    vSep: {
      width: 1,
      marginHorizontal: spacing.md,
    },
    unitLabel: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
    },
    bigNumber: {
      fontSize: 32,
      fontWeight: '900',
      marginTop: spacing.xs,
      fontVariant: ['tabular-nums'],
    },
    subLabel: {
      fontSize: 11,
      marginTop: spacing.xs,
    },
    controls: {
      flexDirection: 'row',
      width: '100%',
      maxWidth: 320,
    },
    ctlButton: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      marginHorizontal: spacing.xs,
    },
    ctlEmoji: {
      fontSize: 22,
    },
    ctlLabel: {
      fontSize: 12,
      fontWeight: '700',
      marginTop: spacing.xs,
    },
    marksBox: {
      width: '100%',
      maxWidth: 320,
      borderRadius: radius.md,
      padding: spacing.sm,
    },
    markRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: spacing.xs,
    },
    markLabel: {
      fontSize: 12,
      fontWeight: '800',
      width: 18,
    },
    markValue: {
      fontSize: 13,
      fontWeight: '700',
      flex: 1,
      fontVariant: ['tabular-nums'],
    },
    deltaValue: {
      fontSize: 13,
      fontWeight: '800',
      flex: 1,
      fontVariant: ['tabular-nums'],
    },
    clearButton: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    clearText: {
      fontSize: 12,
      fontWeight: '700',
    },
  });

export default TheodoliteView;
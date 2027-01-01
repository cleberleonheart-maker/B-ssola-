import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Dimensions } from 'react-native';
import { useThemeColors } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { verticalAngle } from '../utils/height';

type Props = {
  accel: { x: number; y: number; z: number };
};

const CAPTURE_N = 15;

const ClinometerView = ({ accel }: Props) => {
  const colors = useThemeColors();
  const { t } = useLanguage();
  const styles = createStyles(colors);

  const [landscape, setLandscape] = useState(
    (() => {
      const { width, height } = Dimensions.get('window');
      return width > height;
    })(),
  );

  useEffect(() => {
    const sub = Dimensions.addEventListener(
      'change',
      ({ window }: { window: { width: number; height: number } }) => {
        setLandscape(window.width > window.height);
      },
    );
    return () => sub.remove();
  }, []);

  const raw = verticalAngle(accel, landscape);
  // Ângulo a partir da vertical (prumo): 0° = alinhado com a gravidade.
  const elevation = raw;
  const fromVertical = 90 - Math.abs(elevation);
  const sign = elevation >= 0 ? 1 : -1;
  const angle = sign * fromVertical;

  const [frozen, setFrozen] = useState(false);
  const [frozenAngle, setFrozenAngle] = useState<number | null>(null);
  const samplesRef = useRef<number[]>([]);

  useEffect(() => {
    samplesRef.current = [
      ...samplesRef.current.slice(-(CAPTURE_N - 1)),
      angle,
    ];
  }, [angle]);

  const mean = samplesRef.current.reduce((a, b) => a + b, 0) / samplesRef.current.length;

  const displayAngle = frozen && frozenAngle != null ? frozenAngle : mean;

  const toggleFreeze = useCallback(() => {
    if (frozen) {
      setFrozen(false);
      setFrozenAngle(null);
    } else {
      setFrozen(true);
      setFrozenAngle(mean);
    }
  }, [frozen, mean]);

  const clear = useCallback(() => {
    setFrozen(false);
    setFrozenAngle(null);
    samplesRef.current = [];
  }, []);

  const direction = displayAngle > 1 ? '▲' : displayAngle < -1 ? '▼' : '●';

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: colors.textMuted }]}>
        {t('clin_title')}
      </Text>

      <View style={[styles.liveBox, { borderColor: colors.border }]}>
        <Text style={[styles.liveAngle, { color: colors.text }]}>
          {displayAngle.toFixed(1)}°
        </Text>
        <Text style={[styles.liveLabel, { color: colors.textMuted }]}>
          {t('clin_live')} {direction}
        </Text>
      </View>

      <Text style={[styles.reference, { color: colors.textMuted }]}>
        {t('clin_plumb')} · 0°
      </Text>

      {frozen && frozenAngle != null && (
        <View style={[styles.frozenBanner, { backgroundColor: colors.surfaceAlt }]}>
          <Text style={[styles.frozenText, { color: colors.accent }]}>
            {t('clin_hold')} {frozenAngle.toFixed(1)}°
          </Text>
          <Pressable onPress={toggleFreeze}>
            <Text style={[styles.frozenUndo, { color: colors.primary }]}>
              {t('clin_release')}
            </Text>
          </Pressable>
        </View>
      )}

      {!frozen && (
        <Pressable
          onPress={toggleFreeze}
          style={[styles.freezeButton, { borderColor: colors.accent }]}>
          <Text style={[styles.freezeText, { color: colors.accent }]}>
            ❄️ {t('clin_hold')}
          </Text>
        </Pressable>
      )}

      <View style={styles.actions}>
        <Pressable
          onPress={clear}
          style={[styles.actionButton, { borderColor: colors.border }]}>
          <Text style={[styles.actionText, { color: colors.text }]}>
            {t('clin_clear')}
          </Text>
        </Pressable>
      </View>

      <Text style={[styles.hint, { color: colors.textMuted }]}>
        {t('clin_hint')}
      </Text>
    </View>
  );
};

const createStyles = (_colors: {
  background: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  primary: string;
  surfaceAlt: string;
}) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
    title: {
      fontSize: 12,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 1,
      marginBottom: spacing.sm,
      textAlign: 'center',
    },
    liveBox: {
      borderWidth: 1,
      borderRadius: radius.full,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xs,
      alignItems: 'center',
    },
    liveAngle: {
      fontSize: 48,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
    },
    liveLabel: {
      fontSize: 11,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 1,
    },
    reference: {
      fontSize: 11,
      fontWeight: '700',
      marginTop: spacing.xs,
      textAlign: 'center',
    },
    frozenBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
    },
    frozenText: {
      fontSize: 12,
      fontWeight: '700',
    },
    frozenUndo: {
      fontSize: 12,
      fontWeight: '800',
    },
    freezeButton: {
      marginTop: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      borderWidth: 1,
    },
    freezeText: {
      fontSize: 12,
      fontWeight: '700',
    },
    actions: {
      flexDirection: 'row',
      marginTop: spacing.md,
      maxWidth: 340,
    },
    actionButton: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
      borderWidth: 1,
    },
    actionText: {
      fontSize: 12,
      fontWeight: '800',
    },
    hint: {
      fontSize: 12,
      textAlign: 'center',
      marginTop: spacing.lg,
      lineHeight: 18,
      maxWidth: 320,
    },
  });

export default ClinometerView;

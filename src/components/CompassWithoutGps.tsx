import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import CompassDial from './CompassDial';
import { useThemeColors } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { usePreferences } from '../screens/hooks/usePreferences';
import { useSensors } from '../screens/hooks/useSensors';
import { cardinalOf, formatAzimuth } from '../utils/compass';

type Props = {
  onAskPermission: () => void;
};

const CompassWithoutGps = ({ onAskPermission }: Props) => {
  const colors = useThemeColors();
  const { t } = useLanguage();
  const { width, height } = useWindowDimensions();
  const { calibrationRef, declinationRef, useMils } = usePreferences();
  const { heading, rotation, sensorError, accelError, magNoise } = useSensors({
    calibrationRef,
    declinationRef,
    t,
  });

  const dialSize = Math.min(width, height) * 0.72;
  const cardinal = useMemo(() => cardinalOf(heading), [heading]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>
        {t('nogps_title')}
      </Text>

      <View style={styles.dialArea}>
        <CompassDial rotation={rotation} size={dialSize} />
      </View>

      <View style={styles.headingBlock}>
        <Text style={[styles.headingBig, { color: colors.text }]}>
          {formatAzimuth(heading, useMils)}
        </Text>
        <Text style={[styles.headingCardinal, { color: colors.textMuted }]}>
          {cardinal.full}
        </Text>
      </View>

      {sensorError ? (
        <Text style={[styles.warning, { color: colors.danger }]}>
          {sensorError}
        </Text>
      ) : null}
      {accelError ? (
        <Text style={[styles.warning, { color: colors.danger }]}>
          {accelError}
        </Text>
      ) : null}
      {magNoise ? (
        <Text style={[styles.warning, { color: colors.warning }]}>
          {t('hq_noisy')}
        </Text>
      ) : null}

      <Text style={[styles.note, { color: colors.textMuted }]}>
        {t('nogps_note')}
      </Text>

      <Pressable
        onPress={onAskPermission}
        style={[styles.button, { backgroundColor: colors.primary }]}
        accessibilityRole="button">
        <Text style={[styles.buttonText, { color: colors.background }]}>
          {t('nogps_ask_again')}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  dialArea: {
    marginTop: spacing.md,
  },
  headingBlock: {
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  headingBig: {
    fontSize: 40,
    fontWeight: '900',
  },
  headingCardinal: {
    fontSize: 15,
    marginTop: 2,
  },
  warning: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  note: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: 19,
  },
  button: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '800',
  },
});

export default CompassWithoutGps;

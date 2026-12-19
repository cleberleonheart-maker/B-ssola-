import React, { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  TextInput,
  Alert,
} from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import {
  parseWaypointImport,
  type WaypointPoint,
} from '../utils/waypointImport';

type Props = {
  onClose: () => void;
  /** Guarda os pontos (o chamador decide o sync); lança em caso de falha. */
  onImport: (points: WaypointPoint[]) => Promise<void>;
};

/**
 * Importar pontos (ideia #140): colar o GeoJSON (ou a lista JSON), ver o que
 * vem lá dentro e só então adicionar. O mesmo desenho em dois passos do
 * ImportDialog das Definições: nada entra sem a pessoa ter lido o que ia
 * entrar.
 *
 * Vive por cima do modal de pontos — é um sobreposto próprio, não um
 * segundo Modal, para o gesto de fechar não fechar os dois de uma vez.
 */
const WaypointImportDialog = ({ onClose, onImport }: Props) => {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const [text, setText] = useState('');
  const [points, setPoints] = useState<WaypointPoint[] | null>(null);
  const [busy, setBusy] = useState(false);

  const check = () => {
    const result = parseWaypointImport(text);
    if (!result.ok) {
      Alert.alert(
        t('wp_import_title'),
        result.error === 'empty' ? t('wp_import_sub') : t('wp_import_bad'),
      );
      return;
    }
    setPoints(result.points);
  };

  const confirm = async () => {
    if (!points || busy) return;
    setBusy(true);
    try {
      await onImport(points);
      onClose();
    } catch {
      Alert.alert(t('wp_import_title'), t('wp_import_bad'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.backdrop}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('a11y_close_dialog')}
      />
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Text style={[styles.title, { color: colors.text }]}>
          {t('wp_import_title')}
        </Text>
        <Text style={[styles.sub, { color: colors.textMuted }]}>
          {t('wp_import_sub')}
        </Text>
        {points === null ? (
          <>
            <TextInput
              multiline
              autoFocus
              value={text}
              onChangeText={setText}
              placeholder={t('wp_import_placeholder')}
              placeholderTextColor={colors.textMuted}
              textAlignVertical="top"
              accessibilityLabel={t('wp_import_placeholder')}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            <View style={styles.actions}>
              <Pressable
                onPress={onClose}
                style={styles.cancel}
                accessibilityRole="button"
                accessibilityLabel={t('backup_cancel')}>
                <Text style={[styles.cancelText, { color: colors.textMuted }]}>
                  {t('backup_cancel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={check}
                disabled={text.trim().length === 0}
                accessibilityRole="button"
                accessibilityLabel={t('wp_import_check')}
                accessibilityState={{ disabled: text.trim().length === 0 }}
                style={[
                  styles.primary,
                  {
                    backgroundColor:
                      text.trim().length > 0 ? colors.primary : colors.surfaceAlt,
                  },
                ]}>
                <Text
                  style={[
                    styles.primaryText,
                    { color: text.trim().length > 0 ? colors.background : colors.textMuted },
                  ]}>
                  {t('wp_import_check')}
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Text style={[styles.sub, { color: colors.text }]}>
              {t('wp_import_found', { n: points.length })}
            </Text>
            <View style={[styles.previewBox, { borderColor: colors.border }]}>
              {points.slice(0, 5).map((point, index) => (
                <Text
                  key={`${point.latitude}-${point.longitude}-${index}`}
                  style={[styles.previewItem, { color: colors.textMuted }]}>
                  📍 {point.name ?? `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`}
                </Text>
              ))}
              {points.length > 5 ? (
                <Text style={[styles.previewItem, { color: colors.textMuted }]}>
                  … +{points.length - 5}
                </Text>
              ) : null}
            </View>
            <View style={styles.actions}>
              <Pressable
                onPress={() => setPoints(null)}
                style={styles.cancel}
                accessibilityRole="button"
                accessibilityLabel={t('backup_back')}>
                <Text style={[styles.cancelText, { color: colors.textMuted }]}>
                  {t('backup_back')}
                </Text>
              </Pressable>
              <Pressable
                onPress={confirm}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={t('wp_import_add', { n: points.length })}
                accessibilityState={{ disabled: busy }}
                style={[styles.primary, { backgroundColor: colors.primary }]}>
                <Text style={[styles.primaryText, { color: colors.background }]}>
                  {t('wp_import_add', { n: points.length })}
                </Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  sub: {
    fontSize: 12,
    marginTop: spacing.xs,
    lineHeight: 17,
  },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    fontSize: 13,
    minHeight: 120,
    marginTop: spacing.md,
  },
  previewBox: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.md,
  },
  previewItem: {
    fontSize: 12,
    paddingVertical: 2,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancel: {
    padding: spacing.sm,
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  primary: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  primaryText: {
    fontSize: 13,
    fontWeight: '800',
  },
});

export default WaypointImportDialog;
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, Alert } from 'react-native';
import { useLanguage } from '../../i18n/LanguageContext';
import { useThemeColors } from '../../theme/ThemeContext';
import { BACKUP_FILE_VERSION } from '../../services/backupService';
import {
  inspectBackup,
  type BackupMode,
  type BackupSummary,
} from '../../services/backupService';
import {
  createTrackId,
  saveTrack,
  type RecordedTrack,
} from '../../services/trackService';
import {
  createWaypointId,
  saveWaypoint,
} from '../../services/waypointsService';
import {
  detectTrackFormat,
  parseTrackImport,
  type TrackImportFormat,
} from '../../utils/trackImport';
import {
  parseWaypointImport,
  type WaypointPoint,
} from '../../utils/waypointImport';
import { primaryAction, styles, themedInput } from './styles';

type TrackPreview = {
  format: TrackImportFormat;
  tracks: RecordedTrack[];
};

type Props = {
  value: string;
  onChange: (text: string) => void;
  onClose: () => void;
  onRestore: (mode: BackupMode) => void;
};

/**
 * A importação tem dois passos (ideia #70). O primeiro é colar o JSON; o
 * segundo mostra o que vem lá dentro — quantos pontos, trilhas e anotações —
 * e pergunta se é para **substituir** o que cá está ou **juntar** sem apagar
 * nada. Antes, o botão Restaurar aplicava logo por cima, e um arquivo trocado
 * apagava dados bons sem dar por isso.
 */
const ImportDialog = ({ value, onChange, onClose, onRestore }: Props) => {
  const { t } = useLanguage();
  const colors = useThemeColors();
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [trackPreview, setTrackPreview] = useState<TrackPreview | null>(null);
  const [waypointPreview, setWaypointPreview] = useState<WaypointPoint[] | null>(
    null,
  );
  const canRestore = value.trim().length > 0;

  const label = (
    key: string,
    fallback: string,
    params?: Record<string, string | number>,
  ) => {
    const text = t(key, params);
    return text === key ? fallback : text;
  };

  const handleInspect = () => {
    // Pontos primeiro (ideia #140): um GeoJSON de pontos não é trilha
    // nenhuma, e o detect de trilhas devolvia "no_points" à sua cara. O que
    // não for ponto segue para as trilhas e, a seguir, para o backup.
    const wpResult = parseWaypointImport(value);
    if (wpResult.ok) {
      setSummary(null);
      setTrackPreview(null);
      setWaypointPreview(wpResult.points);
      return;
    }
    if (detectTrackFormat(value)) {
      const result = parseTrackImport(value, {
        defaultName: label('track_import_default_name', 'Trilha importada'),
      });
      if (!result.ok) {
        Alert.alert(
          label('backup_import_title', 'Importar'),
          label('track_import_bad', 'Não foi possível ler essa trilha.'),
        );
        return;
      }
      setSummary(null);
      setWaypointPreview(null);
      setTrackPreview({ format: result.format, tracks: result.tracks });
      return;
    }
    const result = inspectBackup(value);
    if (!result.ok) {
      Alert.alert(
        t('backup_import_title'),
        result.error === 'unsupported_version'
          ? t('backup_unsupported_version', { version: BACKUP_FILE_VERSION })
          : t('backup_invalid'),
      );
      return;
    }
    setWaypointPreview(null);
    setSummary(result.summary);
  };

  const confirmWaypoints = async () => {
    if (!waypointPreview) return;
    try {
      for (let i = 0; i < waypointPreview.length; i += 1) {
        const point = waypointPreview[i];
        await saveWaypoint({
          id: createWaypointId(),
          name:
            point.name ??
            label('wp_import_default_name', 'Ponto importado {n}', { n: i + 1 }),
          latitude: point.latitude,
          longitude: point.longitude,
          altitude: point.altitude,
          createdAt: Date.now(),
        });
      }
      Alert.alert(
        label('backup_import_title', 'Importar'),
        label('wp_import_ok', '{n} ponto(s) importado(s).', {
          n: waypointPreview.length,
        }),
      );
      onChange('');
      setWaypointPreview(null);
      onClose();
    } catch {
      Alert.alert(
        label('backup_import_title', 'Importar'),
        label('wp_import_bad', 'Não foi possível guardar esses pontos.'),
      );
    }
  };

  const confirmTrack = async () => {
    if (!trackPreview) return;
    try {
      for (const track of trackPreview.tracks) {
        await saveTrack({ ...track, id: createTrackId() });
      }
      Alert.alert(
        label('backup_import_title', 'Importar'),
        label('track_import_ok', '{n} trilha(s) importada(s).', {
          n: trackPreview.tracks.length,
        }),
      );
      onChange('');
      setTrackPreview(null);
      onClose();
    } catch {
      Alert.alert(
        label('backup_import_title', 'Importar'),
        label('track_import_bad', 'Não foi possível guardar essa trilha.'),
      );
    }
  };

  const confirm = (mode: BackupMode) => {
    const actionLabel = mode === 'merge' ? t('backup_merge') : t('backup_replace');
    Alert.alert(
      actionLabel,
      mode === 'merge' ? t('backup_merge_confirm') : t('backup_restore_confirm'),
      [
        { text: t('backup_cancel'), style: 'cancel' },
        { text: actionLabel, onPress: () => onRestore(mode) },
      ],
    );
  };

  return (
    <View style={styles.pinOverlay}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('a11y_close_dialog')}
      />
      <View style={[styles.importCard, { backgroundColor: colors.surface }]}>
        <Text style={[styles.pinTitle, { color: colors.text }]}>
          {t('backup_import_title')}
        </Text>
        {summary == null && trackPreview == null && waypointPreview == null ? (
          <>
            <Text style={[styles.pinSub, { color: colors.textMuted }]}>
              {t('backup_import_sub')}
            </Text>
            <Text style={[styles.pinSub, { color: colors.textMuted }]}>
              {label(
                'track_import_hint',
                'Também aceita trilhas GPX, KML ou GeoJSON — e pontos em GeoJSON.',
              )}
            </Text>
            <TextInput
              multiline
              autoFocus
              value={value}
              onChangeText={onChange}
              style={[styles.importInput, themedInput(colors)]}
              placeholder={t('backup_import_placeholder')}
              placeholderTextColor={colors.textMuted}
              textAlignVertical="top"
            />
            <View style={styles.importActions}>
              <Pressable onPress={onClose} style={styles.pinCancel}>
                <Text style={[styles.pinCancelText, { color: colors.textMuted }]}>
                  {t('backup_cancel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={handleInspect}
                disabled={!canRestore}
                style={[styles.restoreButton, primaryAction(colors, canRestore)]}>
                <Text style={styles.restoreButtonText}>{t('backup_restore')}</Text>
              </Pressable>
            </View>
          </>
        ) : trackPreview ? (
          <>
            <Text style={[styles.pinSub, { color: colors.textMuted }]}>
              {label(
                'track_import_found',
                'Trilha encontrada: {name} ({format})',
                {
                  name: trackPreview.tracks[0].name,
                  format: trackPreview.format.toUpperCase(),
                },
              )}
            </Text>
            <View style={[styles.previewBox, { borderColor: colors.border }]}>
              <PreviewRow
                icon="🥾"
                label={t('backup_preview_tracks', { n: trackPreview.tracks.length })}
                color={colors.text}
              />
              <PreviewRow
                icon="📍"
                label={t('backup_preview_waypoints', {
                  n: trackPreview.tracks.reduce(
                    (total, track) => total + track.points.length,
                    0,
                  ),
                })}
                color={colors.text}
              />
            </View>
            <View style={styles.importActions}>
              <Pressable
                onPress={() => setTrackPreview(null)}
                style={styles.pinCancel}>
                <Text style={[styles.pinCancelText, { color: colors.textMuted }]}>
                  {t('backup_back')}
                </Text>
              </Pressable>
              <Pressable
                onPress={confirmTrack}
                style={[styles.restoreButton, { backgroundColor: colors.primary }]}>
                <Text style={styles.restoreButtonText}>
                  {label('track_import_add', 'Adicionar trilha')}
                </Text>
              </Pressable>
            </View>
          </>
        ) : waypointPreview ? (
          <>
            <Text style={[styles.pinSub, { color: colors.textMuted }]}>
              {label('wp_import_found', '{n} ponto(s) encontrado(s).', {
                n: waypointPreview.length,
              })}
            </Text>
            <View style={[styles.previewBox, { borderColor: colors.border }]}>
              {waypointPreview.slice(0, 5).map((point, index) => (
                <PreviewRow
                  key={`${point.latitude}-${point.longitude}-${index}`}
                  icon="📍"
                  label={
                    point.name ??
                    `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`
                  }
                  color={colors.text}
                />
              ))}
              {waypointPreview.length > 5 ? (
                <PreviewRow
                  icon="…"
                  label={`+${waypointPreview.length - 5}`}
                  color={colors.textMuted}
                />
              ) : null}
            </View>
            <View style={styles.importActions}>
              <Pressable
                onPress={() => setWaypointPreview(null)}
                style={styles.pinCancel}>
                <Text style={[styles.pinCancelText, { color: colors.textMuted }]}>
                  {t('backup_back')}
                </Text>
              </Pressable>
              <Pressable
                onPress={confirmWaypoints}
                style={[styles.restoreButton, { backgroundColor: colors.primary }]}>
                <Text style={styles.restoreButtonText}>
                  {label('wp_import_add', 'Adicionar {n} ponto(s)', {
                    n: waypointPreview.length,
                  })}
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Text style={[styles.pinSub, { color: colors.textMuted }]}>
              {t('backup_preview_title')}
            </Text>
            <View style={[styles.previewBox, { borderColor: colors.border }]}>
              <PreviewRow
                icon="📍"
                label={t('backup_preview_waypoints', {
                  n: summary?.waypoints ?? 0,
                })}
                color={colors.text}
              />
              <PreviewRow
                icon="🥾"
                label={t('backup_preview_tracks', { n: summary?.tracks ?? 0 })}
                color={colors.text}
              />
              <PreviewRow
                icon="📝"
                label={t('backup_preview_notes', { n: summary?.notes ?? 0 })}
                color={colors.text}
              />
            </View>
            <Text style={[styles.previewHint, { color: colors.textMuted }]}>
              {t('backup_preview_settings')}
            </Text>
            <Text style={[styles.previewHint, { color: colors.textMuted }]}>
              {t('backup_notes_hint')}
            </Text>
            <View style={styles.importActions}>
              <Pressable onPress={() => confirm('merge')} style={[styles.mergeButton, { borderColor: colors.border }]}>
                <Text style={[styles.mergeButtonText, { color: colors.text }]}>
                  {t('backup_merge')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => confirm('replace')}
                style={[styles.restoreButton, { backgroundColor: colors.primary }]}>
                <Text style={styles.restoreButtonText}>{t('backup_replace')}</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => setSummary(null)} style={styles.backButton}>
              <Text style={[styles.backButtonText, { color: colors.textMuted }]}>
                ‹ {t('backup_back')}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
};

const PreviewRow = ({
  icon,
  label,
  color,
}: {
  icon: string;
  label: string;
  color: string;
}) => (
  <View style={styles.previewRow}>
    <Text style={styles.previewIcon}>{icon}</Text>
    <Text style={[styles.previewLabel, { color }]}>{label}</Text>
  </View>
);

export default ImportDialog;

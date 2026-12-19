import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  TextInput,
  Share,
} from 'react-native';
import Modal from './ChristmasModal';
import WaypointImportDialog from './WaypointImportDialog';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { haversine, initialBearing, formatDistance } from '../utils/geo';
import { formatAltitude } from '../utils/units';
import { formatTime } from '../utils/compass';
import { buildWaypointUrl, type WaypointPoint } from '../utils/waypointImport';
import type { Waypoint } from '../services/waypointsService';
import {
  getGeofenceHistory,
  type GeofenceEvent,
  type GeofenceFailure,
} from '../services/geofenceService';
import type { GeofenceStatus } from '../screens/hooks/useWaypoints';
import {
  DEFAULT_FENCE,
  FENCE_MAX_RADIUS_M,
  FENCE_MIN_RADIUS_M,
  FENCE_RADIUS_STEP_M,
  clampFenceRadius,
  formatClockMinutes,
  normalizeFence,
  parseClockMinutes,
  resolveFenceRadius,
  type WaypointFence,
} from '../utils/geofence';

type Props = {
  visible: boolean;
  onClose: () => void;
  waypoints: Waypoint[];
  latitude: number;
  longitude: number;
  hasFix: boolean;
  activeId: string | null;
  pinnedId: string | null;
  geofenceIssues: GeofenceFailure[];
  geofenceStatus: GeofenceStatus;
  activeGeofenceCount: number;
  onRequestNotificationPermission: () => void;
  onRequestBackgroundLocation: () => void;
  onOpenLocationSettings: () => void;
  onActivate: (id: string | null) => void;
  onPin: (id: string | null) => void;
  onAdd: (name: string) => void;
  onDelete: (id: string) => void;
  /** Grava as regras da cerca de um ponto (ideia #137). */
  onUpdateFence: (id: string, fence: WaypointFence | null) => void;
  /** Guarda pontos vindos de fora, em lote (ideia #140). */
  onImportPoints: (points: WaypointPoint[]) => Promise<void>;
};

const ISSUE_KEYS: Record<GeofenceFailure, string> = {
  unsupported: 'gf_issue_unsupported',
  no_play_services: 'gf_issue_no_play_services',
  no_permission: 'gf_issue_no_permission',
  no_background_permission: 'gf_issue_no_background_permission',
  notification_denied: 'gf_issue_notification_denied',
  notification_blocked: 'gf_issue_notification_blocked',
  too_many: 'gf_issue_too_many',
  too_many_no_fix: 'gf_issue_too_many_no_fix',
  too_frequent: 'gf_issue_too_frequent',
  geofence_not_available: 'gf_issue_geofence_not_available',
  invalid_waypoint: 'gf_issue_invalid_waypoint',
  timeout: 'gf_issue_timeout',
  native_error: 'gf_issue_native_error',
};

/** Rótulo de um evento do histórico: hoje só a hora, mais velho a data. */
const whenLabel = (ts: number): string => {
  const when = new Date(ts);
  const now = new Date();
  const sameDay =
    when.getFullYear() === now.getFullYear() &&
    when.getMonth() === now.getMonth() &&
    when.getDate() === now.getDate();
  if (sameDay) return formatTime(ts);
  const dd = String(when.getDate()).padStart(2, '0');
  const mm = String(when.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm} ${formatTime(ts)}`;
};

/** O rascunho do editor de cerca: os campos de texto à espera de aplicação. */
type EditorState = {
  id: string;
  from: string;
  to: string;
  text: string;
};

const WaypointModal = ({
  visible,
  onClose,
  waypoints,
  latitude,
  longitude,
  hasFix,
  activeId,
  pinnedId,
  geofenceIssues,
  geofenceStatus,
  activeGeofenceCount,
  onRequestNotificationPermission,
  onRequestBackgroundLocation,
  onOpenLocationSettings,
  onActivate,
  onPin,
  onAdd,
  onDelete,
  onUpdateFence,
  onImportPoints,
}: Props) => {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const styles = createStyles();
  const [name, setName] = useState('');
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<GeofenceEvent[] | null>(null);
  const [importVisible, setImportVisible] = useState(false);

  const rows = useMemo(
    () =>
      waypoints.map(wp => {
        if (!hasFix) return { wp, distance: null, bearing: null };
        const distance = haversine(latitude, longitude, wp.latitude, wp.longitude);
        const bearing = initialBearing(latitude, longitude, wp.latitude, wp.longitude);
        return { wp, distance, bearing };
      }),
    [waypoints, latitude, longitude, hasFix],
  );

  const canSave = name.trim().length > 0 && hasFix;

  const add = () => {
    if (!canSave) return;
    onAdd(name.trim());
    setName('');
  };

  /** As regras guardadas de um ponto, já normalizadas (ou o padrão). */
  const fenceOf = (wp: Waypoint): WaypointFence | null => normalizeFence(wp.fence);

  /**
   * Aplica uma mudança às regras do ponto. O resultado passa de volta pelo
   * `normalizeFence`: tudo no padrão volta a `null`, para o ponto ficar
   * visivelmente "sem cerca personalizada".
   */
  const applyFence = (wp: Waypoint, patch: Partial<WaypointFence>) => {
    const base = fenceOf(wp) ?? DEFAULT_FENCE;
    onUpdateFence(wp.id, normalizeFence({ ...base, ...patch }));
  };

  const changeRadius = (wp: Waypoint, delta: number) => {
    const next = clampFenceRadius(resolveFenceRadius(fenceOf(wp)) + delta);
    applyFence(wp, { radius: next });
  };

  const toggleExit = (wp: Waypoint) => {
    applyFence(wp, { notifyExit: !(fenceOf(wp)?.notifyExit ?? false) });
  };

  const clearWindow = (wp: Waypoint) => {
    setEditor(prev => (prev ? { ...prev, from: '', to: '' } : prev));
    applyFence(wp, { windowStartMin: null, windowEndMin: null });
  };

  /**
   * Aplica a janela do rascunho. As duas horas juntas ou as duas vazias —
   * meia hora só não é janela, e guardar metades é como se perde o aviso.
   */
  const applyWindow = (wp: Waypoint) => {
    if (!editor || editor.id !== wp.id) return;
    const fromEmpty = editor.from.trim().length === 0;
    const toEmpty = editor.to.trim().length === 0;
    if (fromEmpty && toEmpty) {
      applyFence(wp, { windowStartMin: null, windowEndMin: null });
      return;
    }
    const from = parseClockMinutes(editor.from);
    const to = parseClockMinutes(editor.to);
    if (from === null || to === null) return;
    applyFence(wp, { windowStartMin: from, windowEndMin: to });
  };

  const applyText = (wp: Waypoint) => {
    if (!editor || editor.id !== wp.id) return;
    const trimmed = editor.text.trim();
    applyFence(wp, { text: trimmed.length > 0 ? trimmed : null });
  };

  const openEditor = (wp: Waypoint) => {
    if (editor?.id === wp.id) {
      setEditor(null);
      return;
    }
    const fence = fenceOf(wp);
    setEditor({
      id: wp.id,
      from:
        fence?.windowStartMin != null
          ? formatClockMinutes(fence.windowStartMin)
          : '',
      to: fence?.windowEndMin != null ? formatClockMinutes(fence.windowEndMin) : '',
      text: fence?.text ?? '',
    });
  };

  const toggleHistory = () => {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (next) {
      // Relê cada vez que abre: o histórico pode ter crescido com o tempo.
      setHistory(null);
      getGeofenceHistory().then(setHistory).catch(() => setHistory([]));
    }
  };

  const inputStyle = [
    styles.fenceInput,
    {
      backgroundColor: colors.surfaceAlt,
      borderColor: colors.border,
      color: colors.text,
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('a11y_close_dialog')}>
        <Pressable
          style={[styles.card, { backgroundColor: colors.surface }]}
          onPress={() => {}}
          accessible={false}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{t('ui_wp_title')}</Text>
            <Pressable
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel={t('a11y_close')}>
              <Text style={[styles.closeText, { color: colors.textMuted }]}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.addRow}>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={t('ui_wp_name_placeholder')}
              placeholderTextColor={colors.textMuted}
              onSubmitEditing={add}
              accessibilityLabel={t('ui_wp_name_placeholder')}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            <Pressable
              onPress={add}
              disabled={!canSave}
              accessibilityRole="button"
              accessibilityLabel={t('ui_wp_save')}
              accessibilityState={{ disabled: !canSave }}
              style={[
                styles.addButton,
                { backgroundColor: canSave ? colors.primary : colors.surfaceAlt },
              ]}>
              <Text style={[styles.addButtonText, { color: canSave ? colors.background : colors.textMuted }]}>
                {t('ui_wp_save')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setImportVisible(true)}
              accessibilityRole="button"
              accessibilityLabel={t('wp_import_button')}
              style={[styles.importButton, { borderColor: colors.border }]}>
              <Text style={[styles.importButtonText, { color: colors.primary }]}>
                📥
              </Text>
            </Pressable>
          </View>

          {geofenceIssues.length > 0 ? (
            <View
              accessibilityLiveRegion="polite"
              style={[styles.geofencePanel, { borderColor: colors.warning }]}>
              <Text
                accessibilityRole="header"
                style={[styles.geofenceTitle, { color: colors.warning }]}>
                ⚠ {t('gf_issues_title')}
              </Text>
              {geofenceIssues.map(issue => (
                <Text
                  key={issue}
                  accessibilityLiveRegion="polite"
                  style={[styles.geofenceIssue, { color: colors.text }]}>
                  • {t(ISSUE_KEYS[issue])}
                </Text>
              ))}
              <View style={styles.geofenceActions}>
                {geofenceIssues.includes('notification_denied') && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('gf_allow_notifications')}
                    onPress={onRequestNotificationPermission}
                    style={styles.geofenceAction}>
                    <Text style={[styles.geofenceActionText, { color: colors.primary }]}>
                      {t('gf_allow_notifications')}
                    </Text>
                  </Pressable>
                )}
                {geofenceIssues.includes('no_background_permission') && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('gf_allow_background')}
                    onPress={onRequestBackgroundLocation}
                    style={styles.geofenceAction}>
                    <Text style={[styles.geofenceActionText, { color: colors.primary }]}>
                      {t('gf_allow_background')}
                    </Text>
                  </Pressable>
                )}
                {(geofenceIssues.includes('no_background_permission') ||
                  geofenceIssues.includes('no_permission') ||
                  geofenceIssues.includes('notification_denied') ||
                  geofenceIssues.includes('notification_blocked')) && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('gf_open_settings')}
                    onPress={onOpenLocationSettings}
                    style={styles.geofenceAction}>
                    <Text style={[styles.geofenceActionText, { color: colors.primary }]}>
                      {t('gf_open_settings')}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          ) : geofenceStatus === 'syncing' ? (
            <Text style={[styles.geofenceActive, { color: colors.textMuted }]}>
              ⟳ {t('gf_status_syncing')}
            </Text>
          ) : geofenceStatus === 'ready' && activeGeofenceCount > 0 ? (
            <Text style={[styles.geofenceActive, { color: colors.success }]}>
              ✓ {t('gf_status_active', { count: activeGeofenceCount })}
            </Text>
          ) : null}

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {rows.length === 0 ? (
              <Text style={[styles.empty, { color: colors.textMuted }]}>
                {t('wp_none_saved')}
              </Text>
            ) : (
              rows.map(({ wp, distance, bearing }) => {
                const active = wp.id === activeId;
                const pinned = wp.id === pinnedId;
                const editing = editor?.id === wp.id;
                const fence = fenceOf(wp);
                const radiusNow = resolveFenceRadius(fence);
                return (
                  <View key={wp.id}>
                    <View
                      style={[
                        styles.row,
                        {
                          borderColor: active
                            ? colors.success
                            : pinned
                            ? colors.primary
                            : colors.border,
                          backgroundColor:
                            active || pinned ? colors.surfaceAlt : colors.surface,
                        },
                      ]}>
                      <Pressable
                        style={styles.rowMain}
                        onPress={() => onActivate(active ? null : wp.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={wp.name}>
                        <Text style={[styles.rowName, { color: colors.text }]}>
                          {wp.name}
                        </Text>
                        <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                          {distance != null
                            ? t('wp_distance_label', { distance: formatDistance(distance), deg: Math.round(bearing ?? 0) })
                            : '—'}
                          {wp.altitude != null ? ` · ${formatAltitude(wp.altitude)}` : ''}
                        </Text>
                        {active && (
                          <Text style={[styles.activeTag, { color: colors.success }]}>
                            {t('wp_active_tag')}
                          </Text>
                        )}
                        {pinned && (
                          <Text style={[styles.pinnedTag, { color: colors.primary }]}>
                            {t('wp_pinned_tag')}
                          </Text>
                        )}
                      </Pressable>
                      <Pressable
                        onPress={() => onPin(pinned ? null : wp.id)}
                        accessibilityRole="switch"
                        accessibilityLabel={pinned ? t('wp_unpin_virtual') : t('wp_pin_virtual')}
                        accessibilityState={{ checked: pinned }}
                        style={[
                          styles.pinButton,
                          { borderColor: pinned ? colors.primary : colors.border },
                        ]}>
                        <Text
                          style={[
                            styles.pinText,
                            { color: pinned ? colors.primary : colors.textMuted },
                          ]}>
                          📌
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => openEditor(wp)}
                        accessibilityRole="button"
                        accessibilityLabel={t('gf_fence_button')}
                        accessibilityState={{ expanded: editing }}
                        style={[
                          styles.pinButton,
                          { borderColor: editing ? colors.primary : colors.border },
                        ]}>
                        <Text
                          style={[
                            styles.pinText,
                            { color: editing ? colors.primary : colors.textMuted },
                          ]}>
                          ⚙
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          // A ligação leva o ponto para fora (ideia #140):
                          // quem a receber com a app instalada é convidado
                          // a guardá-lo; sem a app, é texto com coordenadas.
                          Share.share({
                            message: buildWaypointUrl(wp),
                          }).catch(() => {});
                        }}
                        style={styles.shareButton}
                        accessibilityRole="button"
                        accessibilityLabel={t('wp_share')}>
                        <Text style={[styles.deleteText, { color: colors.textMuted }]}>🔗</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => onDelete(wp.id)}
                        style={styles.deleteButton}
                        accessibilityRole="button"
                        accessibilityLabel={t('a11y_delete_waypoint')}>
                        <Text style={[styles.deleteText, { color: colors.danger }]}>🗑</Text>
                      </Pressable>
                    </View>

                    {editing && editor ? (
                      <View
                        style={[styles.fenceEditor, { borderColor: colors.border }]}>
                        <Text style={[styles.fenceLabel, { color: colors.textMuted }]}>
                          {t('gf_fence_radius')}
                        </Text>
                        <View style={styles.stepperRow}>
                          <Pressable
                            onPress={() => changeRadius(wp, -FENCE_RADIUS_STEP_M)}
                            disabled={radiusNow <= FENCE_MIN_RADIUS_M}
                            accessibilityRole="button"
                            accessibilityLabel={t('gf_fence_radius_minus')}
                            accessibilityState={{
                              disabled: radiusNow <= FENCE_MIN_RADIUS_M,
                            }}
                            style={[
                              styles.stepperButton,
                              { borderColor: colors.border },
                              radiusNow <= FENCE_MIN_RADIUS_M && styles.stepperOff,
                            ]}>
                            <Text style={[styles.stepperText, { color: colors.text }]}>
                              −
                            </Text>
                          </Pressable>
                          <Text style={[styles.stepperValue, { color: colors.text }]}>
                            {t('gf_fence_meters', { n: radiusNow })}
                          </Text>
                          <Pressable
                            onPress={() => changeRadius(wp, FENCE_RADIUS_STEP_M)}
                            disabled={radiusNow >= FENCE_MAX_RADIUS_M}
                            accessibilityRole="button"
                            accessibilityLabel={t('gf_fence_radius_plus')}
                            accessibilityState={{
                              disabled: radiusNow >= FENCE_MAX_RADIUS_M,
                            }}
                            style={[
                              styles.stepperButton,
                              { borderColor: colors.border },
                              radiusNow >= FENCE_MAX_RADIUS_M && styles.stepperOff,
                            ]}>
                            <Text style={[styles.stepperText, { color: colors.text }]}>
                              +
                            </Text>
                          </Pressable>
                        </View>

                        <Pressable
                          onPress={() => toggleExit(wp)}
                          accessibilityRole="switch"
                          accessibilityLabel={t('gf_fence_exit')}
                          accessibilityState={{
                            checked: fence?.notifyExit === true,
                          }}
                          style={styles.fenceSwitchRow}>
                          <Text style={[styles.fenceSwitch, { color: colors.text }]}>
                            {fence?.notifyExit === true ? '☑' : '☐'} {t('gf_fence_exit')}
                          </Text>
                        </Pressable>

                        <Text style={[styles.fenceLabel, { color: colors.textMuted }]}>
                          {t('gf_fence_window')}
                        </Text>
                        <View style={styles.windowRow}>
                          <Text style={[styles.windowLabel, { color: colors.textMuted }]}>
                            {t('gf_fence_window_from')}
                          </Text>
                          <TextInput
                            value={editor.from}
                            onChangeText={value =>
                              setEditor(prev => (prev ? { ...prev, from: value } : prev))
                            }
                            onSubmitEditing={() => applyWindow(wp)}
                            onBlur={() => applyWindow(wp)}
                            placeholder="HH:MM"
                            placeholderTextColor={colors.textMuted}
                            accessibilityLabel={t('gf_fence_window_from')}
                            style={inputStyle}
                          />
                          <Text style={[styles.windowLabel, { color: colors.textMuted }]}>
                            {t('gf_fence_window_to')}
                          </Text>
                          <TextInput
                            value={editor.to}
                            onChangeText={value =>
                              setEditor(prev => (prev ? { ...prev, to: value } : prev))
                            }
                            onSubmitEditing={() => applyWindow(wp)}
                            onBlur={() => applyWindow(wp)}
                            placeholder="HH:MM"
                            placeholderTextColor={colors.textMuted}
                            accessibilityLabel={t('gf_fence_window_to')}
                            style={inputStyle}
                          />
                          <Pressable
                            onPress={() => clearWindow(wp)}
                            accessibilityRole="button"
                            accessibilityLabel={t('gf_fence_window_always')}
                            style={[styles.stepperButton, { borderColor: colors.border }]}>
                            <Text style={[styles.stepperText, { color: colors.text }]}>
                              {t('gf_fence_window_always')}
                            </Text>
                          </Pressable>
                        </View>
                        <Text style={[styles.fenceHint, { color: colors.textMuted }]}>
                          {t('gf_fence_window_hint')}
                        </Text>

                        <Text style={[styles.fenceLabel, { color: colors.textMuted }]}>
                          {t('gf_fence_text')}
                        </Text>
                        <TextInput
                          value={editor.text}
                          onChangeText={value =>
                            setEditor(prev => (prev ? { ...prev, text: value } : prev))
                          }
                          onSubmitEditing={() => applyText(wp)}
                          onBlur={() => applyText(wp)}
                          placeholder={t('gf_fence_text_placeholder')}
                          placeholderTextColor={colors.textMuted}
                          accessibilityLabel={t('gf_fence_text')}
                          style={inputStyle}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}

            <View style={styles.historySection}>
              <Pressable
                onPress={toggleHistory}
                accessibilityRole="button"
                accessibilityLabel={historyOpen ? t('gf_history_hide') : t('gf_history_show')}
                accessibilityState={{ expanded: historyOpen }}
                style={styles.historyToggle}>
                <Text style={[styles.historyToggleText, { color: colors.primary }]}>
                  {historyOpen ? t('gf_history_hide') : t('gf_history_show')}
                </Text>
              </Pressable>
              {historyOpen ? (
                history === null ? (
                  <Text style={[styles.historyEmpty, { color: colors.textMuted }]}>
                    ⟳
                  </Text>
                ) : history.length === 0 ? (
                  <Text style={[styles.historyEmpty, { color: colors.textMuted }]}>
                    {t('gf_history_empty')}
                  </Text>
                ) : (
                  history.slice(0, 30).map((event, index) => (
                    <View
                      key={`${event.id}-${event.at}-${index}`}
                      style={styles.historyRow}>
                      <Text style={[styles.historyName, { color: colors.text }]}>
                        {event.name.length > 0 ? event.name : '—'}
                      </Text>
                      <Text style={[styles.historyMeta, { color: colors.textMuted }]}>
                        {event.type === 'exit' ? t('gf_history_exit') : t('gf_history_enter')}{' '}
                        · {whenLabel(event.at)}
                        {event.accuracy != null
                          ? ` · ${t('gf_history_accuracy', { n: Math.round(event.accuracy) })}`
                          : ''}
                        {event.battery != null
                          ? ` · ${t('gf_history_battery', { n: event.battery })}`
                          : ''}
                      </Text>
                    </View>
                  ))
                )
              ) : null}
            </View>
          </ScrollView>
        </Pressable>
        {importVisible ? (
          <WaypointImportDialog
            onClose={() => setImportVisible(false)}
            onImport={onImportPoints}
          />
        ) : null}
      </Pressable>
    </Modal>
  );
};

const createStyles = () =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'flex-end',
    },
    card: {
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      padding: spacing.lg,
      paddingBottom: spacing.xl,
      maxHeight: '80%',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
    },
    title: {
      fontSize: 20,
      fontWeight: '800',
    },
    closeButton: {
      padding: spacing.sm,
    },
    closeText: {
      fontSize: 18,
    },
    addRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    input: {
      flex: 1,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 15,
      marginRight: spacing.sm,
    },
    addButton: {
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    addButtonText: {
      fontSize: 14,
      fontWeight: '800',
    },
    importButton: {
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginLeft: spacing.sm,
    },
    importButtonText: {
      fontSize: 14,
    },
    shareButton: {
      padding: spacing.sm,
    },
    geofencePanel: {
      borderWidth: 1,
      borderRadius: radius.md,
      padding: spacing.md,
      marginTop: spacing.md,
    },
    geofenceTitle: {
      fontSize: 14,
      fontWeight: '800',
      marginBottom: spacing.xs,
    },
    geofenceIssue: {
      fontSize: 13,
      lineHeight: 19,
    },
    geofenceActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
      marginTop: spacing.sm,
    },
    geofenceAction: {
      paddingVertical: spacing.xs,
    },
    geofenceActionText: {
      fontSize: 13,
      fontWeight: '800',
    },
    geofenceActive: {
      fontSize: 13,
      fontWeight: '700',
      marginTop: spacing.md,
    },
    list: {
      marginTop: spacing.md,
    },
    empty: {
      textAlign: 'center',
      paddingVertical: spacing.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    rowMain: {
      flex: 1,
    },
    rowName: {
      fontSize: 15,
      fontWeight: '800',
    },
    rowMeta: {
      fontSize: 12,
      marginTop: 3,
    },
    activeTag: {
      fontSize: 11,
      fontWeight: '800',
      marginTop: 4,
    },
    pinnedTag: {
      fontSize: 11,
      fontWeight: '800',
      marginTop: 2,
    },
    pinButton: {
      borderWidth: 1,
      borderRadius: radius.full,
      padding: spacing.sm,
      marginRight: spacing.sm,
    },
    pinText: {
      fontSize: 14,
    },
    deleteButton: {
      padding: spacing.sm,
    },
    deleteText: {
      fontSize: 16,
    },
    fenceEditor: {
      borderWidth: 1,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.sm,
      marginTop: -spacing.xs,
    },
    fenceLabel: {
      fontSize: 12,
      fontWeight: '800',
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
    },
    stepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    stepperButton: {
      borderWidth: 1,
      borderRadius: radius.full,
      minWidth: 44,
      alignItems: 'center',
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    stepperOff: {
      opacity: 0.4,
    },
    stepperText: {
      fontSize: 15,
      fontWeight: '800',
    },
    stepperValue: {
      fontSize: 15,
      fontWeight: '800',
      minWidth: 70,
      textAlign: 'center',
    },
    fenceSwitchRow: {
      marginTop: spacing.sm,
      paddingVertical: spacing.xs,
    },
    fenceSwitch: {
      fontSize: 14,
    },
    windowRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      flexWrap: 'wrap',
    },
    windowLabel: {
      fontSize: 12,
      marginHorizontal: spacing.xs,
    },
    fenceInput: {
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      fontSize: 14,
      minWidth: 76,
    },
    fenceHint: {
      fontSize: 11,
      marginTop: spacing.xs,
    },
    historySection: {
      marginTop: spacing.md,
      borderTopWidth: 1,
      paddingTop: spacing.sm,
    },
    historyToggle: {
      paddingVertical: spacing.xs,
    },
    historyToggleText: {
      fontSize: 13,
      fontWeight: '800',
    },
    historyEmpty: {
      fontSize: 12,
      marginTop: spacing.xs,
    },
    historyRow: {
      marginTop: spacing.sm,
    },
    historyName: {
      fontSize: 13,
      fontWeight: '800',
    },
    historyMeta: {
      fontSize: 12,
      marginTop: 2,
    },
  });

export default WaypointModal;
import React, { useEffect, useMemo, useState } from 'react';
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
import RouteModal from './RouteModal';
import WaypointImportDialog from './WaypointImportDialog';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { haversine, initialBearing, formatDistance } from '../utils/geo';
import { formatAltitude } from '../utils/units';
import { formatTime } from '../utils/compass';
import { buildWaypointUrl, type WaypointPoint } from '../utils/waypointImport';
import {
  NO_GROUP,
  filterWaypoints,
  listWaypointGroups,
  normalizeGroupName,
} from '../utils/waypointGroups';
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
import type { Route } from '../utils/route';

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
  /** Move os pontos selecionados para um grupo (ideia #131); `null` = sem grupo. */
  onSetGroups: (ids: string[], group: string | null) => Promise<void>;
  /** Apaga os pontos selecionados de uma vez (ideia #131). */
  onRemoveMany: (ids: string[]) => Promise<void>;
  /** Guarda pontos vindos de fora, em lote (ideia #140). */
  onImportPoints: (points: WaypointPoint[]) => Promise<void>;
  /** Rotas salvas (ideia #133). */
  routes: Route[];
  /** ID da rota ativa. */
  activeRouteId: string | null;
  /** Cria uma rota a partir de waypoints selecionados. */
  onCreateRoute: (name: string | null, waypointIds: string[]) => Promise<void>;
  /** Define (ou limpa) a rota ativa. */
  onActivateRoute: (id: string | null) => Promise<void>;
  /** Remove uma rota. */
  onDeleteRoute: (id: string) => Promise<void>;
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
  onSetGroups,
  onRemoveMany,
  onImportPoints,
  routes,
  activeRouteId,
  onCreateRoute,
  onActivateRoute,
  onDeleteRoute,
}: Props) => {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const styles = createStyles();
  const [name, setName] = useState('');
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<GeofenceEvent[] | null>(null);
  const [importVisible, setImportVisible] = useState(false);
  // Ideia #131: busca, grupos e seleção em massa.
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveDraft, setMoveDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Ideia #133: rota com vários waypoints.
  const [routeVisible, setRouteVisible] = useState(false);
  const [routeName, setRouteName] = useState('');

  // Ao fechar, a lista volta ao estado simples: sem filtro, sem seleção.
  useEffect(() => {
    if (visible) return;
    setQuery('');
    setGroupFilter(null);
    setSelectMode(false);
    setSelectedIds([]);
    setMoveOpen(false);
    setMoveDraft('');
    setConfirmDelete(false);
  }, [visible]);

  const groups = useMemo(() => listWaypointGroups(waypoints), [waypoints]);

  const rows = useMemo(
    () =>
      filterWaypoints(waypoints, query, groupFilter).map(wp => {
        if (!hasFix) return { wp, distance: null, bearing: null };
        const distance = haversine(latitude, longitude, wp.latitude, wp.longitude);
        const bearing = initialBearing(latitude, longitude, wp.latitude, wp.longitude);
        return { wp, distance, bearing };
      }),
    [waypoints, query, groupFilter, latitude, longitude, hasFix],
  );

  const toggleSelected = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  };

  const exitSelection = () => {
    setSelectMode(false);
    setSelectedIds([]);
    setMoveOpen(false);
    setMoveDraft('');
    setConfirmDelete(false);
  };

  /** Aplica o grupo aos selecionados e sai do modo de seleção. */
  const applyMove = (group: string | null) => {
    if (selectedIds.length === 0) return;
    void onSetGroups(selectedIds, group);
    exitSelection();
  };

  const confirmMoveDraft = () => {
    const group = normalizeGroupName(moveDraft);
    if (group === null) return;
    applyMove(group);
  };

  /** Apagar em massa é de dois toques: o primeiro arma, o segundo apaga. */
  const confirmBulkDelete = () => {
    if (selectedIds.length === 0) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    void onRemoveMany(selectedIds);
    exitSelection();
  };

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
            <View style={styles.headerActions}>
              {waypoints.length > 0 && (
                <Pressable
                  onPress={() => (selectMode ? exitSelection() : setSelectMode(true))}
                  accessibilityRole="button"
                  accessibilityLabel={selectMode ? t('wp_select_done') : t('wp_select')}
                  style={styles.selectToggle}>
                  <Text
                    style={[
                      styles.selectToggleText,
                      { color: selectMode ? colors.primary : colors.textMuted },
                    ]}>
                    {selectMode ? t('wp_select_done') : t('wp_select')}
                  </Text>
                </Pressable>
              )}
              {waypoints.length >= 2 && (
                <Pressable
                  onPress={() => setRouteVisible(true)}
                  accessibilityRole="button"
                  accessibilityLabel={t('route_create')}
                  style={styles.selectToggle}>
                  <Text
                    style={[
                      styles.selectToggleText,
                      { color: colors.primary },
                    ]}>
                    🗺️ {t('route_create')}
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={onClose}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={t('a11y_close')}>
                <Text style={[styles.closeText, { color: colors.textMuted }]}>✕</Text>
              </Pressable>
            </View>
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

          {waypoints.length > 0 && (
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('wp_search_placeholder')}
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={t('wp_search_placeholder')}
              style={[
                styles.searchInput,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          )}

          {waypoints.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipRow}
              contentContainerStyle={styles.chipRowContent}>
              <FilterChip
                styles={styles}
                colors={colors}
                label={t('wp_filter_all')}
                active={groupFilter === null}
                onPress={() => setGroupFilter(null)}
              />
              {groups.map(group => (
                <FilterChip
                  key={group}
                  styles={styles}
                  colors={colors}
                  label={group}
                  active={groupFilter === group}
                  onPress={() => setGroupFilter(group)}
                />
              ))}
              <FilterChip
                styles={styles}
                colors={colors}
                label={t('wp_filter_none')}
                active={groupFilter === NO_GROUP}
                onPress={() => setGroupFilter(NO_GROUP)}
              />
            </ScrollView>
          )}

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
            {selectMode && (
              <View style={[styles.selectBar, { borderColor: colors.border }]}>
                <Text style={[styles.selectCount, { color: colors.text }]}>
                  {t('wp_selected', { n: selectedIds.length })}
                </Text>
                <View style={styles.selectActions}>
                  <Pressable
                    onPress={() => setMoveOpen(value => !value)}
                    accessibilityRole="button"
                    accessibilityLabel={t('wp_move_group')}
                    accessibilityState={{ expanded: moveOpen }}>
                    <Text style={[styles.selectActionText, { color: colors.primary }]}>
                      📁 {t('wp_move_group')}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={confirmBulkDelete}
                    accessibilityRole="button"
                    accessibilityLabel={
                      confirmDelete ? t('wp_bulk_delete_confirm') : t('wp_bulk_delete')
                    }
                    disabled={selectedIds.length === 0}>
                    <Text
                      style={[
                        styles.selectActionText,
                        { color: confirmDelete ? colors.danger : colors.primary },
                        selectedIds.length === 0 && styles.stepperOff,
                      ]}>
                      🗑 {confirmDelete ? t('wp_bulk_delete_confirm') : t('wp_bulk_delete')}
                    </Text>
                  </Pressable>
                </View>
                {moveOpen && (
                  <View style={[styles.movePanel, { borderColor: colors.border }]}>
                    <View style={styles.moveChips}>
                      {groups.map(group => (
                        <Pressable
                          key={group}
                          onPress={() => applyMove(group)}
                          accessibilityRole="button"
                          accessibilityLabel={`${t('wp_move_confirm')}: ${group}`}
                          style={[styles.moveChip, { borderColor: colors.border }]}>
                          <Text style={[styles.moveChipText, { color: colors.text }]}>
                            {group}
                          </Text>
                        </Pressable>
                      ))}
                      <Pressable
                        onPress={() => applyMove(null)}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('wp_move_confirm')}: ${t('wp_filter_none')}`}
                        style={[styles.moveChip, { borderColor: colors.border }]}>
                        <Text style={[styles.moveChipText, { color: colors.textMuted }]}>
                          {t('wp_filter_none')}
                        </Text>
                      </Pressable>
                    </View>
                    <View style={styles.moveNewRow}>
                      <TextInput
                        value={moveDraft}
                        onChangeText={setMoveDraft}
                        placeholder={t('wp_new_group')}
                        placeholderTextColor={colors.textMuted}
                        accessibilityLabel={t('wp_new_group')}
                        onSubmitEditing={confirmMoveDraft}
                        style={inputStyle}
                      />
                      <Pressable
                        onPress={confirmMoveDraft}
                        disabled={normalizeGroupName(moveDraft) === null}
                        accessibilityRole="button"
                        accessibilityLabel={t('wp_move_confirm')}
                        accessibilityState={{
                          disabled: normalizeGroupName(moveDraft) === null,
                        }}
                        style={[
                          styles.addButton,
                          {
                            backgroundColor:
                              normalizeGroupName(moveDraft) === null
                                ? colors.surfaceAlt
                                : colors.primary,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.addButtonText,
                            {
                              color:
                                normalizeGroupName(moveDraft) === null
                                  ? colors.textMuted
                                  : colors.background,
                            },
                          ]}>
                          {t('wp_move_confirm')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            )}
            {rows.length === 0 ? (
              <Text style={[styles.empty, { color: colors.textMuted }]}>
                {waypoints.length === 0 ? t('wp_none_saved') : t('wp_no_results')}
              </Text>
            ) : (
              rows.map(({ wp, distance, bearing }) => {
                const active = wp.id === activeId;
                const pinned = wp.id === pinnedId;
                const selected = selectedIds.includes(wp.id);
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
                            : pinned || selected
                            ? colors.primary
                            : colors.border,
                          backgroundColor:
                            active || pinned || selected
                              ? colors.surfaceAlt
                              : colors.surface,
                        },
                      ]}>
                      {selectMode && (
                        <Pressable
                          onPress={() => toggleSelected(wp.id)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: selected }}
                          accessibilityLabel={`${t('wp_toggle_select')}: ${wp.name}`}
                          style={styles.checkbox}>
                          <Text
                            style={[
                              styles.checkboxText,
                              { color: selected ? colors.primary : colors.textMuted },
                            ]}>
                            {selected ? '☑' : '☐'}
                          </Text>
                        </Pressable>
                      )}
                      <Pressable
                        style={styles.rowMain}
                        onPress={() =>
                          selectMode ? toggleSelected(wp.id) : onActivate(active ? null : wp.id)
                        }
                        accessibilityRole={selectMode ? 'checkbox' : 'radio'}
                        accessibilityState={
                          selectMode ? { checked: selected } : { selected: active }
                        }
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
                        {wp.group != null && normalizeGroupName(wp.group) !== null && (
                          <Text style={[styles.groupTag, { color: colors.textMuted }]}>
                            📁 {normalizeGroupName(wp.group)}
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
        {routeVisible ? (
          <RouteModal
            visible={routeVisible}
            onClose={() => setRouteVisible(false)}
            waypoints={waypoints}
            routes={routes}
            activeRouteId={activeRouteId}
            onCreate={(name, ids) => {
              void onCreateRoute(name, ids);
              setRouteVisible(false);
            }}
            onActivate={id => {
              void onActivateRoute(id);
              setRouteVisible(false);
            }}
            onDelete={id => {
              void onDeleteRoute(id);
              setRouteVisible(false);
            }}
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
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    selectToggle: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      marginRight: spacing.xs,
    },
    selectToggleText: {
      fontSize: 13,
      fontWeight: '800',
    },
    closeText: {
      fontSize: 18,
    },
    closeButton: {
      padding: spacing.sm,
    },
    searchInput: {
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 14,
      marginTop: spacing.sm,
    },
    chipRow: {
      marginTop: spacing.sm,
      flexGrow: 0,
    },
    chipRowContent: {
      gap: spacing.xs,
      paddingRight: spacing.sm,
    },
    chip: {
      borderWidth: 1,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '700',
    },
    selectBar: {
      borderWidth: 1,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    selectCount: {
      fontSize: 13,
      fontWeight: '800',
    },
    selectActions: {
      flexDirection: 'row',
      gap: spacing.lg,
      marginTop: spacing.sm,
    },
    selectActionText: {
      fontSize: 13,
      fontWeight: '800',
    },
    movePanel: {
      borderTopWidth: 1,
      marginTop: spacing.sm,
      paddingTop: spacing.sm,
    },
    moveChips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    moveChip: {
      borderWidth: 1,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    moveChipText: {
      fontSize: 12,
      fontWeight: '700',
    },
    moveNewRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    groupTag: {
      fontSize: 11,
      fontWeight: '700',
      marginTop: 2,
    },
    checkbox: {
      padding: spacing.xs,
      marginRight: spacing.xs,
    },
    checkboxText: {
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

type ChipProps = {
  styles: ReturnType<typeof createStyles>;
  colors: {
    surfaceAlt: string;
    border: string;
    textMuted: string;
    primary: string;
  };
  label: string;
  active: boolean;
  onPress: () => void;
};

/**
 * Chip de filtro de grupo (ideia #131): o ativo ganha a primária do tema.
 * Vive fora do `WaypointModal` de propósito — componente definido dentro do
 * render seria um tipo novo a cada volta, e o React refaria a subárvore.
 */
const FilterChip = ({ styles, colors, label, active, onPress }: ChipProps) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityState={{ selected: active }}
    accessibilityLabel={label}
    style={[
      styles.chip,
      {
        borderColor: active ? colors.primary : colors.border,
        backgroundColor: active ? colors.surfaceAlt : undefined,
      },
    ]}>
    <Text style={[styles.chipText, { color: active ? colors.primary : colors.textMuted }]}>
      {label}
    </Text>
  </Pressable>
);

export default WaypointModal;
import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  TextInput,
} from 'react-native';
import Modal from './ChristmasModal';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { haversine, initialBearing, formatDistance } from '../utils/geo';
import { formatAltitude } from '../utils/units';
import type { Waypoint } from '../services/waypointsService';
import type { GeofenceFailure } from '../services/geofenceService';
import type { GeofenceStatus } from '../screens/hooks/useWaypoints';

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
}: Props) => {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const styles = createStyles();
  const [name, setName] = useState('');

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
                return (
                  <View
                    key={wp.id}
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
                      onPress={() => onDelete(wp.id)}
                      style={styles.deleteButton}
                      accessibilityRole="button"
                      accessibilityLabel={t('a11y_delete_waypoint')}>
                      <Text style={[styles.deleteText, { color: colors.danger }]}>🗑</Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </ScrollView>
        </Pressable>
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
  });

export default WaypointModal;
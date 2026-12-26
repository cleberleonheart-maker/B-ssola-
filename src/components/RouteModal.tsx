/**
 * Modal de rotas (ideia #133): listar rotas salvas, criar nova selecionando
 * waypoints, ativar/desativar e remover.
 *
 * A criação de rota reusa o modo de seleção já existente: a pessoa escolhe 2+
 * waypoints, dá um nome (opcional) e salva. A ordem da seleção é a ordem de
 * visita. Não há reordenação nesta versão — a ordem é a da seleção.
 */

import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  FlatList,
} from 'react-native';
import Modal from './ChristmasModal';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { haversine, initialBearing, formatDistance } from '../utils/geo';
import type { Waypoint } from '../services/waypointsService';
import type { Route } from '../utils/route';

type Props = {
  visible: boolean;
  onClose: () => void;
  waypoints: Waypoint[];
  routes: Route[];
  activeRouteId: string | null;
  onCreate: (name: string | null, waypointIds: string[]) => Promise<void>;
  onActivate: (id: string | null) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

const RouteModal = ({
  visible,
  onClose,
  waypoints,
  routes,
  activeRouteId,
  onCreate,
  onActivate,
  onDelete,
}: Props) => {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const styles = createStyles();

  const [createOpen, setCreateOpen] = useState(false);
  const [routeName, setRouteName] = useState('');
  const [selectOpen, setSelectOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const byId = useMemo(() => new Map(waypoints.map(wp => [wp.id, wp])), [waypoints]);

  const routeOf = (id: string) => routes.find(r => r.id === id);
  const isActive = (id: string) => activeRouteId === id;

  const toggleSelect = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  };

  const canCreate = selectedIds.length >= 2;

  const saveNewRoute = async () => {
    if (!canCreate) return;
    await onCreate(routeName.trim() || null, [...selectedIds]);
    setRouteName('');
    setSelectedIds([]);
    setSelectOpen(false);
    setCreateOpen(false);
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
            <Text style={[styles.title, { color: colors.text }]}>
              {t('route_title')}
            </Text>
            <Pressable
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel={t('a11y_close')}>
              <Text style={[styles.closeText, { color: colors.textMuted }]}>✕</Text>
            </Pressable>
          </View>

          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            {t('route_sub')}
          </Text>

          {/* Botão criar rota */}
          <Pressable
            onPress={() => setCreateOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('route_create')}
            style={[styles.createButton, { backgroundColor: colors.primary }]}>
            <Text style={[styles.createButtonText, { color: colors.background }]}>
              ➕ {t('route_create')}
            </Text>
          </Pressable>

          {/* Lista de rotas */}
          {routes.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textMuted }]}>
              {t('route_empty')}
            </Text>
          ) : (
            <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
              {routes.map(route => {
                const active = isActive(route.id);
                const wps = route.waypointIds
                  .map(id => byId.get(id))
                  .filter(Boolean);
                const total = wps.reduce((sum, wp, i) => {
                  if (i === 0) return sum;
                  const prev = wps[i - 1];
                  return sum + haversine(prev.latitude, prev.longitude, wp.latitude, wp.longitude);
                }, 0);
                return (
                  <Pressable
                    key={route.id}
                    onPress={() => void onActivate(active ? null : route.id)}
                    onLongPress={() => void onDelete(route.id)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      active
                        ? `${t('route_active')}: ${route.name}`
                        : `${route.name}, ${wps.length} pontos`,
                    }
                    style={[
                      styles.routeRow,
                      {
                        borderColor: active ? colors.success : colors.border,
                        backgroundColor: active ? colors.surfaceAlt : colors.surface,
                      },
                    ]}>
                    <View style={styles.routeRowMain}>
                      <Text style={[styles.routeName, { color: colors.text }]}>
                        {route.name}
                      </Text>
                      <Text style={[styles.routeMeta, { color: colors.textMuted }]}>
                        {wps.length} ponto{
                          wps.length !== 1 ? 's' : ''
                        } · {formatDistance(total)} · {active ? t('route_active') : ''}
                      </Text>
                    </View>
                    <View style={styles.routeRowActions}>
                      <Pressable
                        onPress={() => void onDelete(route.id)}
                        accessibilityRole="button"
                        accessibilityLabel={t('route_remove')}
                        style={styles.deleteButton}
                      >
                        <Text style={[styles.deleteText, { color: colors.danger }]}>
                          🗑
                        </Text>
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <Pressable
            onPress={onClose}
            style={styles.closeBottom}
            accessibilityRole="button"
            accessibilityLabel={t('a11y_close')}>
            <Text style={[styles.closeText, { color: colors.primary }]}>✕</Text>
          </Pressable>
        </Pressable>

        {/* Modal de criação de rota */}
        {createOpen ? (
          <Modal visible={createOpen} transparent animationType="slide" onRequestClose={() => setCreateOpen(false)}>
            <Pressable
              style={styles.backdrop}
              onPress={() => setCreateOpen(false)}
              accessibilityRole="button"
              accessibilityLabel={t('a11y_close_dialog')}>
              <Pressable
                style={[styles.card, { backgroundColor: colors.surface }]}
                onPress={() => {}}
                accessible={false}>
                <View style={styles.header}>
                  <Text style={[styles.title, { color: colors.text }]}>
                    {t('route_create')}
                  </Text>
                  <Pressable
                    onPress={() => setCreateOpen(false)}
                    style={styles.closeButton}
                    accessibilityRole="button"
                    accessibilityLabel={t('a11y_close')}>
                    <Text style={[styles.closeText, { color: colors.textMuted }]}>✕</Text>
                  </Pressable>
                </View>

                <TextInput
                  value={routeName}
                  onChangeText={setRouteName}
                  placeholder={t('route_name_placeholder')}
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel={t('route_name_placeholder')}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                  {t('route_select_waypoints')}
                </Text>
                <Text style={[styles.hint, { color: colors.textMuted }]}>
                  {t('route_at_least_two')}
                </Text>

                <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
                  {waypoints.map(wp => {
                    const selected = selectedIds.includes(wp.id);
                    const distance = wp.latitude && wp.longitude
                      ? haversine(
                          waypoints[0]?.latitude ?? 0,
                          waypoints[0]?.longitude ?? 0,
                          wp.latitude,
                          wp.longitude,
                        )
                      : null;
                    return (
                      <Pressable
                        key={wp.id}
                        onPress={() => toggleSelect(wp.id)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: selected }}
                        accessibilityLabel={`${t('wp_toggle_select')}: ${wp.name}`}
                        style={[
                          styles.selectRow,
                          {
                            borderColor: selected ? colors.primary : colors.border,
                            backgroundColor: selected ? colors.surfaceAlt : colors.surface,
                          },
                        ]}>
                        <Pressable
                          style={styles.checkbox}
                          accessibilityRole="button"
                          onPress={() => toggleSelect(wp.id)}
                        >
                          <Text style={[styles.checkboxText, { color: colors.text }]}>
                            {selected ? '☑' : '☐'}
                          </Text>
                        </Pressable>
                        <View style={styles.selectRowMain}>
                          <Text style={[styles.selectRowName, { color: colors.text }]}>
                            {wp.name}
                          </Text>
                          {distance != null && (
                            <Text style={[styles.selectRowMeta, { color: colors.textMuted }]}>
                              {formatDistance(distance)}
                            </Text>
                          )}
                        </View>
                        <Text style={[styles.orderText, { color: colors.primary }]}>
                          {selectedIds.indexOf(wp.id) + 1}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.createActions}>
                  <Pressable
                    onPress={() => setCreateOpen(false)}
                    style={styles.cancelButton}
                    accessibilityRole="button"
                    accessibilityLabel={t('ui_wp_cancel')}>
                    <Text style={[styles.cancelText, { color: colors.textMuted }]}>
                      {t('ui_wp_cancel')}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={saveNewRoute}
                    disabled={!canCreate}
                    accessibilityRole="button"
                    accessibilityLabel={t('route_save')}
                    accessibilityState={{ disabled: !canCreate }}
                    style={[
                      styles.saveButton,
                      {
                        backgroundColor: canCreate ? colors.primary : colors.surfaceAlt,
                      },
                    ]}>
                    <Text style={[styles.saveText, { color: colors.background }]}>
                      {t('route_save')}
                    </Text>
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          </Modal>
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
      maxHeight: '85%',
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
    subtitle: {
      fontSize: 13,
      marginBottom: spacing.md,
    },
    createButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      paddingVertical: spacing.sm,
      marginBottom: spacing.md,
    },
    createButtonText: {
      fontSize: 14,
      fontWeight: '800',
      marginLeft: spacing.xs,
    },
    list: {
      marginTop: spacing.md,
      maxHeight: '40%',
    },
    empty: {
      textAlign: 'center',
      paddingVertical: spacing.lg,
    },
    routeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderWidth: 1,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    routeRowMain: {
      flex: 1,
    },
    routeName: {
      fontSize: 15,
      fontWeight: '800',
    },
    routeMeta: {
      fontSize: 12,
      marginTop: 3,
    },
    routeRowActions: {
      flexDirection: 'row',
    },
    deleteButton: {
      padding: spacing.sm,
    },
    deleteText: {
      fontSize: 16,
    },
    closeBottom: {
      paddingVertical: spacing.md,
      alignItems: 'center',
    },
    input: {
      flex: 1,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 15,
      marginBottom: spacing.sm,
    },
    hint: {
      fontSize: 12,
      marginBottom: spacing.md,
    },
    selectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    checkbox: {
      padding: spacing.xs,
      marginRight: spacing.xs,
    },
    checkboxText: {
      fontSize: 18,
    },
    selectRowMain: {
      flex: 1,
    },
    selectRowName: {
      fontSize: 15,
      fontWeight: '800',
    },
    selectRowMeta: {
      fontSize: 12,
      marginLeft: spacing.sm,
      color: colors.textMuted,
    },
    orderText: {
      fontSize: 14,
      fontWeight: '800',
      marginLeft: spacing.sm,
    },
    createActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      marginTop: spacing.md,
    },
    cancelButton: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginRight: spacing.sm,
    },
    cancelText: {
      fontSize: 14,
    },
    saveButton: {
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    saveText: {
      fontSize: 14,
      fontWeight: '800',
    },
  });

export default RouteModal;
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import BarometerPanel from '../../components/BarometerPanel';
import { useLanguage } from '../../i18n/LanguageContext';
import { useThemeColors } from '../../theme/ThemeContext';
import type { ColorScheme } from '../../theme/themes';
import { getBatteryLevel } from '../../services/battery';
import type { LocationFix, LocationMode } from '../../services/locationService';
import type { AppMode } from '../../services/preferencesService';
import type { Declination } from '../../utils/declination';
import type { CelestialPoint } from '../../utils/astro';
import {
  formatCoord,
  formatTime,
  formatAzimuth,
} from '../../utils/compass';
import { formatDistance } from '../../utils/geo';
import { formatAltitude, formatAccuracy, formatSpeed } from '../../utils/units';
import { fixAgeMs, formatFixAge, isFixStale } from '../../utils/fixQuality';
import { createStyles } from './styles';

export type Celestial = {
  sun: CelestialPoint;
  moon: CelestialPoint;
  moonIcon: string;
};

export type ActiveTarget = {
  name: string;
  bearing: number;
  distance: number;
  elevation: number | null;
};

type Props = {
  showPanels: boolean;
  showInstrumentPanels: boolean;
  appMode: AppMode;
  celestial: Celestial | null;
  issueWarnings: string[];
  baroPressure: number | null;
  baroAlt: number | null;
  baroBaseline: number | null;
  baroAvailable: boolean;
  onSetBaseline: () => void;
  onResetBaseline: () => void;
  location: LocationFix;
  hasFix: boolean;
  /** Depois de quantos minutos o fix passa a "antigo" (ideia #129). */
  fixStaleMinutes: number;
  locError: string | null;
  locLoading: boolean;
  locExpanded: boolean;
  onToggleLocExpanded: () => void;
  onOpenCoords: () => void;
  onRefreshLocation: () => void;
  locationMode: LocationMode;
  place: { name: string; cep: string | null } | null;
  odometer: number;
  onResetOdometer: () => void;
  activeTarget: ActiveTarget | null;
  useMils: boolean;
  declination: Declination;
};

const StatusPanels = (props: Props) => {
  const colors: ColorScheme = useThemeColors();
  const { t } = useLanguage();
  const styles = React.useMemo(() => createStyles(colors), [colors]);
  const [battery, setBattery] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      const b = await getBatteryLevel();
      if (mounted) {
        setBattery(b);
      }
    };
    void refresh();
    const id = setInterval(refresh, 60000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  // A idade do fix tem de andar sozinha: parado, o GPS pode não mandar fix
  // nenhum e o "há X s" congelava no valor do último segundo (ideia #129).
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  const {
    showPanels,
    showInstrumentPanels,
    appMode,
    celestial,
    issueWarnings,
    baroPressure,
    baroAlt,
    baroBaseline,
    baroAvailable,
    onSetBaseline,
    onResetBaseline,
    location,
    hasFix,
    fixStaleMinutes,
    locError,
    locLoading,
    locExpanded,
    onToggleLocExpanded,
    onOpenCoords,
    onRefreshLocation,
    locationMode,
    place,
    odometer,
    onResetOdometer,
    activeTarget,
    useMils,
    declination,
  } = props;

  const fixAge = fixAgeMs(location.updatedAt, nowTick);
  const fixStale = isFixStale(
    location.updatedAt,
    nowTick,
    fixStaleMinutes * 60_000,
  );

  const altitudeText =
    baroAlt != null
      ? formatAltitude(baroAlt)
      : location.altitude != null
      ? formatAltitude(location.altitude)
      : null;

  const providerLabel =
    locationMode === 'satellite'
      ? t('ui_provider_satellite')
      : locationMode === 'tower'
      ? t('ui_provider_tower')
      : t('ui_provider_wifi');
  const providerAccent =
    locationMode === 'satellite'
      ? colors.primary
      : locationMode === 'tower'
      ? colors.accent
      : colors.success;

  return (
    <>
      {showInstrumentPanels && celestial && (
        <View style={styles.celestialBar}>
          <View style={styles.celestialPill}>
            <Text style={styles.celestialText}>
              {t('ui_sun_item', {
                deg: Math.round(celestial.sun.azimuth),
                state: t(celestial.sun.elevation >= 0 ? 'ui_sun_high' : 'ui_sun_low'),
              })}
            </Text>
          </View>
          <View style={styles.celestialPill}>
            <Text style={styles.celestialText}>
              {t('ui_moon_item', {
                icon: celestial.moonIcon,
                deg: Math.round(celestial.moon.azimuth),
                state: t(celestial.moon.elevation >= 0 ? 'ui_sun_high' : 'ui_sun_low'),
              })}
            </Text>
          </View>
          {altitudeText && (
            <View style={styles.celestialPill}>
              <Text style={styles.celestialText}>⛰ {altitudeText}</Text>
            </View>
          )}
        </View>
      )}

      {showPanels &&
        issueWarnings.length > 0 && (
          <View style={styles.warningBox}>
            {issueWarnings.map((err, index) => (
              <Text key={index} style={styles.warningText}>
                {err}
              </Text>
            ))}
          </View>
        )}

      {showPanels &&
        appMode === 'full' &&
        (showInstrumentPanels ? (
          <BarometerPanel
            pressure={baroPressure}
            altitude={baroAlt}
            baseline={baroBaseline}
            available={baroAvailable}
            onSetBaseline={onSetBaseline}
            onResetBaseline={onResetBaseline}
          />
        ) : null)}

      {appMode === 'full' && showPanels && (
        <View style={styles.locationCard}>
          <Pressable
            style={styles.locationHeader}
            onPress={onToggleLocExpanded}
            accessibilityRole="button"
            accessibilityState={{ expanded: locExpanded }}>
            <View style={styles.locationHeaderLeft}>
              <Text style={styles.locationTitle}>{t('ui_loc_card')}</Text>
              <View
                style={[
                  styles.providerBadge,
                  { borderColor: providerAccent + '55' },
                ]}>
                <View style={[styles.providerDot, { backgroundColor: providerAccent }]} />
                <Text style={[styles.providerText, { color: providerAccent }]}>
                  {providerLabel}
                </Text>
              </View>
            </View>
            <View style={styles.locationActions}>
              <Pressable
                onPress={onOpenCoords}
                disabled={!hasFix}
                hitSlop={8}
                style={styles.refreshButton}
                accessibilityRole="button"
                accessibilityLabel={t('a11y_open_coordinates')}
                accessibilityState={{ disabled: !hasFix }}>
                <Text style={styles.refreshText}>🧭</Text>
              </Pressable>
              <Pressable
                onPress={onRefreshLocation}
                disabled={locLoading}
                hitSlop={8}
                style={styles.refreshButton}
                accessibilityRole="button"
                accessibilityLabel={t('a11y_refresh_location')}
                accessibilityState={{ disabled: locLoading }}>
                {locLoading ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Text style={styles.refreshText}>↻</Text>
                )}
              </Pressable>
              <Text style={[styles.chevron, { color: providerAccent }]}>
                {locExpanded ? '⌃' : '⌄'}
              </Text>
            </View>
          </Pressable>

          {locError ? (
            <Text style={styles.locationError}>{locError}</Text>
          ) : !hasFix ? (
            <View style={styles.locBar}>
              <ActivityIndicator size="small" color={providerAccent} />
              <Text style={styles.locWaiting}>{t('ui_loc_waiting')}</Text>
            </View>
          ) : locExpanded ? (
            <>
              {place && place.name ? (
                <View style={styles.placeRow}>
                  <Text style={styles.placeName} numberOfLines={2}>
                    {place.name}
                  </Text>
                  {place.cep ? (
                    <View style={styles.cepChip}>
                      <Text style={styles.cepChipText}>CEP {place.cep}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              <View style={styles.coordGrid}>
                <View style={styles.coordCell}>
                  <Text style={styles.coordLabel}>{t('ui_lat')}</Text>
                  <Text style={styles.coordValue}>
                    {formatCoord(location.latitude, true)}
                  </Text>
                </View>
                <View style={[styles.coordCell, styles.coordCellDivider]}>
                  <Text style={styles.coordLabel}>{t('ui_lon')}</Text>
                  <Text style={styles.coordValue}>
                    {formatCoord(location.longitude, false)}
                  </Text>
                </View>
                <View style={styles.coordCell}>
                  <Text style={styles.coordLabel}>{t('ui_altitude')}</Text>
                  <Text style={styles.coordValue}>
                    {location.altitude != null
                      ? formatAltitude(location.altitude)
                      : '—'}
                  </Text>
                </View>
                <View style={[styles.coordCell, styles.coordRowDivider]}>
                  <Text style={styles.coordLabel}>{t('ui_accuracy')}</Text>
                  <Text style={styles.coordValue}>
                    {location.accuracy != null
                      ? `± ${formatAccuracy(location.accuracy)}`
                      : '—'}
                  </Text>
                </View>
                <View style={[styles.coordCell, styles.coordCellDivider, styles.coordRowDivider]}>
                  <Text style={styles.coordLabel}>{t('ui_speed')}</Text>
                  <Text style={styles.coordValue}>
                    {location.speed != null && location.speed > 0
                      ? formatSpeed(location.speed ?? 0)
                      : '—'}
                  </Text>
                </View>
                <View style={[styles.coordCell, styles.coordRowDivider]}>
                  <Text style={styles.coordLabel}>{t('ui_odometer')}</Text>
                  <Pressable
                    onPress={onResetOdometer}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('a11y_reset_odometer')} · ${
                      odometer > 0 ? formatDistance(odometer) : formatDistance(0)
                    }`}>
                    <Text style={[styles.coordValue, { color: colors.primary }]}>
                      {odometer > 0 ? formatDistance(odometer) : formatDistance(0)}
                    </Text>
                  </Pressable>
                </View>
                <View style={[styles.coordCell, styles.coordRowDivider]}>
                  <Text style={styles.coordLabel}>{t('ui_updated')}</Text>
                  <Text style={styles.coordValue}>
                    {location.updatedAt != null
                      ? formatTime(location.updatedAt)
                      : '—'}
                  </Text>
                </View>
                <View style={[styles.coordCell, styles.coordCellDivider, styles.coordRowDivider]}>
                  <Text style={styles.coordLabel}>{t('ui_fix_age')}</Text>
                  <Text
                    style={[
                      styles.coordValue,
                      fixStale && { color: colors.warning },
                    ]}>
                    {fixAge != null ? formatFixAge(fixAge, t) : '—'}
                    {fixStale ? ` · ${t('ui_fix_stale')}` : ''}
                  </Text>
                </View>
                <View style={[styles.coordCell, styles.coordRowDivider]}>
                  <Text style={styles.coordLabel}>{t('ui_fix_provider')}</Text>
                  <Text style={styles.coordValue}>
                    {location.provider ?? '—'}
                  </Text>
                </View>
                <View style={[styles.coordCell, styles.coordCellDivider, styles.coordRowDivider]}>
                  <Text style={styles.coordLabel}>{t('ui_destination')}</Text>
                  <Text style={styles.coordValue}>
                    {activeTarget
                      ? `${formatAzimuth(activeTarget.bearing, useMils)} · ${formatDistance(activeTarget.distance)}`
                      : '—'}
                  </Text>
                </View>
                <View style={[styles.coordCell, styles.coordRowDivider]}>
                  <Text style={styles.coordLabel}>{t('ui_declination')}</Text>
                  <Text style={styles.coordValue}>
                    {declination.enabled ? `${declination.degrees}°` : t('ui_off')}
                  </Text>
                </View>
                {battery != null && (
                  <View style={[styles.coordCell, styles.coordCellDivider, styles.coordRowDivider]}>
                    <Text style={styles.coordLabel}>{t('ui_battery')}</Text>
                    <Text style={styles.coordValue}>{`${battery}%`}</Text>
                  </View>
                )}
              </View>
            </>
          ) : (
            <View style={styles.locSummary}>
              <Text style={styles.locSummaryMain} numberOfLines={1}>
                {place?.name ??
                  `${formatCoord(location.latitude, true)} · ${formatCoord(location.longitude, false)}`}
              </Text>
              <Text style={styles.locSummarySub} numberOfLines={1}>
                {(place?.cep ? `CEP ${place.cep}` : '') +
                  (location.accuracy != null
                    ? `${place?.cep ? '  ·  ' : ''}±${formatAccuracy(location.accuracy)}`
                    : '') +
                  // O fix velho tem de ser visível sem abrir o painel: é a
                  // diferença entre "estou aqui" e "estava aqui à séria"
                  // (ideia #129).
                  (fixStale ? `  ·  ${t('ui_fix_stale')}` : '')}
              </Text>
            </View>
          )}
        </View>
      )}
    </>
  );
};

export default StatusPanels;

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Linking,
  AppState,
} from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraDevices,
  useCameraPermission,
  type CameraDevice,
  type CameraRef,
  type TargetCameraPosition,
} from 'react-native-vision-camera';
import { useThemeColors } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { spacing, radius } from '../theme/colors';
import { cardinalOf, formatAzimuth, viewElevationDeg, verticalFovDeg, markerTopPct } from '../utils/compass';
import { formatDistance } from '../utils/geo';
import type { CelestialPoint } from '../utils/astro';
import {
  angularDiff,
  elevationText,
  formatZoomLabel,
  markerLeftPct,
} from '../utils/arMarkers';
import {
  adjustFov,
  DEFAULT_FOV,
  FOV_STEP,
  loadFov,
  saveFov,
} from '../services/fovService';

const PREVIEW_SETTLE_MS = 2600;
const PREVIEW_PULSE_MS = 1100;
const PREVIEW_MODES = ['performance', 'compatible'] as const;
type PreviewMode = (typeof PREVIEW_MODES)[number];

// posições fixas usadas quando não há câmera (modo gráfico) ou quando o alvo
// não tem altitude: o ecrã não dá informação sobre a elevação
const FALLBACK_MARKER_TOP = 30;
const FALLBACK_CARDINAL_TOP = 14;

type Props = {
  heading: number;
  accel: { x: number; y: number; z: number };
  sun: CelestialPoint | null;
  moon: CelestialPoint | null;
  moonIcon: string;
  target: {
    name: string;
    bearing: number;
    distance: number;
    elevation?: number | null;
  } | null;
  virtual: {
    name: string;
    bearing: number;
    distance: number;
    elevation?: number | null;
  } | null;
  active: boolean;
  mils?: boolean;
};

type Marker = {
  key: string;
  icon: string;
  angle: number;
  label: string;
  sub: string;
  elevation: number | null;
  /** Celeste abaixo do horizonte: esmaecido, como no anel do modo gráfico. */
  dim?: boolean;
};

const CAMERA_ZOOM_STEPS = [1, 1.5, 2, 3, 4, 6] as const;

const CameraARView = ({
  heading,
  accel,
  sun,
  moon,
  moonIcon,
  target,
  virtual,
  active,
  mils = false,
}: Props) => {
  const colors = useThemeColors();
  const { t } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const backDevice = useCameraDevice('back');
  const allDevices = useCameraDevices();
  const hasBack = backDevice !== undefined;
  const cameraDevice =
    backDevice ??
    allDevices.find(d => d.position === 'back') ??
    allDevices[0] ??
    undefined;

  const { hasPermission, canRequestPermission, requestPermission } =
    useCameraPermission();
  const [previewMode, setPreviewMode] = useState<PreviewMode>(
    PREVIEW_MODES[0],
  );
  const [retryKey, setRetryKey] = useState(0);
  const [graphical, setGraphical] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [previewLive, setPreviewLive] = useState(false);
  const [armed, setArmed] = useState(true);
  const [viewSize, setViewSize] = useState({ w: 0, h: 0 });
  const [sessionInfo, setSessionInfo] = useState('—');
  const [fov, setFov] = useState(DEFAULT_FOV);
  const fovRef = useRef(DEFAULT_FOV);
  const [zoomIdx, setZoomIdx] = useState(0);
  // zoom verdadeiro da câmera (inclui o que o pinch move); o zoomIdx é só o
  // último passo dos botões. Lido do controller a cada 300 ms porque o
  // gesture nativo do vision-camera não tem callback de mudança.
  const [displayZoom, setDisplayZoom] = useState(1);
  const cameraRef = useRef<CameraRef>(null);
  const [torchOn, setTorchOn] = useState(false);

  const previewLiveRef = useRef(false);
  const triedModesRef = useRef<Record<PreviewMode, boolean>>({
    performance: false,
    compatible: false,
  });

  const showCamera =
    hasPermission && cameraDevice !== undefined && !graphical;

  const cameraTarget: CameraDevice | TargetCameraPosition = hasBack
    ? 'back'
    : (cameraDevice as CameraDevice);

  const minZoom = cameraDevice?.minZoom ?? 1;
  const maxZoom = cameraDevice?.maxZoom ?? 8;
  const cycleZoom = useCallback(() => {
    setZoomIdx(idx => (idx + 1) % CAMERA_ZOOM_STEPS.length);
  }, []);

  // Botão ×1–×6: aplica o passo no controller (o prop `zoom` não pode coexistir
  // com enableNativeZoomGesture — o vision-camera lança erro). Também reaplica
  // ao remontar a câmera (retryKey), que volta ao zoom 1.
  useEffect(() => {
    if (!showCamera || graphical) {
      return;
    }
    const step = CAMERA_ZOOM_STEPS[zoomIdx];
    const clamped = Math.min(Math.max(step, minZoom), maxZoom);
    cameraRef.current?.controller?.setZoom(clamped).catch(() => {});
  }, [zoomIdx, showCamera, graphical, minZoom, maxZoom, retryKey]);

  // Espelha o zoom real (inclusive o do pinch) no rótulo do botão. Só com o
  // preview vivo: a cada 300 ms para sempre, mesmo com a câmara parada, era
  // bateria de mais num modo que pode correr o dia inteiro na trilha.
  useEffect(() => {
    if (!showCamera || graphical || !previewLive) {
      return;
    }
    const id = setInterval(() => {
      const z = cameraRef.current?.controller?.zoom;
      if (typeof z === 'number' && Number.isFinite(z)) {
        setDisplayZoom(z);
      }
    }, 300);
    return () => clearInterval(id);
  }, [showCamera, graphical, retryKey, previewLive]);

  useEffect(() => {
    if (active && showCamera) {
      previewLiveRef.current = false;
      setPreviewLive(false);
      return () => {
        previewLiveRef.current = false;
        setPreviewLive(false);
      };
    }
  }, [active, showCamera, retryKey]);

  const autoFallback = useCallback(() => {
    setGraphical(true);
    // sem câmara não há tocha: o estado ficava obsoleto e, ao voltar ao
    // modo câmara, a lanterna acendia sozinha sem botão para a desligar
    setTorchOn(false);
  }, []);

  const cycleMode = useCallback(() => {
    setPreviewMode(p => (p === 'performance' ? 'compatible' : 'performance'));
    triedModesRef.current = { compatible: false, performance: false };
    setRetryKey(k => k + 1);
  }, []);

  useEffect(() => {
    // Preview vivo não precisa de vigilância: o watchdog pára (bateria) e,
    // se a preview parar, o efeito corre de novo (previewLive nas deps) e a
    // contagem recomeça do zero.
    if (!active || !showCamera || previewLive) {
      return;
    }
    let alive = true;
    let startedAt = Date.now();
    let pulsed = false;
    let pulseTimer: ReturnType<typeof setTimeout> | null = null;
    // O Android liberta a câmara quando a app vai para background. Contar
    // esse tempo como "câmara avariada" rebaixava um modo são sozinho à
    // volta do usuário: a contagem só corre em primeiro plano e recomeça
    // na entrada.
    const appSub = AppState.addEventListener('change', state => {
      if (!alive || state !== 'active') {
        return;
      }
      startedAt = Date.now();
      pulsed = false;
    });
    const id = setInterval(() => {
      if (!alive) {
        return;
      }
      if (AppState.currentState !== 'active') {
        return;
      }
      const elapsed = Date.now() - startedAt;
      if (!pulsed && elapsed >= PREVIEW_PULSE_MS) {
        pulsed = true;
        setArmed(false);
        pulseTimer = setTimeout(() => {
          pulseTimer = null;
          if (alive) {
            setArmed(true);
          }
        }, 150);
        return;
      }
      if (elapsed < PREVIEW_SETTLE_MS) {
        return;
      }
      clearInterval(id);
      if (previewLiveRef.current) {
        return;
      }
      triedModesRef.current[previewMode] = true;
      const triedAll = PREVIEW_MODES.every(mode => triedModesRef.current[mode]);
      if (triedAll) {
        autoFallback();
        return;
      }
      const next: PreviewMode =
        previewMode === 'performance' ? 'compatible' : 'performance';
      setPreviewMode(next);
      setRetryKey(k => k + 1);
    }, 500);
    return () => {
      alive = false;
      appSub.remove();
      clearInterval(id);
      if (pulseTimer) {
        clearTimeout(pulseTimer);
        pulseTimer = null;
      }
    };
  }, [active, showCamera, retryKey, previewMode, autoFallback, previewLive]);

  useEffect(() => {
    if (!hasPermission && canRequestPermission) {
      requestPermission()
        .then(granted => {
          if (!granted) {
            setGraphical(true);
          }
        })
        .catch(() => {
          setGraphical(true);
        });
    }
  }, [hasPermission, canRequestPermission, requestPermission]);

  useEffect(() => {
    if (cameraDevice !== undefined) {
      setPreviewLive(false);
    }
  }, [cameraDevice]);

  useEffect(() => {
    let alive = true;
    loadFov()
      .then(v => {
        if (alive) {
          fovRef.current = v;
          setFov(v);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const bumpFov = useCallback((delta: number) => {
    const n = adjustFov(fovRef.current, delta);
    fovRef.current = n;
    setFov(n);
    saveFov(n).catch(() => {});
  }, []);

  const tryCameraAgain = useCallback(() => {
    setGraphical(false);
    setTorchOn(false);
    triedModesRef.current = { compatible: false, performance: false };
    setPreviewMode(PREVIEW_MODES[0]);
    setStatus(null);
    setPreviewLive(false);
    setArmed(true);
    setRetryKey(k => k + 1);
  }, [setRetryKey]);

  const toggleGraphical = useCallback(() => {
    if (showCamera && !graphical) {
      setGraphical(true);
      setTorchOn(false);
      return;
    }
    tryCameraAgain();
  }, [showCamera, graphical, tryCameraAgain]);

  const markers: Marker[] = [];
  if (sun) {
    markers.push({
      key: 'sun',
      icon: '☀️',
      angle: sun.azimuth,
      label: t('ui_sun_short'),
      sub: elevationText(sun.elevation),
      elevation: sun.elevation,
      // abaixo do horizonte o marcador esmaece em vez de ficar aparado à
      // base do ecrã como se estivesse ali (o anel do modo gráfico já fazia)
      dim: !sun.visible,
    });
  }
  if (moon) {
    markers.push({
      key: 'moon',
      icon: moonIcon,
      angle: moon.azimuth,
      label: t('ui_moon_short'),
      sub: elevationText(moon.elevation),
      elevation: moon.elevation,
      dim: !moon.visible,
    });
  }
  if (target) {
    markers.push({
      key: 'target',
      icon: '📍',
      angle: target.bearing,
      label: target.name,
      sub:
        target.elevation === null || target.elevation === undefined
          ? formatDistance(target.distance)
          : `${formatDistance(target.distance)} · ${elevationText(target.elevation)}`,
      elevation: target.elevation ?? null,
    });
  }
  if (virtual) {
    markers.push({
      key: 'vmark',
      icon: '◆',
      angle: virtual.bearing,
      label: virtual.name,
      sub:
        virtual.elevation === null || virtual.elevation === undefined
          ? formatDistance(virtual.distance)
          : `${formatDistance(virtual.distance)} · ${elevationText(virtual.elevation)}`,
      elevation: virtual.elevation ?? null,
    });
  }
  const cardinals: { key: string; icon: string; angle: number }[] = [
    { key: 'N', icon: t('ui_dir_n'), angle: 0 },
    { key: 'E', icon: t('ui_dir_e'), angle: 90 },
    { key: 'S', icon: t('ui_dir_s'), angle: 180 },
    { key: 'W', icon: t('ui_dir_w'), angle: 270 },
  ];

  // Elevação do eixo de visão e FOV vertical: é o que decide onde cada ângulo
  // cai na tela. Antes da primeira amostra o acelerômetro está a zero (o
  // estado inicial do CompassScreen) e não diz nada — aí fica o horizonte.
  // O limiar é em unidades livres (9,81 em m/s², ~1 em g no iOS) e só quer
  // separar "sem leitura" de "leitura real".
  const accelMagnitude = Math.sqrt(
    accel.x * accel.x + accel.y * accel.y + accel.z * accel.z,
  );
  const viewElevation = accelMagnitude > 0.5 ? viewElevationDeg(accel) : 0;
  const vFov = verticalFovDeg(fov, viewSize.w, viewSize.h);
  // no modo gráfico não há imagem a mirar: mantêm-se as posições fixas
  const placeVertically = !graphical;

  const cardinal = cardinalOf(heading);
  const notDenied = hasPermission || canRequestPermission;
  const noCamera = cameraDevice === undefined;
  const waitingPermission = !hasPermission && canRequestPermission;
  const effectiveGraphical = notDenied && (graphical || !showCamera);

  return (
    <View style={styles.container}>
      {showCamera ? (
        <View
          collapsable={false}
          onLayout={e =>
            setViewSize({
              w: Math.round(e.nativeEvent.layout.width),
              h: Math.round(e.nativeEvent.layout.height),
            })
          }
          style={styles.cameraLayer}>
          <Camera
            key={retryKey}
            ref={cameraRef}
            device={cameraTarget}
            isActive={active && armed}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            implementationMode={previewMode}
            mirrorMode="auto"
            enableNativeZoomGesture
            torchMode={torchOn ? 'on' : 'off'}
            constraints={[{ binned: true }, { fps: 30 }]}
            onSessionConfigSelected={cfg => {
              try {
                setSessionInfo(`${cfg.selectedFPS ?? '-'}fps ${cfg.nativePixelFormat}`);
              } catch {
                setSessionInfo('?');
              }
            }}
            onStarted={() => setStatus(null)}
            onPreviewStarted={() => {
              previewLiveRef.current = true;
              setPreviewLive(true);
              setStatus(null);
            }}
            onPreviewStopped={() => {
              previewLiveRef.current = false;
              setPreviewLive(false);
            }}
            onStopped={() => {
              previewLiveRef.current = false;
              setPreviewLive(false);
            }}
            onError={() => {
              previewLiveRef.current = false;
              setPreviewLive(false);
              setStatus(t('cam_error_short'));
            }}
          />
        </View>
      ) : null}

      {notDenied ? (
        <View pointerEvents="none" style={styles.markersLayer}>
          {cardinals.map(card => {
            const diff = angularDiff(heading, card.angle);
            const leftPct = markerLeftPct(diff, fov);
            // cardeais ficam no horizonte (elevação 0), como no resto do céu
            const topPct = placeVertically
              ? markerTopPct(0, viewElevation, vFov, FALLBACK_CARDINAL_TOP)
              : FALLBACK_CARDINAL_TOP;
            return (
              <View
                key={card.key}
                style={[
                  styles.cardLeft,
                  { left: `${leftPct}%`, top: `${topPct}%` },
                  Math.abs(diff) > fov && styles.markerDim,
                ]}>
                <Text style={[styles.cardText, { color: colors.primary }]}>
                  {card.icon}
                </Text>
              </View>
            );
          })}
          {markers.map(marker => {
            const diff = angularDiff(heading, marker.angle);
            const leftPct = markerLeftPct(diff, fov);
            const topPct = placeVertically
              ? markerTopPct(marker.elevation, viewElevation, vFov, FALLBACK_MARKER_TOP)
              : FALLBACK_MARKER_TOP;
            return (
              <View
                key={marker.key}
                style={[
                  styles.marker,
                  { top: `${topPct}%` },
                  { left: `${leftPct}%` },
                  (Math.abs(diff) > fov || marker.dim) && styles.markerDim,
                  !graphical && styles.markerCamera,
                ]}>
                <View style={styles.markerChip}>
                  <Text style={styles.markerIcon}>{marker.icon}</Text>
                  <Text style={styles.markerLabel}>{marker.label}</Text>
                  <Text style={styles.markerSub}>{marker.sub}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {!notDenied && (
        <View style={styles.cover}>
          <Text style={styles.coverEmoji}>🍂</Text>
          <Text style={styles.coverTitle}>{t('cam_denied')}</Text>
          <Pressable
            onPress={() => Linking.openSettings()}
            accessibilityRole="button"
            accessibilityLabel={t('cam_open_settings')}
            style={styles.neonButton}>
            <Text style={[styles.neonButtonText, { color: colors.background }]}>
              {t('cam_open_settings')}
            </Text>
          </Pressable>
        </View>
      )}

      {effectiveGraphical && (
        <View style={styles.fallbackWrap}>
          <View style={[styles.fallbackChip, { borderColor: colors.border }]}>
            <Text style={styles.fallbackTitle}>
              {noCamera
                ? t('cam_no_camera')
                : waitingPermission
                ? t('cam_perm_waiting')
                : t('ui_cam_unavailable')}
            </Text>
            <Text style={styles.fallbackHint}>
              {noCamera
                ? t('ui_cam_unavailable')
                : waitingPermission
                ? t('cam_perm_hint')
                : t('cam_graphical_on')}
            </Text>
            <Text style={styles.fallbackDiag}>
              📷 devs:{allDevices.length} · back:{hasBack ? 1 : 0} · perm:
              {hasPermission ? 1 : 0} · can:{canRequestPermission ? 1 : 0}
            </Text>
          <Pressable
            onPress={tryCameraAgain}
            accessibilityRole="button"
            accessibilityLabel={t('cam_retry')}
            style={[styles.fallbackRetry, { borderColor: colors.primary }]}>
              <Text style={[styles.fallbackRetryText, { color: colors.primary }]}>
                {t('cam_retry')}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {showCamera && !previewLive && !graphical && (
        <View style={styles.warmupWrap}>
          <View style={styles.warmupChip}>
            <Text style={styles.warmupText}>
              {t('cam_loading')} · devs:{allDevices.length} back:
              {hasBack ? 1 : 0} perm:{hasPermission ? 1 : 0} can:
              {canRequestPermission ? 1 : 0}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.headingBlock}>
        <Text style={styles.headingBig}>
          {formatAzimuth(heading, mils)}
        </Text>
        <Text style={styles.headingCardinal}>{cardinal.full}</Text>
      </View>

      {notDenied && (
        <Pressable
          onPress={cycleMode}
          style={styles.debugWrap}
          accessibilityRole="button"
          accessibilityLabel={`${t('ui_mode_ar')} · ${
            previewMode === 'performance'
              ? t('a11y_preview_performance')
              : t('a11y_preview_texture')
          }`}>
          <Text style={styles.debugText}>
            {previewMode === 'performance' ? 'SURF' : 'TEX'} ·{' '}
            {previewLive ? 'vivo' : 'parado'} · devs:{allDevices.length} ·
            back:{hasBack ? 1 : 0} · perm:{hasPermission ? 1 : 0} · can:
            {canRequestPermission ? 1 : 0} · {sessionInfo} · {viewSize.w}×
            {viewSize.h}
          </Text>
        </Pressable>
      )}

      {notDenied && showCamera && !graphical && (
        <Pressable
          onPress={cycleZoom}
          accessibilityRole="button"
          accessibilityLabel={`${t('wn_campro_title')} ${formatZoomLabel(displayZoom)}`}
          style={[styles.zoomWrap, { borderColor: colors.accent + '66' }]}>
          <Text style={[styles.zoomText, { color: colors.accent }]}>
            {formatZoomLabel(displayZoom)}
          </Text>
        </Pressable>
      )}

      {status !== null && !graphical && (
        <View style={styles.statusChip}>
          <Text style={styles.statusText}>{status}</Text>
        </View>
      )}

      {notDenied && (
        <View style={styles.topControls}>
          <Pressable
            onPress={toggleGraphical}
            accessibilityRole="switch"
            accessibilityLabel={t('cam_graphical')}
            accessibilityState={{ checked: effectiveGraphical }}
            style={[styles.controlPill, { borderColor: colors.border }]}>
            <Text style={styles.controlPillIcon}>
              {effectiveGraphical ? '📷' : '🗺️'}
            </Text>
            <Text
              style={[styles.controlPillText, { color: colors.primary }]}>
              {effectiveGraphical ? t('cam_retry') : t('cam_graphical')}
            </Text>
          </Pressable>
          {showCamera && !graphical && (
            <Pressable
              onPress={() => setTorchOn(on => !on)}
              accessibilityRole="switch"
              accessibilityLabel={
                torchOn ? t('a11y_torch_on') : t('a11y_torch_off')
              }
              accessibilityState={{ checked: torchOn }}
              style={[
                styles.controlPill,
                torchOn ? styles.torchPillOn : styles.torchPillOff,
              ]}>
              <Text style={styles.controlPillIcon}>
                {torchOn ? '🔦' : '🔆'}
              </Text>
              <Text
                style={[styles.controlPillText, { color: torchOn ? colors.warning : colors.primary }]}>
                {torchOn ? 'ON' : 'OFF'}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={styles.crosshair}>
        <View style={[styles.crossH, { backgroundColor: colors.border }]} />
        <View style={[styles.crossV, { backgroundColor: colors.border }]} />
        <View style={[styles.crossDot, { backgroundColor: colors.accent }]} />
      </View>

      {notDenied && (
        <View style={styles.fovWrap}>
          <Pressable
            onPress={() => bumpFov(-FOV_STEP)}
            accessibilityRole="button"
            accessibilityLabel={t('a11y_decrease_fov')}
            style={[styles.fovBtn, { borderColor: colors.border }]}>
            <Text style={[styles.fovBtnText, { color: colors.primary }]}>−</Text>
          </Pressable>
          <Text style={styles.fovValue}>{Math.round(fov)}°</Text>
          <Pressable
            onPress={() => bumpFov(FOV_STEP)}
            accessibilityRole="button"
            accessibilityLabel={t('a11y_increase_fov')}
            style={[styles.fovBtn, { borderColor: colors.border }]}>
            <Text style={[styles.fovBtnText, { color: colors.primary }]}>+</Text>
          </Pressable>
        </View>
      )}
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
  surface: string;
  warning: string;
}) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignSelf: 'stretch',
      width: '100%',
      backgroundColor: colors.background,
    },
    cameraLayer: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      zIndex: 1,
    },
    markersLayer: {
      ...StyleSheet.absoluteFill,
      overflow: 'hidden',
      zIndex: 2,
    },
    torchPillOn: {
      borderColor: colors.border,
      backgroundColor: colors.warning + '33',
    },
    torchPillOff: {
      borderColor: colors.border,
      backgroundColor: 'transparent',
    },
    marker: {
      position: 'absolute',
      alignItems: 'center',
      marginLeft: -30,
      width: 60,
    },
    markerDim: {
      opacity: 0.35,
    },
    markerCamera: {
      transform: [{ translateY: -34 }],
    },
    markerChip: {
      alignItems: 'center',
      backgroundColor: 'rgba(4,4,10,0.55)',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    markerIcon: {
      fontSize: 26,
    },
    markerLabel: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.text,
      marginTop: 1,
      textShadowColor: '#000',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    markerSub: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.primary,
      textShadowColor: '#000',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    headingBlock: {
      position: 'absolute',
      top: spacing.md,
      left: 0,
      right: 0,
      alignItems: 'center',
      zIndex: 6,
    },
    debugWrap: {
      position: 'absolute',
      top: spacing.sm,
      left: spacing.sm,
      zIndex: 7,
      backgroundColor: 'rgba(4,4,10,0.78)',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.sm,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    debugText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.primary,
      fontFamily: 'monospace',
    },
    headingBig: {
      fontSize: 44,
      fontWeight: '900',
      color: colors.text,
      letterSpacing: 2,
      textShadowColor: colors.primary,
      textShadowOffset: { width: 0, height: 0 },
      textShadowRadius: 16,
    },
    headingCardinal: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.primary,
      marginTop: 2,
      textShadowColor: colors.primary,
      textShadowOffset: { width: 0, height: 0 },
      textShadowRadius: 10,
    },
    statusChip: {
      position: 'absolute',
      top: 84,
      left: 0,
      right: 0,
      alignItems: 'center',
      zIndex: 6,
    },
    statusText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
      backgroundColor: 'rgba(4,4,10,0.7)',
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
      borderRadius: radius.full,
      overflow: 'hidden',
    },
    cardLeft: {
      position: 'absolute',
      alignItems: 'center',
      marginLeft: -18,
      width: 36,
    },
    cardText: {
      fontSize: 26,
      fontWeight: '900',
      textShadowColor: '#000',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 4,
    },
    fallbackWrap: {
      position: 'absolute',
      bottom: spacing.xl,
      left: 0,
      right: 0,
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      zIndex: 5,
    },
    fallbackChip: {
      alignItems: 'center',
      backgroundColor: 'rgba(4,4,10,0.78)',
      borderWidth: 1,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      width: '100%',
    },
    fallbackTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.text,
      textAlign: 'center',
    },
    fallbackHint: {
      marginTop: 3,
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      textAlign: 'center',
    },
    fallbackDiag: {
      marginTop: 6,
      fontSize: 10,
      fontWeight: '700',
      color: colors.textMuted,
      textAlign: 'center',
      fontFamily: 'monospace',
    },
    fallbackRetry: {
      marginTop: spacing.sm,
      borderRadius: radius.full,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
    },
    fallbackRetryText: {
      fontSize: 12,
      fontWeight: '800',
    },
    warmupWrap: {
      position: 'absolute',
      bottom: spacing.xl,
      left: 0,
      right: 0,
      alignItems: 'center',
      zIndex: 5,
    },
    warmupChip: {
      backgroundColor: 'rgba(4,4,10,0.7)',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
      overflow: 'hidden',
    },
    warmupText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    topControls: {
      position: 'absolute',
      top: spacing.sm,
      right: spacing.sm,
      alignItems: 'flex-end',
      zIndex: 6,
      gap: spacing.xs,
    },
    controlPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(4,4,10,0.72)',
      borderWidth: 1,
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
    },
    controlPillIcon: {
      fontSize: 13,
      marginRight: 4,
    },
    controlPillText: {
      fontSize: 11,
      fontWeight: '800',
    },
    zoomWrap: {
      position: 'absolute',
      bottom: spacing.md,
      right: spacing.md,
      zIndex: 8,
      backgroundColor: 'rgba(4,4,10,0.78)',
      borderWidth: 1,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
    },
    zoomText: {
      fontSize: 12,
      fontWeight: '900',
      fontFamily: 'monospace',
    },
    cover: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
      backgroundColor: colors.background,
    },
    coverEmoji: {
      fontSize: 40,
      marginBottom: spacing.md,
    },
    coverTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
      textAlign: 'center',
    },
    neonButton: {
      marginTop: spacing.lg,
      borderRadius: radius.full,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.6,
      shadowRadius: 10,
      elevation: 4,
    },
    neonButtonText: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.primary,
    },
    crosshair: {
      position: 'absolute',
      top: '48%',
      left: '50%',
      zIndex: 3,
    },
    crossH: {
      width: 26,
      height: 2,
      marginLeft: -13,
    },
    crossV: {
      width: 2,
      height: 26,
      marginTop: -13,
    },
    crossDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      position: 'absolute',
      marginLeft: -4,
      marginTop: -4,
      shadowColor: colors.accent,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.8,
      shadowRadius: 6,
      elevation: 3,
    },
    fovWrap: {
      position: 'absolute',
      bottom: spacing.md,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      zIndex: 8,
      backgroundColor: 'rgba(4,4,10,0.78)',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.full,
      paddingHorizontal: spacing.xs,
      paddingVertical: 3,
    },
    fovBtn: {
      width: 30,
      height: 26,
      borderRadius: radius.full,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fovBtnText: {
      fontSize: 16,
      fontWeight: '900',
      lineHeight: 18,
    },
    fovValue: {
      minWidth: 46,
      textAlign: 'center',
      fontSize: 12,
      fontWeight: '800',
      color: colors.text,
      fontFamily: 'monospace',
      paddingHorizontal: 4,
    },
  });

export default CameraARView;
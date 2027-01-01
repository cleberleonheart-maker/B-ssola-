import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';

import {
  loadAppMode,
  loadBeaconEnabled,
  loadBeaconInterval,
  loadCheckInEnabled,
  loadCheckInInterval,
  loadDeclination,
  loadDisplayMode,
  loadEmergencyContact,
  loadFallDetectionEnabled,
  loadFixStaleMinutes,
  loadKeepAwake,
  loadLowPowerEnabled,
  loadUnitSystem,
  loadUseMils,
  loadVirtualWp,
  loadVoiceGuide,
  saveAppMode,
  saveBeaconEnabled,
  saveBeaconInterval,
  saveCheckInEnabled,
  saveCheckInInterval,
  saveDeclination,
  saveDisplayMode,
  saveEmergencyContact,
  saveFallDetectionEnabled,
  saveFixStaleMinutes,
  saveKeepAwake,
  saveLowPowerEnabled,
  saveUnitSystem,
  saveUseMils,
  saveVirtualWp,
  saveVoiceGuide,
  type AppMode,
  type DisplayMode,
} from '../../services/preferencesService';
import { FIX_STALE_DEFAULT_MIN } from '../../utils/fixQuality';
import {
  loadCalibration,
  type MagCalibration,
} from '../../services/calibrationService';
import { clearBeaconLastSent } from '../../services/preferencesService';
import { clearCheckInState, resetCheckIn } from '../../services/checkInService';
import { cancelCheckInAlarm } from '../../services/notifications';
import { DEFAULT_CHECK_IN_INTERVAL_MINUTES } from '../../utils/checkIn';
import { setKeepScreenOn } from '../../services/keepAwake';
import { logError } from '../../services/appError';
import { setUnitSystem, type UnitSystem } from '../../utils/units';
import type { Declination } from '../../utils/declination';

export type PreferencesState = {
  /** A calibração magnética gravada (state: a interface precisa de rerender). */
  calibration: MagCalibration | null;
  /** O mesmo objeto, por ref: o sensor lê sem reabrir o magnetómetro. */
  calibrationRef: MutableRefObject<MagCalibration | null>;
  calibrated: boolean;
  declination: Declination;
  declinationRef: MutableRefObject<Declination>;
  appMode: AppMode;
  displayMode: DisplayMode;
  voiceGuide: boolean;
  useMils: boolean;
  unitSystem: UnitSystem;
  keepAwake: boolean;
  emergencyContact: string;
  beaconEnabled: boolean;
  beaconIntervalMinutes: number;
  /** Check-in de segurança (ideia #130): opt-in, desligado por default. */
  checkInEnabled: boolean;
  checkInIntervalMinutes: number;
  /** Depois de quantos minutos o fix GPS passa a "antigo" (ideia #129). */
  fixStaleMinutes: number;
  fallDetection: boolean;
  /** Modo bateria fraca (ideia #132): opt-in, desligado por default. */
  lowPowerEnabled: boolean;
  virtualWpId: string | null;

  selectDisplayMode: (mode: DisplayMode) => void;
  selectAppMode: (mode: AppMode) => void;
  setDeclination: (decl: Declination) => void;
  toggleVoiceGuide: () => void;
  toggleMils: () => void;
  toggleUnitSystem: () => void;
  toggleKeepAwake: () => void;
  toggleBeacon: (enabled: boolean) => void;
  changeEmergencyContact: (contact: string) => void;
  changeBeaconInterval: (minutes: number) => void;
  toggleCheckIn: (enabled: boolean) => void;
  changeCheckInInterval: (minutes: number) => void;
  changeFixStaleMinutes: (minutes: number) => void;
  toggleFallDetection: (enabled: boolean) => void;
  toggleLowPower: (enabled: boolean) => void;
  selectVirtualWp: (id: string | null) => void;
  saveCalibration: (cal: MagCalibration | null) => void;
  /** Relê do armazenamento — usado depois de restaurar um backup. */
  reload: () => Promise<void>;
};

/**
 * As preferências da app: calibração, declinação, unidades, o compasso
 * falado, o beacon, a detecção de queda e o marco virtual.
 *
 * Todas as escritas são "fire-and-forget": uma preferência que não se
 * gravou não pode travar o ecrã — e o erro é engolido de propósito, porque
 * não há nada a fazer com ele.
 */
export const usePreferences = (): PreferencesState => {
  const [calibration, setCalibration] = useState<MagCalibration | null>(null);
  const calibrationRef = useRef<MagCalibration | null>(null);
  const [calibrated, setCalibrated] = useState(false);
  const [declination, setDeclinationState] = useState<Declination>({
    enabled: false,
    degrees: 0,
  });
  const declinationRef = useRef(declination);
  const [appMode, setAppModeState] = useState<AppMode>('full');
  const [displayMode, setDisplayModeState] = useState<DisplayMode>('compass');
  const [voiceGuide, setVoiceGuide] = useState(false);
  const [useMils, setUseMils] = useState(false);
  const [unitSystem, setUnitSystemState] = useState<UnitSystem>('metric');
  const [keepAwake, setKeepAwake] = useState(false);
  const [emergencyContact, setEmergencyContact] = useState('');
  const [beaconEnabled, setBeaconEnabled] = useState(false);
  const [beaconIntervalMinutes, setBeaconIntervalMinutes] = useState(30);
  const [checkInEnabled, setCheckInEnabled] = useState(false);
  const [checkInIntervalMinutes, setCheckInIntervalMinutes] = useState(
    DEFAULT_CHECK_IN_INTERVAL_MINUTES,
  );
  const [fixStaleMinutes, setFixStaleMinutes] = useState(FIX_STALE_DEFAULT_MIN);
  const [fallDetection, setFallDetection] = useState(false);
  const [lowPowerEnabled, setLowPowerEnabled] = useState(false);
  const [virtualWpId, setVirtualWpId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    await Promise.all([
      loadAppMode()
        .then(setAppModeState)
        .catch(error => logError('prefs.reload', error)),
      loadDeclination()
        .then(decl => {
          declinationRef.current = decl;
          setDeclinationState(decl);
        })
        .catch(error => logError('prefs.reload', error)),
      loadVoiceGuide()
        .then(setVoiceGuide)
        .catch(error => logError('prefs.reload', error)),
      loadVirtualWp()
        .then(setVirtualWpId)
        .catch(error => logError('prefs.reload', error)),
      loadUseMils()
        .then(setUseMils)
        .catch(error => logError('prefs.reload', error)),
      loadUnitSystem()
        .then(units => {
          setUnitSystem(units);
          setUnitSystemState(units);
        })
        .catch(error => logError('prefs.reload', error)),
    ]);
  }, []);

  useEffect(() => {
    loadCalibration()
      .then(cal => {
        calibrationRef.current = cal;
        setCalibration(cal);
        setCalibrated(cal !== null);
      })
      .catch(error => logError('prefs.load', error));
    loadDeclination()
      .then(decl => {
        declinationRef.current = decl;
        setDeclinationState(decl);
      })
      .catch(error => logError('prefs.load', error));
    loadAppMode()
      .then(setAppModeState)
      .catch(error => logError('prefs.load', error));
    loadDisplayMode()
      .then(setDisplayModeState)
      .catch(error => logError('prefs.load', error));
    loadVoiceGuide()
      .then(setVoiceGuide)
      .catch(error => logError('prefs.load', error));
    loadVirtualWp()
      .then(id => {
        setVirtualWpId(id);
      })
      .catch(error => logError('prefs.load', error));
    loadUseMils()
      .then(setUseMils)
      .catch(error => logError('prefs.load', error));
    loadUnitSystem()
      .then(units => {
        setUnitSystem(units);
        setUnitSystemState(units);
      })
      .catch(error => logError('prefs.load', error));
    loadKeepAwake()
      .then(setKeepAwake)
      .catch(error => logError('prefs.load', error));
    loadEmergencyContact()
      .then(setEmergencyContact)
      .catch(error => logError('prefs.load', error));
    loadBeaconEnabled()
      .then(setBeaconEnabled)
      .catch(error => logError('prefs.load', error));
    loadBeaconInterval()
      .then(setBeaconIntervalMinutes)
      .catch(error => logError('prefs.load', error));
    loadCheckInEnabled()
      .then(setCheckInEnabled)
      .catch(error => logError('prefs.load', error));
    loadCheckInInterval()
      .then(setCheckInIntervalMinutes)
      .catch(error => logError('prefs.load', error));
    loadFixStaleMinutes()
      .then(setFixStaleMinutes)
      .catch(error => logError('prefs.load', error));
    loadFallDetectionEnabled()
      .then(setFallDetection)
      .catch(error => logError('prefs.load', error));
    loadLowPowerEnabled()
      .then(setLowPowerEnabled)
      .catch(error => logError('prefs.load', error));
  }, []);

  // Tela sempre acesa: aplica na janela da Activity sempre que o toggle (ou a
  // preferência carregada no arranque) mudar
  useEffect(() => {
    setKeepScreenOn(keepAwake);
  }, [keepAwake]);

  const selectDisplayMode = useCallback((mode: DisplayMode) => {
    setDisplayModeState(mode);
    saveDisplayMode(mode).catch(error => logError('prefs.save', error));
  }, []);

  const selectAppMode = useCallback((mode: AppMode) => {
    setAppModeState(mode);
    saveAppMode(mode).catch(error => logError('prefs.save', error));
  }, []);

  const setDeclination = useCallback((decl: Declination) => {
    declinationRef.current = decl;
    setDeclinationState(decl);
    saveDeclination(decl).catch(error => logError('prefs.save', error));
  }, []);

  const toggleVoiceGuide = useCallback(() => {
    setVoiceGuide(prev => {
      const next = !prev;
      saveVoiceGuide(next).catch(error => logError('prefs.save', error));
      return next;
    });
  }, []);

  const toggleMils = useCallback(() => {
    setUseMils(prev => {
      const next = !prev;
      saveUseMils(next).catch(error => logError('prefs.save', error));
      return next;
    });
  }, []);

  const toggleUnitSystem = useCallback(() => {
    setUnitSystemState(prev => {
      const next: UnitSystem = prev === 'imperial' ? 'metric' : 'imperial';
      saveUnitSystem(next).catch(error => logError('prefs.save', error));
      // aplica já na fonte: as formatações leem a escolha viva em `units.ts`
      setUnitSystem(next);
      return next;
    });
  }, []);

  const toggleKeepAwake = useCallback(() => {
    setKeepAwake(prev => {
      const next = !prev;
      saveKeepAwake(next).catch(error => logError('prefs.save', error));
      return next;
    });
  }, []);

  const toggleBeacon = useCallback((enabled: boolean) => {
    setBeaconEnabled(enabled);
    saveBeaconEnabled(enabled).catch(error => logError('prefs.save', error));
    // Ligar o beacon conta como pedir um aviso: o primeiro não espera o
    // intervalo inteiro.
    if (enabled) {
      clearBeaconLastSent().catch(error => logError('prefs.save', error));
    }
  }, []);

  const changeEmergencyContact = useCallback((contact: string) => {
    setEmergencyContact(contact);
    saveEmergencyContact(contact).catch(error => logError('prefs.save', error));
  }, []);

  const changeBeaconInterval = useCallback((minutes: number) => {
    setBeaconIntervalMinutes(minutes);
    saveBeaconInterval(minutes).catch(error => logError('prefs.save', error));
  }, []);

  const toggleCheckIn = useCallback(
    (enabled: boolean) => {
      setCheckInEnabled(enabled);
      saveCheckInEnabled(enabled).catch(error => logError('prefs.save', error));
      if (enabled) {
        resetCheckIn(checkInIntervalMinutes).catch(error =>
          logError('checkin.reset', error),
        );
      } else {
        void cancelCheckInAlarm();
        clearCheckInState().catch(error => logError('checkin.clear', error));
      }
    },
    [checkInIntervalMinutes],
  );

  const changeCheckInInterval = useCallback((minutes: number) => {
    setCheckInIntervalMinutes(minutes);
    saveCheckInInterval(minutes).catch(error => logError('prefs.save', error));
    // O próximo prazo passa a contar da mudança, para o ecrã não prometer um
    // prazo antigo que já não corresponde ao intervalo escolhido.
    resetCheckIn(minutes).catch(error => logError('checkin.reset', error));
  }, []);

  const changeFixStaleMinutes = useCallback((minutes: number) => {
    setFixStaleMinutes(minutes);
    saveFixStaleMinutes(minutes).catch(error => logError('prefs.save', error));
  }, []);

  const toggleFallDetection = useCallback((enabled: boolean) => {
    setFallDetection(enabled);
    saveFallDetectionEnabled(enabled).catch(error => logError('prefs.save', error));
  }, []);

  const toggleLowPower = useCallback((enabled: boolean) => {
    setLowPowerEnabled(enabled);
    saveLowPowerEnabled(enabled).catch(error => logError('prefs.save', error));
  }, []);

  const selectVirtualWp = useCallback((id: string | null) => {
    setVirtualWpId(id);
    saveVirtualWp(id).catch(error => logError('prefs.save', error));
  }, []);

  const saveCalibrationValue = useCallback((cal: MagCalibration | null) => {
    calibrationRef.current = cal;
    setCalibration(cal);
    setCalibrated(cal !== null);
  }, []);

  return {
    calibration,
    calibrationRef,
    calibrated,
    declination,
    declinationRef,
    appMode,
    displayMode,
    voiceGuide,
    useMils,
    unitSystem,
    keepAwake,
    emergencyContact,
    beaconEnabled,
    beaconIntervalMinutes,
    checkInEnabled,
    checkInIntervalMinutes,
    fixStaleMinutes,
    fallDetection,
    lowPowerEnabled,
    virtualWpId,
    selectDisplayMode,
    selectAppMode,
    setDeclination,
    toggleVoiceGuide,
    toggleMils,
    toggleUnitSystem,
    toggleKeepAwake,
    toggleBeacon,
    changeEmergencyContact,
    changeBeaconInterval,
    toggleCheckIn,
    changeCheckInInterval,
    changeFixStaleMinutes,
    toggleFallDetection,
    toggleLowPower,
    selectVirtualWp,
    saveCalibration: saveCalibrationValue,
    reload,
  };
};

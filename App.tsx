import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import CompassScreen from './src/screens/CompassScreen';
import { ThemeProvider, useThemeColors, useTheme } from './src/theme/ThemeContext';
import { LanguageProvider } from './src/i18n/LanguageContext';
import { AssistantProvider } from './src/assistant/AssistantContext';
import AssistantModal from './src/components/AssistantModal';
import WhatsNewModal from './src/components/WhatsNewModal';
import { CrashBoundary } from './src/components/CrashBoundary';
import UpdateAvailableModal from './src/components/UpdateAvailableModal';
import LocationGate from './src/components/LocationGate';
import LockScreen from './src/components/LockScreen';
import { loadLockBiometric, loadLockPin } from './src/services/preferencesService';
import { shouldRelock } from './src/utils/appLock';
import {
  getPinAttempts,
  loadPinAttempts,
  resetPinAttempts,
  savePinAttempts,
  subscribePinAttempts,
} from './src/services/pinAttemptsService';
import {
  EMPTY_PIN_ATTEMPTS,
  attemptsLeft as pinAttemptsLeft,
  isPinLocked,
  registerFailedAttempt,
  type PinAttemptState,
} from './src/utils/pinAttempts';
import {
  loadChangelogSeen,
  markChangelogSeen,
} from './src/services/changelogSeen';
import { APP_VERSION_CODE } from './src/version.generated';
import {
  checkForUpdate,
  rememberUpdateOffer,
  type AvailableUpdate,
} from './src/services/versionService';
import { loadSoundPref } from './src/services/sound';

function Root() {
  const colors = useThemeColors();
  const { theme } = useTheme();
  const [showUpdate, setShowUpdate] = useState(false);
  const [changelogFrom, setChangelogFrom] = useState<number | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdate | null>(
    null,
  );
  const [lock, setLock] = useState<{
    pin: string | null;
    unlocked: boolean;
    biometric: boolean;
  }>({
    pin: null,
    unlocked: true,
    biometric: true,
  });
  const backgroundedAt = useRef<number | null>(null);
  const [attempts, setAttempts] = useState<PinAttemptState>(EMPTY_PIN_ATTEMPTS);

  useEffect(() => {
    const unsubscribe = subscribePinAttempts(setAttempts);
    void loadPinAttempts();
    return unsubscribe;
  }, []);

  // A preferência "sons dos sensores" tem de ser carregada no arranque: sem
  // isto, desligar o som e reiniciar a app fazia os bipes voltarem mesmo
  // com a preferência em "off" (só era lida ao abrir as Configurações).
  useEffect(() => {
    void loadSoundPref();
  }, []);

  useEffect(() => {
    void Promise.all([loadLockPin(), loadLockBiometric()]).then(([pin, biometric]) =>
      setLock({ pin, unlocked: pin == null, biometric }),
    );
  }, []);

  // Voltar a trancar ao voltar do fundo: o bloqueio que só existe na
  // abertura não protege nada quando o telemóvel é emprestado com o app
  // aberto. A janela de tolerância está em `shouldRelock`.
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'background') {
        backgroundedAt.current = Date.now();
        return;
      }
      if (next !== 'active' || backgroundedAt.current == null) return;
      const at = backgroundedAt.current;
      backgroundedAt.current = null;
      setLock(prev => {
        if (!shouldRelock({ hasPin: prev.pin != null, backgroundedAt: at, now: Date.now() })) {
          return prev;
        }
        return { ...prev, unlocked: false };
      });
      // A biometria pode ter sido desligada nas Configurações enquanto o app
      // estava em segundo plano: relê-la evita destrancar com o dedo quando o
      // utilizador já não quer isso.
      void loadLockBiometric().then(biometric =>
        setLock(prev => (prev.biometric === biometric ? prev : { ...prev, biometric })),
      );
    });
    return () => sub.remove();
  }, []);

  const handleUnlock = useCallback(
    (entered: string): boolean => {
      // A string vazia é o atalho da biometria: só passa se ela estiver ligada.
      const viaBiometric = entered === '' && lock.biometric;
      if (lock.pin !== null && (entered === lock.pin || viaBiometric)) {
        resetPinAttempts();
        setLock(prev => ({ ...prev, unlocked: true }));
        return true;
      }
      const now = Date.now();
      const current = getPinAttempts();
      if (isPinLocked(current, now)) return false;
      savePinAttempts(registerFailedAttempt(current, now));
      return false;
    },
    [lock.biometric, lock.pin],
  );

  useEffect(() => {
    void loadChangelogSeen().then(from => {
      if (from !== APP_VERSION_CODE) {
        setChangelogFrom(from);
        setShowUpdate(true);
      }
    });
  }, []);

  // Marcar no fechar, e não no abrir: se o processo morre com o modal na tela,
  // o intervalo de versões continua guardado e aparece de novo.
  const closeWhatsNew = useCallback(() => {
    setShowUpdate(false);
    setChangelogFrom(null);
    void markChangelogSeen(APP_VERSION_CODE);
  }, []);

  useEffect(() => {
    void checkForUpdate().then(update => {
      if (update) {
        void rememberUpdateOffer(update.versionCode);
        setAvailableUpdate(update);
      }
    });
  }, []);

  const closeUpdate = useCallback(() => {
    if (availableUpdate) {
      void rememberUpdateOffer(availableUpdate.versionCode);
    }
    setAvailableUpdate(null);
  }, [availableUpdate]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
      <LocationGate>
        {lock.unlocked ? <CompassScreen /> : null}
      </LocationGate>
      <WhatsNewModal
        visible={showUpdate}
        lastSeen={changelogFrom}
        onClose={closeWhatsNew}
      />
      <UpdateAvailableModal
        visible={availableUpdate !== null}
        versionName={availableUpdate?.versionName ?? ''}
        updateUrl={availableUpdate?.updateUrl ?? ''}
        message={availableUpdate?.message ?? null}
        required={availableUpdate?.required ?? false}
        apkSha256={availableUpdate?.apkSha256 ?? null}
        hashConflict={availableUpdate?.hashConflict ?? false}
        onClose={closeUpdate}
      />
      {lock.pin !== null && !lock.unlocked && (
        <LockScreen
          onUnlock={handleUnlock}
          biometricEnabled={lock.biometric}
          lockedUntil={attempts.lockedUntil}
          attemptsLeft={pinAttemptsLeft(attempts)}
        />
      )}
    </View>
  );
}

function App() {
  return (
    <CrashBoundary>
      <SafeAreaProvider>
        <LanguageProvider>
          <ThemeProvider>
            <AssistantProvider>
              <Root />
              <AssistantModal />
            </AssistantProvider>
          </ThemeProvider>
        </LanguageProvider>
      </SafeAreaProvider>
    </CrashBoundary>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default App;
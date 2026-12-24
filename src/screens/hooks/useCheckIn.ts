import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { logError } from '../../services/appError';
import {
  clearCheckInState,
  confirmCheckIn,
  loadCheckInState,
  startCheckInLoop,
} from '../../services/checkInService';
import {
  cancelCheckInAlarm,
  showCheckInAlarmNotification,
  showCheckInReminderNotification,
} from '../../services/notifications';
import type { Lang, Translator } from '../../i18n/strings';
import {
  checkInPhase,
  formatCheckInClock,
  formatCheckInRemaining,
  type CheckInPhase,
  type CheckInState,
} from '../../utils/checkIn';

export type UseCheckInOptions = {
  /** Opt-in: nada corre quando desligado (default). */
  enabled: boolean;
  intervalMinutes: number;
  /** Contacto de emergência; sem ele o SMS nunca é oferecido. */
  contact: string;
  t: Translator;
  lang: Lang;
  /** Abre o ecrã de SOS, onde o SMS sai só com consentimento. */
  onOpenSos: () => void;
};

export type CheckInStatus = {
  /** Próximo prazo legível, para mostrar sempre na interface. */
  nextLabel: string | null;
  phase: CheckInPhase | null;
  /** "Estou bem": cala o alarme e reinicia o prazo. */
  confirm: () => void;
};

const LOCALE: Record<Lang, string> = {
  pt: 'pt-BR',
  en: 'en-US',
  es: 'es-ES',
};

/**
 * O ciclo de check-in de segurança (ideia #130).
 *
 * Três degraus, nesta ordem: lembrete no prazo, alarme local forte se não
 * confirmar, e só depois a opção de enviar SMS ao contacto guardado. O SMS
 * nunca é enviado daqui — abrir o SOS é a única acção possível e quem decide
 * é a pessoa.
 */
export const useCheckIn = ({
  enabled,
  intervalMinutes,
  contact,
  t,
  lang,
  onOpenSos,
}: UseCheckInOptions): CheckInStatus => {
  const [state, setState] = useState<CheckInState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const remindPromptRef = useRef(false);
  const alarmPromptRef = useRef(false);

  const confirm = useCallback(() => {
    void cancelCheckInAlarm();
    confirmCheckIn(intervalMinutes)
      .then(setState)
      .catch(error => logError('checkin.confirm', error));
  }, [intervalMinutes]);

  useEffect(() => {
    remindPromptRef.current = false;
    alarmPromptRef.current = false;
    if (!enabled) {
      setState(null);
      void cancelCheckInAlarm();
      clearCheckInState().catch(error => logError('checkin.clear', error));
      return;
    }
    let alive = true;
    loadCheckInState()
      .then(s => {
        if (alive) setState(s);
      })
      .catch(error => logError('checkin.load', error));
    return () => {
      alive = false;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const stop = startCheckInLoop({
      intervalMinutes,
      onReminder: s => {
        setState(s);
        void showCheckInReminderNotification(t);
        if (remindPromptRef.current) return;
        remindPromptRef.current = true;
        Alert.alert(t('checkin_confirm_title'), t('checkin_confirm_body'), [
          {
            text: t('checkin_confirm_yes'),
            onPress: () => {
              remindPromptRef.current = false;
              confirm();
            },
          },
          {
            text: t('checkin_confirm_later'),
            style: 'cancel',
            onPress: () => {
              remindPromptRef.current = false;
            },
          },
        ]);
      },
      onAlarm: s => {
        setState(s);
        void showCheckInAlarmNotification(t);
        if (alarmPromptRef.current) return;
        alarmPromptRef.current = true;
        const buttons: {
          text: string;
          onPress?: () => void;
          style?: 'default' | 'cancel' | 'destructive';
        }[] = [
          {
            text: t('checkin_confirm_yes'),
            onPress: () => {
              alarmPromptRef.current = false;
              confirm();
            },
          },
        ];
        // Só depois do alarme, e só se houver contacto, se oferece o SMS.
        // Abrir o ecrã de SOS não envia nada: o envio pede confirmação lá.
        if (contact.trim()) {
          buttons.push({
            text: t('checkin_send_sms'),
            onPress: () => {
              alarmPromptRef.current = false;
              onOpenSos();
            },
          });
        }
        buttons.push({
          text: t('checkin_alarm_dismiss'),
          style: 'cancel',
          onPress: () => {
            alarmPromptRef.current = false;
          },
        });
        Alert.alert(t('checkin_alarm_title'), t('checkin_alarm_body'), buttons);
      },
    });
    return stop;
  }, [enabled, intervalMinutes, contact, t, confirm, onOpenSos]);

  const phase = state ? checkInPhase(state, now) : null;
  const nextLabel =
    !state || phase === null
      ? null
      : phase === 'alarm'
      ? t('checkin_alarm_now')
      : t('checkin_deadline', {
          in: formatCheckInRemaining(state.dueAt, now, t),
          at: formatCheckInClock(state.dueAt, LOCALE[lang]),
        });

  return { nextLabel, phase, confirm };
};

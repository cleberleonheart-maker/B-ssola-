import React, { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { useLanguage } from '../../i18n/LanguageContext';
import { useThemeColors } from '../../theme/ThemeContext';
import {
  BACKGROUND_PERMISSIONS,
  clearLocalPrivacyData,
  collectPrivacySnapshot,
  type PrivacySnapshot,
} from '../../services/privacyService';
import {
  Caption,
  Chevron,
  GroupCard,
  GroupRow,
  IconChip,
  RowBody,
  SectionLabel,
} from './primitives';

/**
 * Central de privacidade (ideia #139).
 *
 * Três perguntas numa só tela, sem espalhar a resposta por Configurações:
 * o que ficou guardado no aparelho, o que a app pode usar em segundo plano,
 * e como apagar os dados locais. O botão de limpeza nunca mexe na nuvem nem
 * na conta — para isso existe "Apagar conta" em Conta (#101), e a confirmação
 * diz exactamente o que se perde antes de tocar em nada.
 */

const EMPTY: PrivacySnapshot = {
  waypoints: 0,
  tracks: 0,
  notes: 0,
  photos: 0,
  position: false,
  whereabouts: 0,
};

const PrivacySection = () => {
  const { t } = useLanguage();
  const colors = useThemeColors();
  const [snapshot, setSnapshot] = useState<PrivacySnapshot | null>(null);
  const [limpando, setLimpando] = useState(false);

  const refresh = useCallback(() => {
    collectPrivacySnapshot()
      .then(setSnapshot)
      .catch(() => setSnapshot(null));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const apagar = async () => {
    setLimpando(true);
    const ok = await clearLocalPrivacyData();
    setLimpando(false);
    Alert.alert(
      ok ? t('privacy_clear_done_title') : t('privacy_clear_error_title'),
      ok ? t('privacy_clear_done_desc') : t('privacy_clear_error_desc'),
    );
    refresh();
  };

  const confirmar = () => {
    if (limpando) return;
    Alert.alert(
      t('privacy_clear_confirm_title'),
      t('privacy_clear_confirm_desc'),
      [
        { text: t('privacy_clear_cancel'), style: 'cancel' },
        {
          text: t('privacy_clear_do'),
          style: 'destructive',
          onPress: () => {
            void apagar();
          },
        },
      ],
    );
  };

  const s = snapshot ?? EMPTY;
  const storedRows = [
    { icon: '📍', label: t('privacy_data_waypoints'), value: String(s.waypoints) },
    { icon: '🧵', label: t('privacy_data_tracks'), value: String(s.tracks) },
    { icon: '📝', label: t('privacy_data_notes'), value: String(s.notes) },
    { icon: '🖼️', label: t('privacy_data_photos'), value: String(s.photos) },
    {
      icon: '🧭',
      label: t('privacy_data_position'),
      value: s.position ? t('privacy_position_yes') : t('privacy_position_no'),
    },
    {
      icon: '🚶',
      label: t('privacy_data_whereabouts'),
      value: String(s.whereabouts),
    },
  ];

  return (
    <>
      <SectionLabel label={t('set_section_privacy')} />
      <GroupCard>
        <GroupRow>
          <IconChip icon="🔎" />
          <RowBody
            label={t('privacy_stored_title')}
            sub={t('privacy_stored_sub')}
            lines={3}
          />
        </GroupRow>
        {storedRows.map(row => (
          <GroupRow key={row.label} divider>
            <IconChip icon={row.icon} />
            <RowBody
              label={row.label}
              sub={row.value}
              subColor={colors.text}
            />
          </GroupRow>
        ))}
      </GroupCard>

      <Caption label={t('privacy_permissions_title')} />
      <GroupCard>
        {BACKGROUND_PERMISSIONS.map((perm, index) => (
          <GroupRow key={perm.labelKey} divider={index > 0}>
            <IconChip icon={perm.icon} />
            <RowBody
              label={t(perm.labelKey)}
              sub={t(perm.descKey)}
              lines={3}
            />
          </GroupRow>
        ))}
        <GroupRow divider>
          <IconChip icon="📖" />
          <RowBody
            label={t('privacy_note_title')}
            sub={t('privacy_note_desc')}
            lines={4}
          />
        </GroupRow>
      </GroupCard>

      <GroupCard>
        <GroupRow onPress={confirmar} disabled={limpando}>
          <IconChip icon={limpando ? '⏳' : '🧹'} />
          <RowBody
            label={t('privacy_clear_title')}
            sub={limpando ? t('privacy_clear_working') : t('privacy_clear_sub')}
            subColor={colors.danger}
            lines={3}
          />
          <Chevron text={limpando ? '…' : '›'} />
        </GroupRow>
      </GroupCard>
    </>
  );
};

export default PrivacySection;

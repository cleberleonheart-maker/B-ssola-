import type { Translator } from '../i18n/strings';

export type ChangelogEntry = { icon: string; title: string; desc: string };

export type ChangelogBuild = { code: number; entries: ChangelogEntry[] };

/**
 * Uma entrada por build (o `versionCode`, que é o número que o Android
 * incrementa). A chave é o código e não o nome da versão porque só o build
 * atual é escrito no APK: os nomes antigos (`v7.4`, `v7.9`) existem apenas no
 * histórico do git e na tabela `app_version` da nuvem.
 */
const CHANGELOG: Record<number, (t: Translator) => ChangelogEntry[]> = {
  230: t => [
    {
      icon: '⬇️',
      title: t('wn_clinometer_title'),
      desc: t('wn_clinometer_desc'),
    },
  ],
  231: t => [
    {
      icon: '📍',
      title: t('wn_quickshare_title'),
      desc: t('wn_quickshare_desc'),
    },
    {
      icon: '🔊',
      title: t('wn_arrival_title'),
      desc: t('wn_arrival_desc'),
    },
  ],
  229: t => [
    {
      icon: '🗺️',
      title: t('wn_route_title'),
      desc: t('wn_route_desc'),
    },
  ],
  228: t => [
    {
      icon: '🔋',
      title: t('wn_lowpower_title'),
      desc: t('wn_lowpower_desc'),
    },
  ],
  227: t => [
    {
      icon: '✅',
      title: t('wn_checkin_title'),
      desc: t('wn_checkin_desc'),
    },
  ],
  226: t => [
    {
      icon: '🧲',
      title: t('wn_metal_title'),
      desc: t('wn_metal_desc'),
    },
  ],
  225: t => [
    {
      icon: '🤖',
      title: t('wn_kefera_title'),
      desc: t('wn_kefera_desc'),
    },
  ],
  224: t => [
    {
      icon: '🗂️',
      title: t('wn_group_title'),
      desc: t('wn_group_desc'),
    },
  ],
  223: t => [
    {
      icon: '🛡️',
      title: t('wn_privclear_title'),
      desc: t('wn_privclear_desc'),
    },
  ],
  222: t => [
    {
      icon: '✅',
      title: t('wn_checkin_title'),
      desc: t('wn_checkin_desc'),
    },
  ],
  221: t => [
    {
      icon: '🛡️',
      title: t('wn_privacy_title'),
      desc: t('wn_privacy_desc'),
    },
  ],
  220: t => [
    {
      icon: '🖼️',
      title: t('wn_photo_sync_title'),
      desc: t('wn_photo_sync_desc'),
    },
  ],
  219: t => [
    {
      icon: '🛡️',
      title: t('wn_error_reporting_title'),
      desc: t('wn_error_reporting_desc'),
    },
    {
      icon: '📡',
      title: t('wn_data_safety_title'),
      desc: t('wn_data_safety_desc'),
    },
  ],
  218: t => [
    {
      icon: '🛰️',
      title: t('wn_fix_age_title'),
      desc: t('wn_fix_age_desc'),
    },
  ],
  217: t => [
    {
      icon: '🧲',
      title: t('wn_heading_quality_title'),
      desc: t('wn_heading_quality_desc'),
    },
    {
      icon: '📥',
      title: t('wn_wp_import_title'),
      desc: t('wn_wp_import_desc'),
    },
  ],
  216: t => [
    {
      icon: '📍',
      title: t('wn_geofence_adv_title'),
      desc: t('wn_geofence_adv_desc'),
    },
    {
      icon: '🧾',
      title: t('wn_arrival_history_title'),
      desc: t('wn_arrival_history_desc'),
    },
  ],
  215: t => [
    { icon: '🔒', title: t('wn_pinlock_title'), desc: t('wn_pinlock_desc') },
    { icon: '🧭', title: t('wn_nogps_title'), desc: t('wn_nogps_desc') },
    { icon: '📴', title: t('wn_alertscache_title'), desc: t('wn_alertscache_desc') },
    { icon: '🎆', title: t('wn_newyear_title'), desc: t('wn_newyear_desc') },
  ],
  214: t => [
    { icon: '📍', title: t('wn_geofence_title'), desc: t('wn_geofence_desc') },
    { icon: '♿', title: t('wn_a11y_title'), desc: t('wn_a11y_desc') },
    { icon: '🎄', title: t('wn_christmas_title'), desc: t('wn_christmas_desc') },
  ],
  213: t => [
    { icon: '🎨', title: t('wn_hyperglass_title'), desc: t('wn_hyperglass_desc') },
  ],
  212: t => [
    { icon: '🧲', title: t('wn_emf_csv_title'), desc: t('wn_emf_csv_desc') },
    { icon: '🛡️', title: t('wn_sync_hardening_title'), desc: t('wn_sync_hardening_desc') },
    { icon: '🗺️', title: t('wn_track_import_title'), desc: t('wn_track_import_desc') },
  ],
  211: t => [
    { icon: '📍', title: t('wn_utmfix_title'), desc: t('wn_utmfix_desc') },
    { icon: '🧮', title: t('wn_dmsfix_title'), desc: t('wn_dmsfix_desc') },
    { icon: '🔄', title: t('wn_updateptr_title'), desc: t('wn_updateptr_desc') },
  ],
  210: t => [
    { icon: '📡', title: t('wn_sos_live_title'), desc: t('wn_sos_live_desc') },
  ],
  209: t => [
    { icon: '🚨', title: t('wn_sos_silent_title'), desc: t('wn_sos_silent_desc') },
  ],
  208: t => [
    { icon: '🚨', title: t('wn_sos_attack_title'), desc: t('wn_sos_attack_desc') },
  ],
  207: t => [
    { icon: '🔗', title: t('wn_track_link_title'), desc: t('wn_track_link_desc') },
  ],
  206: t => [
    { icon: '🧩', title: t('wn_tiles_all_title'), desc: t('wn_tiles_all_desc') },
  ],
  205: t => [
    { icon: '🧩', title: t('wn_tiles_settings_title'), desc: t('wn_tiles_settings_desc') },
  ],
  204: t => [
    { icon: '🧩', title: t('wn_tiles_title'), desc: t('wn_tiles_desc') },
  ],
  203: t => [
    { icon: '⭐', title: t('wn_stars_title'), desc: t('wn_stars_desc') },
  ],
  202: t => [
    { icon: '⭐', title: t('wn_polaris_title'), desc: t('wn_polaris_desc') },
    { icon: '📡', title: t('wn_widgetshare_title'), desc: t('wn_widgetshare_desc') },
  ],
  201: t => [
    { icon: '🗺️', title: t('wn_whereabouts_title'), desc: t('wn_whereabouts_desc') },
    { icon: '💬', title: t('wn_whatsappfix_title'), desc: t('wn_whatsappfix_desc') },
  ],
  200: t => [
    { icon: '📌', title: t('wn_emfsurvey_title'), desc: t('wn_emfsurvey_desc') },
  ],
  199: t => [
    { icon: '🔐', title: t('wn_lock_title'), desc: t('wn_lock_desc') },
    { icon: '📟', title: t('wn_diag_title'), desc: t('wn_diag_desc') },
    { icon: '🆘', title: t('wn_sos_title'), desc: t('wn_sos_desc') },
    { icon: '📐', title: t('wn_triwp_title'), desc: t('wn_triwp_desc') },
  ],
  196: t => [
    { icon: '🔲', title: t('wn_qr_title'), desc: t('wn_qr_desc') },
  ],
  194: t => [
    { icon: '🎙️', title: t('wn_voiceprev_title'), desc: t('wn_voiceprev2_desc') },
  ],
  193: t => [
    { icon: '🆘', title: t('wn_sosbatt_title'), desc: t('wn_sosbatt_desc') },
    { icon: '🧭', title: t('wn_tiltfix_title'), desc: t('wn_tiltfix_desc') },
    { icon: '🎙️', title: t('wn_voiceprev_title'), desc: t('wn_voiceprev_desc') },
  ],
  192: t => [
    { icon: '🎙️', title: t('wn_wakecmd_title'), desc: t('wn_wakecmd_desc') },
  ],
  191: t => [
    { icon: '📐', title: t('wn_heightavg_title'), desc: t('wn_heightavg_desc') },
    { icon: '🧲', title: t('wn_emfcal_title'), desc: t('wn_emfcal_desc') },
  ],
  190: t => [
    { icon: '🎙️', title: t('as_wake_on_label'), desc: t('as_voice_fix2_desc') },
  ],
  189: t => [
    { icon: '🎙️', title: t('as_wake_on_label'), desc: t('as_voice_fix_desc') },
  ],
  188: t => [
    { icon: '📋', title: t('cf_copied_title'), desc: t('cf_copied_msg') },
    { icon: '🔋', title: t('ui_battery'), desc: t('wn_bat_desc') },
  ],
  187: t => [
    { icon: '🤏', title: t('wn_pinchzoom_title'), desc: t('wn_pinchzoom_desc') },
  ],
  186: t => [
    { icon: '🐞', title: t('wn_voicereuse_title'), desc: t('wn_voicereuse_desc') },
  ],
  185: t => [
    { icon: '🐞', title: t('wn_voiceengine2_title'), desc: t('wn_voiceengine2_desc') },
  ],
  184: t => [
    { icon: '🐞', title: t('wn_voiceguard_title'), desc: t('wn_voiceguard_desc') },
  ],
  183: t => [
    { icon: '🆕', title: t('wn_voicefocus_title'), desc: t('wn_voicefocus_desc') },
  ],
  182: t => [
    { icon: '🆕', title: t('wn_voicefresh_title'), desc: t('wn_voicefresh_desc') },
  ],
  181: t => [
    { icon: '⏳', title: t('wn_voicewaits_title'), desc: t('wn_voicewaits_desc') },
  ],
  180: t => [
    { icon: '🔊', title: t('wn_voicelang_title'), desc: t('wn_voicelang_desc') },
  ],
  179: t => [
    { icon: '🎙️', title: t('wn_voicebusy_title'), desc: t('wn_voicebusy_desc') },
  ],
  178: t => [
    { icon: '🩺', title: t('wn_voicediag_title'), desc: t('wn_voicediag_desc') },
  ],
  177: t => [
    { icon: '🎙️', title: t('wn_voiceengine_title'), desc: t('wn_voiceengine_desc') },
  ],
  176: t => [
    { icon: '🎤', title: t('wn_voicemic_title'), desc: t('wn_voicemic_desc') },
    { icon: '👂', title: t('wn_wakeagain_title'), desc: t('wn_wakeagain_desc') },
  ],
  175: t => [
    { icon: '🌡️', title: t('wn_widgettemp_title'), desc: t('wn_widgettemp_desc') },
    { icon: '📏', title: t('wn_imperial_title'), desc: t('wn_imperial_desc') },
    { icon: '🌗', title: t('wn_autotheme_title'), desc: t('wn_autotheme_desc') },
    { icon: '🌆', title: t('wn_returndark_title'), desc: t('wn_returndark_desc') },
    { icon: '🕵️', title: t('wn_suggest_title'), desc: t('wn_suggest_desc') },
    { icon: '🔇', title: t('wn_mutekefera_title'), desc: t('wn_mutekefera_desc') },
    { icon: '🔻', title: t('wn_pressdrop_title'), desc: t('wn_pressdrop_desc') },
    { icon: '🐞', title: t('wn_bugreport_title'), desc: t('wn_bugreport_desc') },
    { icon: '📷', title: t('wn_fieldphoto_title'), desc: t('wn_fieldphoto_desc') },
  ],
  174: t => [
    { icon: '🔋', title: t('wn_livebattery_title'), desc: t('wn_livebattery_desc') },
  ],
  173: t => [
    { icon: '📧', title: t('wn_accountemail_title'), desc: t('wn_accountemail_desc') },
  ],
  172: t => [
    { icon: '🗑️', title: t('wn_accountdelete_title'), desc: t('wn_accountdelete_desc') },
  ],
  171: t => [
    { icon: '📡', title: t('wn_shares_title'), desc: t('wn_shares_desc') },
  ],
  170: t => [
    { icon: '🪟', title: t('wn_keepawakefix_title'), desc: t('wn_keepawakefix_desc') },
  ],
  169: t => [
    { icon: '📍', title: t('wn_poi_title'), desc: t('wn_poi_desc') },
  ],
  168: t => [
    { icon: '⚠️', title: t('wn_offroute_title'), desc: t('wn_offroute_desc') },
  ],
  167: t => [
    { icon: '💡', title: t('wn_keepawake_title'), desc: t('wn_keepawake_desc') },
  ],
  166: t => [
    { icon: '🦶', title: t('wn_cadencestep_title'), desc: t('wn_cadencestep_desc') },
  ],
  165: t => [
    { icon: '📐', title: t('wn_leveldeg_title'), desc: t('wn_leveldeg_desc') },
    { icon: '☀️', title: t('wn_solartheme_title'), desc: t('wn_solartheme_desc') },
    { icon: '👣', title: t('wn_cadence_title'), desc: t('wn_cadence_desc') },
    { icon: '🔭', title: t('wn_arelev_title'), desc: t('wn_arelev_desc') },
    { icon: '📶', title: t('wn_emfdir_title'), desc: t('wn_emfdir_desc') },
    { icon: '❄️', title: t('wn_emffreeze_title'), desc: t('wn_emffreeze_desc') },
  ],
  164: t => [
    { icon: '🔐', title: t('wn_apkhash_title'), desc: t('wn_apkhash_desc') },
  ],
  163: t => [
    { icon: '🧭', title: t('wn_liveheadingfix_title'), desc: t('wn_liveheadingfix_desc') },
    { icon: '📷', title: t('wn_zoomtext_title'), desc: t('wn_zoomtext_desc') },
  ],
  162: t => [
    { icon: '🗺️', title: t('wn_livetrack_title'), desc: t('wn_livetrack_desc') },
  ],
  161: t => [
    { icon: '⏱', title: t('wn_liveduration_title'), desc: t('wn_liveduration_desc') },
  ],
  160: t => [
    { icon: '📡', title: t('wn_cloudreason_title'), desc: t('wn_cloudreason_desc') },
  ],
  159: t => [
    { icon: '🔧', title: t('wn_cloudsilent_title'), desc: t('wn_cloudsilent_desc') },
    { icon: '🗺️', title: t('wn_minimap_title'), desc: t('wn_minimap_desc') },
  ],
  158: t => [
    { icon: '📡', title: t('wn_livenative_title'), desc: t('wn_livenative_desc') },
    { icon: '⏰', title: t('wn_liveexpired_title'), desc: t('wn_liveexpired_desc') },
    { icon: '📝', title: t('wn_whatsnew_title'), desc: t('wn_whatsnew_desc') },
    { icon: '⛔', title: t('wn_apkcancel_title'), desc: t('wn_apkcancel_desc') },
  ],
  157: t => [
    { icon: '🧪', title: t('wn_selftestfix_title'), desc: t('wn_selftestfix_desc') },
  ],
  156: t => [
    { icon: '🧪', title: t('wn_selftest_title'), desc: t('wn_selftest_desc') },
  ],
  155: t => [
    { icon: '📡', title: t('wn_livebg_title'), desc: t('wn_livebg_desc') },
  ],
  154: t => [
    { icon: '☀️', title: t('wn_calverify_title'), desc: t('wn_calverify_desc') },
  ],
  153: t => [
    { icon: '🧭', title: t('wn_livesrumo_title'), desc: t('wn_livesrumo_desc') },
  ],
  152: t => [
    { icon: '🛡️', title: t('wn_updatefix_title'), desc: t('wn_updatefix_desc') },
    { icon: '🧹', title: t('wn_tidy_title'), desc: t('wn_tidy_desc') },
  ],
  151: t => [
    { icon: '📡', title: t('wn_live_title'), desc: t('wn_live_desc') },
    { icon: '🛑', title: t('wn_livestop_title'), desc: t('wn_livestop_desc') },
    { icon: '🗺️', title: t('wn_liveview_title'), desc: t('wn_liveview_desc') },
  ],
  150: t => [
    { icon: '📡', title: t('wn_live_title'), desc: t('wn_live_desc') },
  ],
  149: t => [
    { icon: '🔄', title: t('wn_updcheck_title'), desc: t('wn_updcheck_desc') },
    { icon: '🧭', title: t('wn_dialcompact_title'), desc: t('wn_dialcompact_desc') },
  ],
  148: t => [
    { icon: '🗣', title: t('wn_voz_title'), desc: t('wn_voz_desc') },
    { icon: '📏', title: t('wn_odo_title'), desc: t('wn_odo_desc') },
    { icon: '🤖', title: t('wn_hist_title'), desc: t('wn_hist_desc') },
    { icon: '🔐', title: t('wn_pin_title'), desc: t('wn_pin_desc') },
    { icon: '💾', title: t('wn_backup_title'), desc: t('wn_backup_desc') },
    { icon: '🎯', title: t('wn_mils_title'), desc: t('wn_mils_desc') },
  ],
  147: t => [
    { icon: '📡', title: t('wn_emf_title'), desc: t('wn_emf_desc') },
  ],
  146: t => [
    { icon: '📐', title: t('wn_tri_title'), desc: t('wn_tri_desc') },
  ],
  145: t => [
    { icon: '☀️', title: t('wn_sun_title'), desc: t('wn_sun_desc') },
  ],
  144: t => [
    { icon: '⚡', title: t('wn_short_title'), desc: t('wn_short_desc') },
  ],
  143: t => [
    { icon: '↩️', title: t('wn_return_title'), desc: t('wn_return_desc') },
  ],
  142: t => [
    { icon: '🧭', title: t('wn_steady_title'), desc: t('wn_steady_desc') },
    { icon: '📷', title: t('wn_campro_title'), desc: t('wn_campro_desc') },
    { icon: '🗺️', title: t('wn_gpx_title'), desc: t('wn_gpx_desc') },
  ],
  141: t => [
    { icon: '⌖', title: t('wn_height_title'), desc: t('wn_height_desc') },
    { icon: '🚗', title: t('wn_car_title'), desc: t('wn_car_desc') },
  ],
  140: t => [
    { icon: '🧭', title: t('wn_arflat_title'), desc: t('wn_arflat_desc') },
    { icon: '🔋', title: t('wn_bat_title'), desc: t('wn_bat_desc') },
    { icon: '🎥', title: t('wn_fov_title'), desc: t('wn_fov_desc') },
  ],
  139: t => [
    { icon: '📷', title: t('wn_cam2_title'), desc: t('wn_cam2_desc') },
  ],
  138: t => [
    { icon: '📷', title: t('wn_cam2_title'), desc: t('wn_cam2_desc') },
  ],
  137: t => [
    { icon: '📷', title: t('wn_cam2_title'), desc: t('wn_cam2_desc') },
  ],
  136: t => [
    { icon: '📷', title: t('wn_cam2_title'), desc: t('wn_cam2_desc') },
  ],
  135: t => [
    { icon: '📷', title: t('wn_cam_title'), desc: t('wn_cam_desc') },
    { icon: '↩️', title: t('wn_back_title'), desc: t('wn_back_desc') },
    { icon: '🚨', title: t('wn_inmet_title'), desc: t('wn_inmet_desc') },
    { icon: '🔔', title: t('wn_notify_title'), desc: t('wn_notify_desc') },
  ],
};

const knownCodes = (): number[] =>
  Object.keys(CHANGELOG)
    .map(Number)
    .sort((a, b) => a - b);

/**
 * Entradas de um build só. Se o código não tem entrada escrita — build novo
 * cujo changelog ainda não foi redigido, ou downgrade para um código antigo —
 * cai na entrada conhecida imediatamente abaixo: é melhor mostrar o que houve
 * por último do que uma lista vazia.
 */
export const changelogFor = (code: number, t: Translator): ChangelogEntry[] => {
  const build = CHANGELOG[code];
  if (build) {
    return build(t);
  }
  const nearest = knownCodes().filter(known => known < code).pop();
  return nearest ? CHANGELOG[nearest](t) : [];
};

/**
 * Entradas acumuladas entre a última versão vista e a atual, do build mais
 * novo para o mais antigo.
 *
 * Três decisões:
 *
 * - `lastSeen` nulo (instalação nova) ou maior que `code` (downgrade) devolve
 *   só a versão atual. Quem acabou de instalar não tem 20 builds de atraso para
 *   ler, e quem desinstalou algo do nada não deve ver um retrocesso como se
 *   fosse novidade.
 * - O build atual entra sempre na lista, mesmo sem entrada própria: se a
 *   próxima build subir o código antes de o changelog ser escrito, o grupo
 *   mais novo continua sendo o que o usuário está usando.
 * - Repetição é removida pelo título, mantendo a ocorrência mais recente. Os
 *   builds 135–138 anunciam a mesma correção de câmera, e quem salta do 134
 *   para o 138 veria a mesma frase quatro vezes seguidas.
 */
export const changelogBetween = (
  lastSeen: number | null,
  code: number,
  t: Translator,
): ChangelogBuild[] => {
  const inRange =
    lastSeen == null
      ? []
      : knownCodes().filter(known => known > lastSeen && known <= code);

  const targets = Array.from(new Set([...inRange, code])).sort((a, b) => b - a);
  const current = changelogFor(code, t);
  const seenTitles = new Set<string>();
  const builds: ChangelogBuild[] = [];

  for (const target of targets) {
    const entries = (target === code ? current : CHANGELOG[target](t)).filter(
      entry => {
        if (seenTitles.has(entry.title)) return false;
        seenTitles.add(entry.title);
        return true;
      },
    );
    if (entries.length > 0) {
      builds.push({ code: target, entries });
    }
  }

  return builds;
};

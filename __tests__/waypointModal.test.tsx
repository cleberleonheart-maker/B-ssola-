import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act, ReactTestRenderer } from 'react-test-renderer';
import WaypointModal from '../src/components/WaypointModal';

jest.mock('../src/theme/ThemeContext', () => ({
  useTheme: () => ({
    colors: {
      surface: '#111',
      surfaceAlt: '#222',
      border: '#444',
      text: '#fff',
      textMuted: '#aaa',
      primary: '#0af',
      background: '#000',
      success: '#0a0',
      danger: '#f00',
      warning: '#fc0',
    },
  }),
}));

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({
    t: (key: string, params?: { count?: number }) =>
      key === 'gf_status_active' ? `Ativo em ${params?.count ?? 0}` : key,
  }),
}));

const pressables = (renderer: ReactTestRenderer) =>
  renderer.root.findAll(
    node =>
      typeof node.type !== 'string' &&
      (node.type as { name?: string }).name === 'Pressable',
    { deep: true },
  );

const texts = (renderer: ReactTestRenderer) =>
  renderer.root
    .findAllByType(Text)
    .map(node => {
      const children = node.props.children;
      return Array.isArray(children) ? children.join('') : String(children);
    })
    .join('\n');

const render = (props: Partial<React.ComponentProps<typeof WaypointModal>> = {}) => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      <WaypointModal
        visible
        onClose={jest.fn()}
        waypoints={[]}
        latitude={-23.5}
        longitude={-46.6}
        hasFix
        activeId={null}
        pinnedId={null}
        geofenceIssues={[]}
        geofenceStatus="ready"
        activeGeofenceCount={0}
        onRequestNotificationPermission={jest.fn()}
        onRequestBackgroundLocation={jest.fn()}
        onOpenLocationSettings={jest.fn()}
        onActivate={jest.fn()}
        onPin={jest.fn()}
        onAdd={jest.fn()}
        onDelete={jest.fn()}
        {...props}
      />,
    );
  });
  return renderer;
};

describe('WaypointModal', () => {
  it('mostra o estado do aviso de chegada', () => {
    const renderer = render({
      waypoints: [
        {
          id: 'w1',
          name: 'Casa',
          latitude: -23.5,
          longitude: -46.6,
          altitude: null,
          createdAt: 1,
        },
      ],
      activeGeofenceCount: 1,
    });

    expect(texts(renderer)).toContain('Ativo em 1');
  });

  it('não promete aviso de chegada quando não há nenhuma cerca ativa', () => {
    const renderer = render({
      waypoints: [
        {
          id: 'w1',
          name: 'Casa',
          latitude: -23.5,
          longitude: -46.6,
          altitude: null,
          createdAt: 1,
        },
      ],
      activeGeofenceCount: 0,
      geofenceStatus: 'ready',
    });

    expect(texts(renderer)).not.toContain('Ativo em');
  });

  it('mostra que está a ativar o aviso de chegada', () => {
    const renderer = render({
      waypoints: [
        {
          id: 'w1',
          name: 'Casa',
          latitude: -23.5,
          longitude: -46.6,
          altitude: null,
          createdAt: 1,
        },
      ],
      geofenceStatus: 'syncing',
    });

    expect(texts(renderer)).toContain('gf_status_syncing');
  });

  it('mostra as falhas e permite corrigir permissões', () => {
    const onOpenLocationSettings = jest.fn();
    const onRequestNotificationPermission = jest.fn();
    const onRequestBackgroundLocation = jest.fn();
    const renderer = render({
      geofenceIssues: ['no_background_permission', 'notification_denied'],
      onOpenLocationSettings,
      onRequestNotificationPermission,
      onRequestBackgroundLocation,
    });

    expect(texts(renderer)).toContain('• gf_issue_no_background_permission');
    expect(texts(renderer)).toContain('• gf_issue_notification_denied');

    const locationButton = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'gf_open_settings',
    );
    const notificationButton = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'gf_allow_notifications',
    );
    const backgroundButton = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'gf_allow_background',
    );
    if (!locationButton || !notificationButton || !backgroundButton) {
      throw new Error('Botões de correção não encontrados');
    }
    locationButton.props.onPress();
    notificationButton.props.onPress();
    backgroundButton.props.onPress();

    expect(onOpenLocationSettings).toHaveBeenCalledTimes(1);
    expect(onRequestNotificationPermission).toHaveBeenCalledTimes(1);
    expect(onRequestBackgroundLocation).toHaveBeenCalledTimes(1);
  });

  it('traduz as falhas novas do Android', () => {
    const renderer = render({
      geofenceIssues: [
        'too_frequent',
        'geofence_not_available',
        'notification_blocked',
        'invalid_waypoint',
        'timeout',
        'too_many_no_fix',
      ],
    });

    const texto = texts(renderer);
    expect(texto).toContain('• gf_issue_too_frequent');
    expect(texto).toContain('• gf_issue_geofence_not_available');
    expect(texto).toContain('• gf_issue_notification_blocked');
    expect(texto).toContain('• gf_issue_invalid_waypoint');
    expect(texto).toContain('• gf_issue_timeout');
    expect(texto).toContain('• gf_issue_too_many_no_fix');
  });

  it('usa papéis de interruptor e de opção, não de botão', () => {
    const renderer = render({
      waypoints: [
        {
          id: 'w1',
          name: 'Casa',
          latitude: -23.5,
          longitude: -46.6,
          altitude: null,
          createdAt: 1,
        },
      ],
      pinnedId: 'w1',
    });

    const roles = pressables(renderer).map(node => node.props.accessibilityRole);
    expect(roles).toContain('radio');
    expect(roles).toContain('switch');
  });
});

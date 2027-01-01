import React from 'react';
import { Text, TextInput } from 'react-native';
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

jest.mock('../src/services/geofenceService', () => ({
  getGeofenceHistory: jest.fn(async () => []),
}));

const { getGeofenceHistory } = jest.requireMock('../src/services/geofenceService') as {
  getGeofenceHistory: jest.Mock;
};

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
        onUpdateFence={jest.fn()}
        onSetGroups={jest.fn(async () => undefined)}
        onRemoveMany={jest.fn(async () => undefined)}
        onImportPoints={jest.fn(async () => undefined)}
        onCreateRoute={jest.fn(async () => undefined)}
        onActivateRoute={jest.fn(async () => undefined)}
        onDeleteRoute={jest.fn(async () => undefined)}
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

describe('WaypointModal — as regras da cerca de cada ponto (#137)', () => {
  const ponto = {
    id: 'w1',
    name: 'Casa',
    latitude: -23.5,
    longitude: -46.6,
    altitude: null,
    createdAt: 1,
  };

  const byLabel = (renderer: ReactTestRenderer, label: string) =>
    pressables(renderer).find(node => node.props.accessibilityLabel === label);

  const abrirEditor = (renderer: ReactTestRenderer) => {
    const gear = byLabel(renderer, 'gf_fence_button');
    if (!gear) throw new Error('Botão de configurações da cerca não encontrado');
    act(() => {
      gear.props.onPress();
    });
  };

  it('o botão de configurações abre o editor do ponto', () => {
    const renderer = render({ waypoints: [ponto] });

    abrirEditor(renderer);

    expect(texts(renderer)).toContain('gf_fence_radius');
    expect(texts(renderer)).toContain('gf_fence_exit');
    expect(texts(renderer)).toContain('gf_fence_window');
    expect(texts(renderer)).toContain('gf_fence_text');
  });

  it('o seletor de raio sobe de 50 em 50 e grava a mudança', () => {
    const onUpdateFence = jest.fn();
    const renderer = render({ waypoints: [ponto], onUpdateFence });
    abrirEditor(renderer);

    const mais = byLabel(renderer, 'gf_fence_radius_plus');
    if (!mais) throw new Error('Botão + não encontrado');
    act(() => {
      mais.props.onPress();
    });

    // O padrão é 150 m; +50 grava 200 (nunca abaixo de 100 nem acima de 500).
    expect(onUpdateFence).toHaveBeenCalledWith(
      'w1',
      expect.objectContaining({ radius: 200 }),
    );
  });

  it('o interruptor de saída liga o aviso ao sair', () => {
    const onUpdateFence = jest.fn();
    const renderer = render({ waypoints: [ponto], onUpdateFence });
    abrirEditor(renderer);

    const saida = pressables(
      renderer,
    ).find(
      node =>
        node.props.accessibilityLabel === 'gf_fence_exit' &&
        node.props.accessibilityRole === 'switch',
    );
    if (!saida) throw new Error('Interruptor de saída não encontrado');
    act(() => {
      saida.props.onPress();
    });

    expect(onUpdateFence).toHaveBeenCalledWith(
      'w1',
      expect.objectContaining({ notifyExit: true }),
    );
  });

  const findInput = (renderer: ReactTestRenderer, label: string) =>
    renderer.root
      .findAllByType(TextInput)
      .find(node => node.props.accessibilityLabel === label);

  it('a janela de horário só se aplica com as duas horas válidas', () => {
    const onUpdateFence = jest.fn();
    const renderer = render({ waypoints: [ponto], onUpdateFence });
    abrirEditor(renderer);

    // Só uma hora: não é janela, nada se grava. O nó é relido a cada passo
    // porque cada onChangeText refaz o ecrã e os closures velhos lêem o
    // rascunho velho.
    act(() => {
      findInput(renderer, 'gf_fence_window_from')!.props.onChangeText('20:00');
    });
    act(() => {
      findInput(renderer, 'gf_fence_window_from')!.props.onSubmitEditing();
    });
    expect(onUpdateFence).not.toHaveBeenCalled();

    // As duas: 20:00–06:00 = 1200–360 minutos.
    act(() => {
      findInput(renderer, 'gf_fence_window_to')!.props.onChangeText('06:00');
    });
    act(() => {
      findInput(renderer, 'gf_fence_window_to')!.props.onSubmitEditing();
    });
    expect(onUpdateFence).toHaveBeenCalledWith(
      'w1',
      expect.objectContaining({ windowStartMin: 1200, windowEndMin: 360 }),
    );
  });

  it('as duas horas vazias voltam a 24 horas', () => {
    const onUpdateFence = jest.fn();
    const renderer = render({
      waypoints: [
        {
          ...ponto,
          fence: {
            radius: null,
            notifyExit: false,
            windowStartMin: 1200,
            windowEndMin: 360,
            text: null,
          },
        },
      ],
      onUpdateFence,
    });
    abrirEditor(renderer);

    const sempre = byLabel(renderer, 'gf_fence_window_always');
    if (!sempre) throw new Error('Botão 24 horas não encontrado');
    act(() => {
      sempre.props.onPress();
    });

    // Tirar a janela deixa o ponto sem nada personalizado: o fence volta a
    // null, que é o "no padrão" visível para o resto do app.
    expect(onUpdateFence).toHaveBeenCalledWith('w1', null);
  });
});

describe('WaypointModal — importar e partilhar pontos (#140)', () => {
  const ponto = {
    id: 'w1',
    name: 'Casa',
    latitude: -23.5,
    longitude: -46.6,
    altitude: null,
    createdAt: 1,
  };

  it('o botão de importar abre o diálogo de colar', () => {
    const renderer = render();
    const btn = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'wp_import_button',
    );
    if (!btn) throw new Error('Botão de importar não encontrado');

    act(() => {
      btn.props.onPress();
    });

    expect(texts(renderer)).toContain('wp_import_title');
  });

  it('colar, ver o que vem e adicionar chama a importação', async () => {
    const onImportPoints = jest.fn(async () => undefined);
    const renderer = render({ onImportPoints });

    const btn = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'wp_import_button',
    );
    act(() => {
      btn!.props.onPress();
    });

    const input = renderer.root
      .findAllByType(TextInput)
      .find(node => node.props.accessibilityLabel === 'wp_import_placeholder');
    if (!input) throw new Error('Campo de colar não encontrado');
    act(() => {
      input.props.onChangeText(
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { name: 'Mirante' },
              geometry: { type: 'Point', coordinates: [-46.6, -23.5] },
            },
          ],
        }),
      );
    });

    const check = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'wp_import_check',
    );
    act(() => {
      check!.props.onPress();
    });
    expect(texts(renderer)).toContain('wp_import_found');
    expect(texts(renderer)).toContain('Mirante');

    const add = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'wp_import_add',
    );
    await act(async () => {
      add!.props.onPress();
    });

    expect(onImportPoints).toHaveBeenCalledWith([
      { name: 'Mirante', latitude: -23.5, longitude: -46.6, altitude: null },
    ]);
  });

  it('cada ponto traz um botão de partilhar', () => {
    const renderer = render({ waypoints: [ponto] });
    const share = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'wp_share',
    );
    expect(share).toBeDefined();
  });
});

describe('WaypointModal — o histórico de chegadas (#138)', () => {
  it('mostra os eventos quando o histórico é aberto', async () => {
    (getGeofenceHistory as jest.Mock).mockResolvedValueOnce([
      {
        id: 'w1',
        name: 'Casa',
        type: 'enter',
        at: Date.now(),
        accuracy: 8.5,
        battery: 64,
      },
    ]);
    const renderer = render();

    const toggle = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'gf_history_show',
    );
    if (!toggle) throw new Error('Botão do histórico não encontrado');
    await act(async () => {
      toggle.props.onPress();
    });

    expect(getGeofenceHistory).toHaveBeenCalledTimes(1);
    const texto = texts(renderer);
    expect(texto).toContain('Casa');
    expect(texto).toContain('gf_history_enter');
    expect(texto).toContain('gf_history_accuracy');
    expect(texto).toContain('gf_history_battery');
  });

  it('diz quando ainda não há nada registado', async () => {
    (getGeofenceHistory as jest.Mock).mockResolvedValueOnce([]);
    const renderer = render();

    const toggle = pressables(renderer).find(
      node => node.props.accessibilityLabel === 'gf_history_show',
    );
    if (!toggle) throw new Error('Botão do histórico não encontrado');
    await act(async () => {
      toggle.props.onPress();
    });

    expect(texts(renderer)).toContain('gf_history_empty');
  });
});

describe('WaypointModal — grupos, busca e ações em massa (#131)', () => {
  const ponto = (id: string, name: string, group?: string) => ({
    id,
    name,
    latitude: -23.5,
    longitude: -46.6,
    altitude: null,
    createdAt: 1,
    ...(group !== undefined ? { group } : {}),
  });

  const byLabel = (renderer: ReactTestRenderer, label: string) =>
    pressables(renderer).find(node => node.props.accessibilityLabel === label);

  const press = (renderer: ReactTestRenderer, label: string) => {
    const node = byLabel(renderer, label);
    if (!node) throw new Error(`Não encontrado: ${label}`);
    act(() => {
      node.props.onPress();
    });
  };

  const typeSearch = (renderer: ReactTestRenderer, text: string) => {
    const input = renderer.root
      .findAllByType(TextInput)
      .find(node => node.props.accessibilityLabel === 'wp_search_placeholder');
    if (!input) throw new Error('Campo de busca não encontrado');
    act(() => {
      input.props.onChangeText(text);
    });
  };

  it('a busca ignora caixa e acentos', () => {
    const renderer = render({
      waypoints: [ponto('w1', 'Café'), ponto('w2', 'Casa')],
    });

    typeSearch(renderer, 'cafe');

    const texto = texts(renderer);
    expect(texto).toContain('Café');
    expect(texto).not.toContain('Casa');
  });

  it('busca sem resultado diz que não há nada', () => {
    const renderer = render({ waypoints: [ponto('w1', 'Casa')] });

    typeSearch(renderer, 'zzz');

    expect(texts(renderer)).toContain('wp_no_results');
  });

  it('o chip "Sem grupo" deixa só os pontos sem grupo', () => {
    const renderer = render({
      waypoints: [ponto('w1', 'Escritório', 'Trabalho'), ponto('w2', 'Praça')],
    });

    press(renderer, 'wp_filter_none');

    const texto = texts(renderer);
    expect(texto).toContain('Praça');
    expect(texto).not.toContain('Escritório');
  });

  it('a tag do grupo aparece na linha', () => {
    const renderer = render({
      waypoints: [ponto('w1', 'Escritório', 'Trabalho')],
    });

    expect(texts(renderer)).toContain('📁 Trabalho');
  });

  it('modo Selecionar mostra a contagem e o apagamento exige dois toques', () => {
    const onRemoveMany = jest.fn(async () => undefined);
    const renderer = render({
      waypoints: [ponto('w1', 'Casa'), ponto('w2', 'Praça')],
      onRemoveMany,
    });

    press(renderer, 'wp_select');
    expect(texts(renderer)).toContain('wp_selected');

    press(renderer, 'wp_toggle_select: Casa');
    press(renderer, 'wp_toggle_select: Praça');

    press(renderer, 'wp_bulk_delete');
    expect(onRemoveMany).not.toHaveBeenCalled();
    expect(texts(renderer)).toContain('wp_bulk_delete_confirm');

    press(renderer, 'wp_bulk_delete_confirm');
    expect(onRemoveMany).toHaveBeenCalledWith(['w1', 'w2']);
  });

  it('mover para um grupo existente aplica na hora', () => {
    const onSetGroups = jest.fn(async () => undefined);
    const renderer = render({
      waypoints: [ponto('w1', 'Casa'), ponto('w2', 'Praça', 'Trabalho')],
      onSetGroups,
    });

    press(renderer, 'wp_select');
    press(renderer, 'wp_toggle_select: Casa');
    press(renderer, 'wp_move_group');
    press(renderer, 'wp_move_confirm: Trabalho');

    expect(onSetGroups).toHaveBeenCalledWith(['w1'], 'Trabalho');
  });

  it('o nome novo de grupo aplica o que foi digitado', () => {
    const onSetGroups = jest.fn(async () => undefined);
    const renderer = render({ waypoints: [ponto('w1', 'Casa')], onSetGroups });

    press(renderer, 'wp_select');
    press(renderer, 'wp_toggle_select: Casa');
    press(renderer, 'wp_move_group');

    const input = renderer.root
      .findAllByType(TextInput)
      .find(node => node.props.accessibilityLabel === 'wp_new_group');
    if (!input) throw new Error('Campo de novo grupo não encontrado');
    act(() => {
      input.props.onChangeText('Trilhas 2027');
    });
    press(renderer, 'wp_move_confirm');

    expect(onSetGroups).toHaveBeenCalledWith(['w1'], 'Trilhas 2027');
  });
});

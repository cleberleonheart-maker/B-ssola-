import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act, ReactTestRenderer } from 'react-test-renderer';

import LocationGate from '../src/components/LocationGate';
import CompassDial from '../src/components/CompassDial';
import { ThemeProvider } from '../src/theme/ThemeContext';
import { LanguageProvider } from '../src/i18n/LanguageContext';
import Geolocation from '@react-native-community/geolocation';

jest.setTimeout(60_000);

jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    watchPosition: jest.fn(),
    clearWatch: jest.fn(),
    getCurrentPosition: jest.fn(),
  },
}));

jest.mock('../src/services/locationService', () => ({
  checkLocationPermission: jest.fn(async () => 'denied'),
  requestLocationPermission: jest.fn(async () => 'denied'),
  openLocationSettings: jest.fn(),
}));

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn().mockResolvedValue(undefined),
    displayNotification: jest.fn().mockResolvedValue(undefined),
    cancelNotification: jest.fn().mockResolvedValue(undefined),
    requestPermission: jest.fn().mockResolvedValue({
      authorizationStatus: 'granted',
    }),
  },
  AndroidImportance: {
    DEFAULT: 0,
    NONE: 1,
    MIN: 2,
    LOW: 3,
    HIGH: 4,
    MAX: 5,
  },
  AuthorizationStatus: {
    AUTHORIZED: 'authorized',
    DENIED: 'denied',
    NOT_DETERMINED: 'notDetermined',
    PROVISIONAL: 'provisional',
    EPHEMERAL: 'ephemeral',
  },
}));

const ehPressable = (n: { type: unknown }) =>
  typeof n.type !== 'string' &&
  (n.type as { name?: string }).name === 'Pressable';

const botaoDoTexto = (r: ReactTestRenderer, texto: string) => {
  const alvo = r.root
    .findAllByType(Text)
    .find(t => t.props.children === texto);
  if (!alvo) throw new Error(`não encontrei o texto ${texto}`);
  let no = alvo.parent;
  while (no && !ehPressable(no)) {
    no = no.parent;
  }
  if (!no) throw new Error(`o texto ${texto} não está dentro de um Pressable`);
  return no;
};

const render = async (): Promise<ReactTestRenderer> => {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = TestRenderer.create(
      <ThemeProvider>
        <LanguageProvider>
          <LocationGate>
            <Text>App</Text>
          </LocationGate>
        </LanguageProvider>
      </ThemeProvider>,
    );
  });
  return r;
};

describe('bússola sem GPS (ideia #135)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('a tela de permissão oferece continuar sem GPS', async () => {
    const r = await render();
    expect(r.root.findAllByType(Text).map(t => t.props.children)).toContain(
      'Continuar sem GPS',
    );
  });

  it('sem GPS a bússola aparece e o GPS não é sequer pedido', async () => {
    const r = await render();

    await act(async () => {
      botaoDoTexto(r, 'Continuar sem GPS').props.onPress();
    });

    expect(r.root.findAllByType(CompassDial).length).toBeGreaterThan(0);
    expect(Geolocation.watchPosition).not.toHaveBeenCalled();
  });

  it('a nota diz o que fica de fora em vez de prometer tudo', async () => {
    const r = await render();

    await act(async () => {
      botaoDoTexto(r, 'Continuar sem GPS').props.onPress();
    });

    const textos = r.root.findAllByType(Text).map(t => t.props.children);
    expect(textos).toContain('Bússola sem GPS');
    expect(
      textos.some(
        texto =>
          typeof texto === 'string' && texto.includes('norte magnético'),
      ),
    ).toBe(true);
  });
});

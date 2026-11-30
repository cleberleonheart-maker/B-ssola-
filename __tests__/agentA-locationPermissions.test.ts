import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';
import { createTranslator } from '../src/i18n/strings';
import {
  checkLocationPermission,
  requestLocationPermission,
} from '../src/services/locationService';

jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    watchPosition: jest.fn(),
    clearWatch: jest.fn(),
    getCurrentPosition: jest.fn(),
  },
}));

const FINE = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
const COARSE = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
const { GRANTED, DENIED } = PermissionsAndroid.RESULTS;

beforeEach(async () => {
  (Platform as { OS: string }).OS = 'android';
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('as permissões de localização', () => {
  it('pede a precisa e, se ela não for concedida, a aproximada', async () => {
    const request = jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValueOnce(DENIED)
      .mockResolvedValueOnce(GRANTED);

    const status = await requestLocationPermission(createTranslator('en'));

    expect(status).toBe('granted');
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls.map(call => call[0])).toEqual([FINE, COARSE]);
  });

  it('considera concedida apenas a aproximada como sucesso', async () => {
    jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValueOnce(DENIED)
      .mockResolvedValueOnce(GRANTED);

    await expect(requestLocationPermission(createTranslator('pt'))).resolves.toBe('granted');
  });

  it('devolve negado quando as duas são recusadas', async () => {
    const request = jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(DENIED);

    await expect(requestLocationPermission(createTranslator('pt'))).resolves.toBe('denied');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('usa os textos do idioma recebido no diálogo', async () => {
    const request = jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(GRANTED);

    await requestLocationPermission(createTranslator('es'));

    const rationale = request.mock.calls[0][1];
    expect(rationale).toMatchObject({
      title: 'Ubicación requerida',
      message: 'Necesitamos tu ubicación para mostrar coordenadas, altitud, velocidad y precisión.',
      buttonNeutral: 'Intentar de nuevo',
      buttonNegative: 'Cancelar',
      buttonPositive: 'Permitir ubicación',
    });
    expect(rationale?.title).not.toBe('Localização da Bússola');
  });

  it('usa o idioma guardado quando quem chama não passa um tradutor', async () => {
    await AsyncStorage.setItem('@bussola/kefera/lang', 'en');
    const request = jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(GRANTED);

    await requestLocationPermission();

    expect(request.mock.calls[0][1]).toMatchObject({
      title: 'Location required',
      message: 'We need your location to show coordinates, altitude, speed and accuracy.',
      buttonPositive: 'Allow location',
    });
  });

  it('aceita a aproximada também ao verificar a permissão', async () => {
    const check = jest
      .spyOn(PermissionsAndroid, 'check')
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    await expect(checkLocationPermission()).resolves.toBe('granted');
    expect(check.mock.calls.map(call => call[0])).toEqual([FINE, COARSE]);
  });

  it('não pede nada fora do Android', async () => {
    (Platform as { OS: string }).OS = 'ios';
    const request = jest.spyOn(PermissionsAndroid, 'request');

    await expect(requestLocationPermission()).resolves.toBe('granted');
    await expect(checkLocationPermission()).resolves.toBe('granted');
    expect(request).not.toHaveBeenCalled();
  });
});

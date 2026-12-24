import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  loadWaypoints,
  removeWaypoint,
  removeWaypoints,
  saveWaypoint,
  setWaypointGroups,
} from '../src/services/waypointsService';
import { noteDeleted } from '../src/services/syncTombstones';

/**
 * Persistência dos grupos e das ações em massa (ideia #131).
 *
 * O contrato: o grupo sobrevive ao ciclo guardar/lêr, um ponto antigo (sem
 * o campo) continua a carregar, grupo lixo não mata o ponto, as ações em
 * massa são uma única escrita na lista e o apagamento deixa uma lápide por
 * id — a mesma regra do `removeWaypoint` de um só.
 */

jest.mock('../src/services/syncTombstones', () => ({
  noteDeleted: jest.fn(async () => undefined),
}));

const noteDeletedMock = noteDeleted as jest.Mock;

const CHAVE = '@bussola/waypoints';

const ponto = (id: string, name: string, group?: string | null) => ({
  id,
  name,
  latitude: -23.5,
  longitude: -46.6,
  altitude: null,
  createdAt: 1,
  ...(group !== undefined ? { group } : {}),
});

beforeEach(async () => {
  await AsyncStorage.clear();
  noteDeletedMock.mockClear();
});

describe('waypointsService — grupos (#131)', () => {
  it('o grupo sobrevive ao ciclo guardar/lêr', async () => {
    await saveWaypoint(ponto('w1', 'Casa', 'Trabalho'));
    const lista = await loadWaypoints();
    expect(lista[0].group).toBe('Trabalho');
  });

  it('ponto antigo, sem o campo, continua a carregar', async () => {
    await AsyncStorage.setItem(
      CHAVE,
      JSON.stringify([
        { id: 'w1', name: 'Casa', latitude: -23.5, longitude: -46.6 },
      ]),
    );
    const lista = await loadWaypoints();
    expect(lista).toHaveLength(1);
    expect(lista[0].group).toBeUndefined();
  });

  it('grupo lixo vira "sem grupo" sem matar o ponto', async () => {
    await AsyncStorage.setItem(
      CHAVE,
      JSON.stringify([
        { id: 'w1', name: 'Casa', latitude: -23.5, longitude: -46.6, group: 42 },
      ]),
    );
    const lista = await loadWaypoints();
    expect(lista).toHaveLength(1);
    expect(lista[0].group).toBeNull();
  });

  it('setWaypointGroups move todos de uma vez', async () => {
    await saveWaypoint(ponto('w1', 'Casa'));
    await saveWaypoint(ponto('w2', 'Praça'));
    await saveWaypoint(ponto('w3', 'Escritório', 'Trabalho'));

    const next = await setWaypointGroups(['w1', 'w2'], 'Lazer');

    expect(next.find(w => w.id === 'w1')?.group).toBe('Lazer');
    expect(next.find(w => w.id === 'w2')?.group).toBe('Lazer');
    expect(next.find(w => w.id === 'w3')?.group).toBe('Trabalho');
  });

  it('grupo null tira do grupo', async () => {
    await saveWaypoint(ponto('w1', 'Casa', 'Trabalho'));
    const next = await setWaypointGroups(['w1'], null);
    expect(next[0].group).toBeNull();
  });

  it('ids vazios não escrevem nada', async () => {
    await saveWaypoint(ponto('w1', 'Casa', 'Trabalho'));
    const antes = await AsyncStorage.getItem(CHAVE);

    const next = await setWaypointGroups([], 'Lazer');

    expect(next[0].group).toBe('Trabalho');
    expect(await AsyncStorage.getItem(CHAVE)).toBe(antes);
  });

  it('removeWaypoints apaga todos e deixa uma lápide por id', async () => {
    await saveWaypoint(ponto('w1', 'Casa'));
    await saveWaypoint(ponto('w2', 'Praça'));
    await saveWaypoint(ponto('w3', 'Escritório'));

    const next = await removeWaypoints(['w1', 'w3']);

    expect(next.map(w => w.id)).toEqual(['w2']);
    expect(noteDeletedMock).toHaveBeenCalledTimes(2);
    expect(noteDeletedMock).toHaveBeenCalledWith('waypoints', 'w1');
    expect(noteDeletedMock).toHaveBeenCalledWith('waypoints', 'w3');
  });

  it('o removeWaypoint de um só continua a deixar a sua lápide', async () => {
    await saveWaypoint(ponto('w1', 'Casa'));
    await removeWaypoint('w1');
    expect(noteDeletedMock).toHaveBeenCalledWith('waypoints', 'w1');
  });

  it('ids vazios no apagamento não apagam nem deixam lápide', async () => {
    await saveWaypoint(ponto('w1', 'Casa'));

    const next = await removeWaypoints([]);

    expect(next).toHaveLength(1);
    expect(noteDeletedMock).not.toHaveBeenCalled();
  });
});
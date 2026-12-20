import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearDraft,
  loadDraft,
  saveDraft,
  type TrackDraft,
} from '../src/services/trackDraftService';

/**
 * Rascunho da gravação de trilha (ideia #114).
 *
 * O rascunho é a cópia de segurança de uma gravação que a app não chegou a
 * terminar: o que se testa aqui é que ele sobrevive ao gravar/ler, que um
 * rascunho corrompido vale como "nenhum" (retomar de metade é pior do que
 * recomeçar) e que `clearDraft` esquece de verdade — um rascunho velho a
 * perguntar-se a cada arranque é ruído, não recuperação.
 */
const draft = (over: Partial<TrackDraft> = {}): TrackDraft => ({
  startedAt: 1730000000000,
  points: [
    { lat: 41.15, lon: -8.61, alt: 120, ts: 1730000000000 },
    { lat: 41.151, lon: -8.611, alt: 121, ts: 1730000001000 },
  ],
  pois: [],
  ...over,
});

const CHAVE = '@bussola/trackDraft';

describe('trackDraftService', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('sem rascunho devolve null', async () => {
    expect(await loadDraft()).toBeNull();
  });

  it('guarda e devolve o rascunho', async () => {
    const d = draft({
      pois: [
        {
          id: 'poi-1',
          lat: 41.15,
          lon: -8.61,
          alt: 120,
          ts: 1730000000500,
          note: 'Pedra',
          photoPath: null,
        },
      ],
    });

    await saveDraft(d);

    expect(await loadDraft()).toEqual(d);
  });

  it('rascunho corrompido vale como nenhum', async () => {
    await AsyncStorage.setItem(CHAVE, '{ isto nao e json');

    expect(await loadDraft()).toBeNull();
  });

  it('rascunho fora do formato vale como nenhum', async () => {
    await AsyncStorage.setItem(CHAVE, JSON.stringify({ startedAt: 'x' }));

    expect(await loadDraft()).toBeNull();
  });

  it('rascunho com ponto sem coordenadas vale como nenhum', async () => {
    await AsyncStorage.setItem(
      CHAVE,
      JSON.stringify({
        startedAt: 1,
        points: [{ lat: 1, ts: 2 }],
        pois: [],
      }),
    );

    expect(await loadDraft()).toBeNull();
  });

  it('clearDraft esquece o rascunho', async () => {
    await saveDraft(draft());

    await clearDraft();

    expect(await loadDraft()).toBeNull();
    expect(await AsyncStorage.getItem(CHAVE)).toBeNull();
  });

  it('falha de escrita não rebenta (o rascunho é extra)', async () => {
    const spy = jest
      .spyOn(AsyncStorage, 'setItem')
      .mockRejectedValue(new Error('disco cheio'));

    await expect(saveDraft(draft())).resolves.toBeUndefined();

    spy.mockRestore();
  });

  it('falha de leitura não rebenta', async () => {
    const spy = jest
      .spyOn(AsyncStorage, 'getItem')
      .mockRejectedValue(new Error('disco cheio'));

    expect(await loadDraft()).toBeNull();

    spy.mockRestore();
  });
});
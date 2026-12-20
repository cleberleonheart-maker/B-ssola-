import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  readJsonValidated,
  updateJson,
  type Validator,
} from '../src/services/safeStorage';

/**
 * Armazenamento local com validação e recuperação (ideia #114).
 *
 * O que se verifica aqui é o contrato que os serviços dependem: uma chave
 * corrompida não pode zerar a coleção em silêncio (tem de tentar a cópia
 * `:bak`), escritas concorrentes na mesma chave não podem se atropelar, e um
 * valor que o validador recusa não pode ser gravado.
 */
const isNumero = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

type Item = { id: string; valor: number };

const validateItem = (value: unknown): Item | null => {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || v.id.length === 0) return null;
  if (!isNumero(v.valor)) return null;
  return value as Item;
};

const validateItemList: Validator<Item[]> = value => {
  if (!Array.isArray(value)) return null;
  const out: Item[] = [];
  for (const item of value) {
    const ok = validateItem(item);
    if (ok) out.push(ok);
  }
  return out;
};

const CHAVE = '@teste/colecao';

describe('readJsonValidated', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('sem nada guardado devolve o fallback', async () => {
    expect(await readJsonValidated(CHAVE, validateItemList, [])).toEqual([]);
  });

  it('devolve o valor válido', async () => {
    await AsyncStorage.setItem(CHAVE, JSON.stringify([{ id: 'a', valor: 1 }]));

    expect(await readJsonValidated(CHAVE, validateItemList, [])).toEqual([
      { id: 'a', valor: 1 },
    ]);
  });

  it('JSON quebrado cai no fallback', async () => {
    await AsyncStorage.setItem(CHAVE, '{ isto nao e json');

    expect(await readJsonValidated(CHAVE, validateItemList, [])).toEqual([]);
  });

  it('JSON válido fora do formato cai no fallback', async () => {
    await AsyncStorage.setItem(CHAVE, JSON.stringify({ nao: 'eh lista' }));

    expect(await readJsonValidated(CHAVE, validateItemList, [])).toEqual([]);
  });

  it('item individual corrompido é descartado, a lista sobrevive', async () => {
    await AsyncStorage.setItem(
      CHAVE,
      JSON.stringify([
        { id: 'a', valor: 1 },
        { id: 'b' },
        { valor: 2 },
        { id: 'c', valor: 3 },
      ]),
    );

    const lista = await readJsonValidated(CHAVE, validateItemList, []);
    expect(lista.map(i => i.id)).toEqual(['a', 'c']);
  });

  it('chave corrompida recupera da cópia :bak', async () => {
    await AsyncStorage.setItem(CHAVE, '{ quebrado');
    await AsyncStorage.setItem(
      `${CHAVE}:bak`,
      JSON.stringify([{ id: 'bom', valor: 9 }]),
    );

    expect(await readJsonValidated(CHAVE, validateItemList, [])).toEqual([
      { id: 'bom', valor: 9 },
    ]);
  });

  it('cópia :bak também corrompida cai no fallback', async () => {
    await AsyncStorage.setItem(CHAVE, '{ quebrado');
    await AsyncStorage.setItem(`${CHAVE}:bak`, '{ também quebrado');

    expect(await readJsonValidated(CHAVE, validateItemList, [])).toEqual([]);
  });

  it('falha de leitura do armazenamento não rebenta', async () => {
    const spy = jest
      .spyOn(AsyncStorage, 'getItem')
      .mockRejectedValue(new Error('disco cheio'));

    expect(await readJsonValidated(CHAVE, validateItemList, [])).toEqual([]);

    spy.mockRestore();
  });
});

describe('updateJson', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('aplica o updater ao estado atual e devolve o novo', async () => {
    await AsyncStorage.setItem(CHAVE, JSON.stringify([{ id: 'a', valor: 1 }]));

    const next = await updateJson(
      CHAVE,
      validateItemList,
      [],
      lista => [...lista, { id: 'b', valor: 2 }],
    );

    expect(next.map(i => i.id)).toEqual(['a', 'b']);
    expect(JSON.parse((await AsyncStorage.getItem(CHAVE)) as string)).toEqual([
      { id: 'a', valor: 1 },
      { id: 'b', valor: 2 },
    ]);
  });

  it('guarda a cópia :bak do estado anterior à escrita', async () => {
    await AsyncStorage.setItem(CHAVE, JSON.stringify([{ id: 'a', valor: 1 }]));

    await updateJson(
      CHAVE,
      validateItemList,
      [],
      lista => [...lista, { id: 'b', valor: 2 }],
    );

    expect(
      JSON.parse((await AsyncStorage.getItem(`${CHAVE}:bak`)) as string),
    ).toEqual([{ id: 'a', valor: 1 }]);
  });

  it('recusa gravar um valor que o validador rejeita', async () => {
    // O validador de lista devolve `null` só quando o valor não é uma lista;
    // um updater que produza outra coisa tem de falhar alto em vez de gravar.
    await expect(
      updateJson(CHAVE, validateItemList, [], () => ({
        nope: true,
      } as unknown as Item[])),
    ).rejects.toThrow();

    // Nada gravado: o valor mau não chegou à chave.
    expect(await AsyncStorage.getItem(CHAVE)).toBeNull();
  });

  it('item inválido do updater é descartado, a lista sobrevive', async () => {
    const next = await updateJson(CHAVE, validateItemList, [], () => [
      { id: 'a', valor: 1 },
      { id: 'b' } as unknown as Item,
    ]);

    expect(next.map(i => i.id)).toEqual(['a']);
    expect(JSON.parse((await AsyncStorage.getItem(CHAVE)) as string)).toEqual([
      { id: 'a', valor: 1 },
    ]);
  });

  it('escritas concorrentes na mesma chave não se atropelam', async () => {
    // Duas escritas simultâneas: cada uma lê o estado atual, acrescenta e
    // grava. Sem fila, a segunda lê antes da primeira gravar e o item da
    // primeira desaparece.
    const [a, b] = await Promise.all([
      updateJson(CHAVE, validateItemList, [], lista => [
        ...lista,
        { id: 'a', valor: 1 },
      ]),
      updateJson(CHAVE, validateItemList, [], lista => [
        ...lista,
        { id: 'b', valor: 2 },
      ]),
    ]);

    const final = await readJsonValidated(CHAVE, validateItemList, []);
    expect(final.map(i => i.id).sort()).toEqual(['a', 'b']);
    expect(a.map(i => i.id)).toContain('a');
    expect(b.map(i => i.id)).toContain('b');
  });

  it('falha de escrita propaga para o chamador', async () => {
    const spy = jest
      .spyOn(AsyncStorage, 'setItem')
      .mockRejectedValue(new Error('disco cheio'));

    await expect(
      updateJson(CHAVE, validateItemList, [], lista => lista),
    ).rejects.toThrow('disco cheio');

    spy.mockRestore();
  });
});
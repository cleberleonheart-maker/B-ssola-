import AsyncStorage from '@react-native-async-storage/async-storage';

import { logError } from './appError';

/**
 * Armazenamento local com validação e recuperação (ideia #114).
 *
 * O que os serviços faziam antes: `JSON.parse` de tudo o que estava guardado,
 * com um `catch` que devolvia a lista vazia. Isso tem duas falhas caras:
 *
 *   1. **Corrupção passa em branco.** Um JSON quebrado (escrita interrompida,
 *      aparelho com problema de disco, backup restaurado à mão) virava
 *      "não há dados" — e a app seguia a escrever por cima de uma coleção que
 *      talvez só parecesse vazia.
 *   2. **Escritas concorrentes perdem uma.** Duas ações rápidas na mesma
 *      coleção (guardar um ponto e, à seguida, apagar outro) fazem cada uma
 *      o seu `load → modify → setItem`: a segunda lê antes da primeira
 *      gravar e o ponto salvo desaparece.
 *
 * Este ficheiro fecha as duas:
 *
 *   - **Ler com validação e recuperação.** O valor lido passa pelo validador
 *      da coleção; se não bate, tenta a cópia do último estado bom
 *      (`<chave>:bak`) antes de cair no vazio. Item individual inválido é
 *      descartado — a coleção sobrevive.
 *   - **Escrever com fila por chave.** `updateJson` serializa
 *      ler → modificar → gravar por chave, portanto duas escritas na mesma
 *      coleção nunca se atropelam.
 *
 * A cópia `:bak` é melhor esforço: gravar falhar não pode travar a escrita
 * principal, que é a que o utilizador pediu.
 */

/** Valida o valor lido do armazenamento. `null` = não bate com o formato. */
export type Validator<T> = (value: unknown) => T | null;

/** Fila por chave: as operações da mesma chave correm uma atrás da outra. */
const queues = new Map<string, Promise<unknown>>();

/**
 * Encadeia `run` na fila da chave. A cadeia que fica na fila nunca rejeita
 * (o `catch` final), para uma falha não travar as operações seguintes.
 */
const withKeyLock = <T>(key: string, run: () => Promise<T>): Promise<T> => {
  const tail = (queues.get(key) ?? Promise.resolve()).then(run, run);
  queues.set(key, tail.catch(() => undefined));
  return tail;
};

/** Lê a chave sem validar. Falha de leitura vira `null` (como ausente). */
const readRaw = async (key: string): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(key);
  } catch (error) {
    logError(`storage.read:${key}`, error);
    return null;
  }
};

/**
 * O último estado bom, para depois de uma chave principal corrompida. É o
 * que `writeJson` grava antes de cada substituição.
 */
const recoverJson = async <T>(
  key: string,
  validate: Validator<T>,
  fallback: T,
): Promise<T> => {
  const raw = await readRaw(`${key}:bak`);
  if (raw == null) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    const value = validate(parsed);
    if (value !== null) return value;
  } catch (error) {
    logError(`storage.recover:${key}`, error);
  }
  return fallback;
};

/**
 * Lê e valida uma coleção. Sem nada guardado, ou com a chave e a cópia ambas
 * ilegíveis, devolve o `fallback` — mas cada caminho deixa rasto no log:
 * "vazio" e "corrompido" são diagnostics diferentes.
 */
export const readJsonValidated = async <T>(
  key: string,
  validate: Validator<T>,
  fallback: T,
): Promise<T> => {
  const raw = await readRaw(key);
  if (raw == null) return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    logError(`storage.parse:${key}`, error);
    return recoverJson(key, validate, fallback);
  }
  const value = validate(parsed);
  if (value === null) {
    logError(
      `storage.invalid:${key}`,
      new Error('valor guardado fora do formato esperado'),
    );
    return recoverJson(key, validate, fallback);
  }
  return value;
};

/**
 * Lê o estado atual, aplica o `updater`, valida o resultado e grava.
 *
 * Tudo dentro da fila da chave. Se o `updater` produzir um valor que não bate
 * com o validador, lança: gravar lixo por causa de um bug no chamador é pior
 * do que falhar alto — o chamador reporta e nada é perdido.
 */
export const updateJson = async <T>(
  key: string,
  validate: Validator<T>,
  fallback: T,
  updater: (current: T) => T,
): Promise<T> =>
  withKeyLock(key, async () => {
    const current = await readJsonValidated(key, validate, fallback);
    const next = updater(current);
    // Devolve e grava o valor **validado**, não o bruto do updater: um item
    // que o validador descarte não pode voltar para o chamador como se
    // tivesse sido gravado.
    const validado = validate(next);
    if (validado === null) {
      throw new Error(`valor a gravar em ${key} é inválido`);
    }
    await writeJson(key, validado);
    return validado;
  });

/** Grava com cópia prévia do estado atual (melhor esforço). */
const writeJson = async <T>(key: string, value: T): Promise<void> => {
  const serialized = JSON.stringify(value);
  const previous = await readRaw(key);
  if (previous != null) {
    await AsyncStorage.setItem(`${key}:bak`, previous).catch(error =>
      logError(`storage.backup:${key}`, error),
    );
  }
  await AsyncStorage.setItem(key, serialized);
};
import { Alert } from 'react-native';

import type { Translator } from '../i18n/strings';

/**
 * Reporte de erros (ideia #120).
 *
 * A regra que este ficheiro existe para não se repetir em vinte chamadores:
 *
 *   - **Ação iniciada pelo utilizador** (guardar um ponto, apagar uma trilha,
 *     exportar um backup): o erro é registado **e** mostrado. Um "não foi
 *     possível guardar" que só aparece no log é o mesmo que não ter aparecido
 *     para quem carregou no botão.
 *   - **Trabalho de fundo** (sync automático, widget, odômetro): o erro é
 *     registado e o estado fica visível (o `cloudSyncStatus` do painel de
 *     Configurações). Popup repetido por uma falha de rede em segundo plano é
 *     ruído, não informação.
 *
 * O `logError` nunca lança: é chamado de dentro do tratamento de erros, e
 * qualquer coisa que corra aqui pode ser a razão de o erro estar a
 * acontecer. A fila em memória é curta de propósito — serve para o diagnóstico
 * ("o que é que falhou nesta sessão?"), não para guardar histórico.
 */

export type AppError = {
  /** O que estava a acontecer, ex.: `waypoint.save`, `sync.all`. */
  scope: string;
  /** A mensagem do erro, já texto. */
  message: string;
  /** Epoch ms do registo. */
  at: number;
};

/** Quantos erros a fila guarda. */
const RECENT_LIMIT = 20;

let recent: AppError[] = [];

/**
 * A mensagem de um erro, do jeito que se mostra num diálogo: sem o
 * `Error:` à frente, sem stack, e nunca vazia — um diálogo com espaço em
 * branco não diz nada.
 */
export const errorText = (error: unknown): string => {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  if (typeof error === 'string' && error.length > 0) {
    return error;
  }
  return String(error);
};

/**
 * Regista um erro: fila em memória + `console.warn`. Devolve o registo para
 * quem quiser usá-lo (testes, relatório). Nunca lança.
 */
export const logError = (scope: string, error: unknown): AppError => {
  const entry: AppError = { scope, message: errorText(error), at: Date.now() };
  recent = [entry, ...recent].slice(0, RECENT_LIMIT);
  console.warn(`[appError:${scope}]`, entry.message);
  return entry;
};

/** Os erros registados nesta sessão, do mais recente para o mais antigo. */
export const recentErrors = (): AppError[] => recent;

/** Esquece a fila (ex.: depois de enviar o relatório). */
export const clearErrors = (): void => {
  recent = [];
};

/**
 * Regista **e** mostra: o caminho das ações que o utilizador disparou.
 *
 * O título e a mensagem já vêm traduzidos de quem chama — o serviço não
 * conhece o idioma nem as chaves. A mensagem padrão é `err_generic`; quem tem
 * uma específica (`err_save_point`, `err_save_track`…) passa a chave dela.
 */
export const reportActionError = (
  t: Translator,
  scope: string,
  error: unknown,
  messageKey = 'err_generic',
): AppError => {
  const entry = logError(scope, error);
  Alert.alert(t('ui_error'), t(messageKey));
  return entry;
};
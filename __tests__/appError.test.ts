import { Alert } from 'react-native';

import {
  clearErrors,
  errorText,
  logError,
  recentErrors,
  reportActionError,
} from '../src/services/appError';
import { createTranslator } from '../src/i18n/strings';

/**
 * Reporte de erros (ideia #120).
 *
 * O contrato deste ficheiro é pequeno de propósito: registar sem rebentar,
 * guardar os últimos erros para diagnóstico e mostrar os que o utilizador
 * disparou. O que se testa aqui é que nenhuma das três partes falhe por sua
 * causa — um reporter que lança dentro do tratamento de erros é um crash que
 * se reproduz sozinho.
 */
const t = createTranslator('pt');

describe('errorText', () => {
  it('usa a mensagem do Error', () => {
    expect(errorText(new Error('disco cheio'))).toBe('disco cheio');
  });

  it('usa a string quando não é Error', () => {
    expect(errorText('falhou')).toBe('falhou');
  });

  it('nunca devolve vazio', () => {
    expect(errorText(undefined)).not.toBe('');
    expect(errorText(null)).not.toBe('');
    expect(errorText(new Error(''))).not.toBe('');
  });
});

describe('logError', () => {
  beforeEach(() => {
    clearErrors();
  });

  it('registra o erro com scope, mensagem e hora', () => {
    const entry = logError('waypoint.save', new Error('sem espaço'));

    expect(entry.scope).toBe('waypoint.save');
    expect(entry.message).toBe('sem espaço');
    expect(entry.at).toBeGreaterThan(0);
  });

  it('o mais recente vem primeiro e a fila tem tecto', () => {
    for (let i = 0; i < 30; i += 1) {
      logError('teste', `erro ${i}`);
    }
    const fila = recentErrors();
    expect(fila).toHaveLength(20);
    expect(fila[0].message).toBe('erro 29');
  });

  it('clearErrors esvazia a fila', () => {
    logError('teste', 'um');
    clearErrors();
    expect(recentErrors()).toEqual([]);
  });
});

describe('reportActionError', () => {
  beforeEach(() => {
    clearErrors();
    jest.restoreAllMocks();
  });

  it('registra e mostra o diálogo', () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    reportActionError(t, 'track.save', new Error('falhou'), 'err_save_track');

    expect(recentErrors()).toHaveLength(1);
    expect(alertSpy).toHaveBeenCalledWith(t('ui_error'), t('err_save_track'));
  });

  it('usa a mensagem genérica quando não se passa chave', () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    reportActionError(t, 'x.y', 'boom');

    expect(alertSpy).toHaveBeenCalledWith(t('ui_error'), t('err_generic'));
  });

  it('mostra o diálogo mesmo com um erro sem mensagem', () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    reportActionError(t, 'x.y', undefined, 'err_save_point');

    expect(alertSpy).toHaveBeenCalled();
  });
});
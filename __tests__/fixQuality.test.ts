import {
  FIX_STALE_DEFAULT_MIN,
  clampFixStaleMinutes,
  fixAgeMs,
  formatFixAge,
  isFixStale,
} from '../src/utils/fixQuality';
import type { Translator } from '../src/i18n/strings';

/** Um `t` de teste: devolve a chave com os parâmetros enchidos. */
const t = ((key: string, params?: Record<string, string | number>) =>
  params
    ? `${key}:${Object.entries(params)
        .map(([k, v]) => `${k}=${v}`)
        .join(',')}`
    : key) as Translator;

const MIN = 60_000;

describe('fixQuality — a idade do fix', () => {
  it('sem carimbo não há idade conhecida', () => {
    expect(fixAgeMs(null, 10_000)).toBeNull();
    expect(fixAgeMs(Number.NaN, 10_000)).toBeNull();
    expect(fixAgeMs(10_000, Number.NaN)).toBeNull();
  });

  it('a idade é agora menos o carimbo', () => {
    expect(fixAgeMs(8_000, 20_000)).toBe(12_000);
  });

  it('um carimbo no futuro (relógio mexido) conta como zero', () => {
    expect(fixAgeMs(30_000, 10_000)).toBe(0);
  });
});

describe('fixQuality — o fix antigo', () => {
  it('sem carimbo é sempre antigo: não se jura frescura', () => {
    expect(isFixStale(null, 10_000, 2 * MIN)).toBe(true);
  });

  it('dentro do limite é fresco, acima é antigo', () => {
    expect(isFixStale(8_000, 20_000, 2 * MIN)).toBe(false);
    expect(isFixStale(0, 3 * MIN, 2 * MIN)).toBe(true);
  });

  it('no limite exato ainda é fresco (o limite é "após")', () => {
    expect(isFixStale(0, 2 * MIN, 2 * MIN)).toBe(false);
    expect(isFixStale(0, 2 * MIN + 1, 2 * MIN)).toBe(true);
  });
});

describe('fixQuality — o limite configurável', () => {
  it('prende entre 1 e 60 minutos', () => {
    expect(clampFixStaleMinutes(0)).toBe(1);
    expect(clampFixStaleMinutes(-5)).toBe(1);
    expect(clampFixStaleMinutes(2)).toBe(2);
    expect(clampFixStaleMinutes(60)).toBe(60);
    expect(clampFixStaleMinutes(999)).toBe(60);
  });

  it('o que não é número volta ao padrão', () => {
    expect(clampFixStaleMinutes(Number.NaN)).toBe(FIX_STALE_DEFAULT_MIN);
    expect(clampFixStaleMinutes(Number.POSITIVE_INFINITY)).toBe(
      FIX_STALE_DEFAULT_MIN,
    );
  });
});

describe('fixQuality — a idade em texto', () => {
  it('até 4 s é "agora"', () => {
    expect(formatFixAge(0, t)).toBe('fix_age_now');
    expect(formatFixAge(4_400, t)).toBe('fix_age_now');
  });

  it('de 5 s a 59 s são segundos', () => {
    expect(formatFixAge(12_000, t)).toBe('fix_age_seconds:n=12');
    expect(formatFixAge(59_900, t)).toBe('fix_age_seconds:n=59');
  });

  it('de 1 min a 59 min são minutos', () => {
    expect(formatFixAge(MIN, t)).toBe('fix_age_minutes:n=1');
    expect(formatFixAge(59 * MIN, t)).toBe('fix_age_minutes:n=59');
  });

  it('a partir de uma hora são horas', () => {
    expect(formatFixAge(60 * MIN, t)).toBe('fix_age_hours:n=1');
    expect(formatFixAge(150 * MIN, t)).toBe('fix_age_hours:n=2');
  });
});
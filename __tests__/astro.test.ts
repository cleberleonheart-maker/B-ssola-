import {
  solarPosition,
  sunEvents,
  sunStatus,
  TWILIGHT_WINDOW_MIN,
} from '../src/utils/astro';

/**
 * O relógio de sol (astro.ts) não tinha UM teste direto: `sunEvents` só era
 * tocado de raspão pelo themeAuto. Foi assim que passou verde durante meses o
 * bug de passar o número de amostras (144) onde se esperavam minutos (1440) —
 * em Tromsø, a 15 de julho, o ecrã mostrava "Dia polar — sol 24h" ao lado de
 * "Pôr 02:24" e "2h24 de luz".
 *
 * Todas as asserções são estruturais ou diferenças entre instantes: nenhuma
 * fixa horas de relógio, para o ficheiro passar em qualquer fuso do runner
 * (o CI corre em UTC, o aparelho no fuso de quem caminha).
 */

const localDay = (year: number, month: number, day: number, hour = 12) =>
  new Date(year, month - 1, day, hour, 0, 0, 0);

const LISBOA = { lat: 38.72, lon: -9.14 };
const SAO_PAULO = { lat: -23.55, lon: -46.63 };
/** Margem para a interpolação linear dos cruzamentos (~50 s de erro medido). */
const CROSSING_TOL = 0.35;

describe('sunEvents — dia normal (Lisboa, solstício de junho)', () => {
  const ev = sunEvents(localDay(2026, 6, 21), LISBOA.lat, LISBOA.lon);

  it('tem nascer e pôr dentro do dia, nesta ordem', () => {
    expect(ev.polarDay).toBe(false);
    expect(ev.polarNight).toBe(false);
    expect(ev.sunrise).not.toBeNull();
    expect(ev.sunset).not.toBeNull();
    expect(ev.sunrise!.getTime()).toBeLessThan(ev.sunset!.getTime());
  });

  it('a elevação no nascer e no pôr é a do limiar standard (−0.833°)', () => {
    const rise = solarPosition(ev.sunrise!, LISBOA.lat, LISBOA.lon).elevation;
    const set = solarPosition(ev.sunset!, LISBOA.lat, LISBOA.lon).elevation;
    expect(Math.abs(rise - -0.833)).toBeLessThan(CROSSING_TOL);
    expect(Math.abs(set - -0.833)).toBeLessThan(CROSSING_TOL);
  });

  it('o meio-dia solar fica entre o nascer e o pôr, perto do ponto médio', () => {
    expect(ev.solarNoon).not.toBeNull();
    expect(ev.solarNoon!.getTime()).toBeGreaterThan(ev.sunrise!.getTime());
    expect(ev.solarNoon!.getTime()).toBeLessThan(ev.sunset!.getTime());
    const mid = (ev.sunrise!.getTime() + ev.sunset!.getTime()) / 2;
    expect(Math.abs(ev.solarNoon!.getTime() - mid)).toBeLessThan(10 * 60000);
  });

  it('o meio-dia fica a ≤2 min do pico varrido minuto a minuto', () => {
    // a interpolação parabólica existe para isto: a grelha de 10 min sozinha
    // quantizava o pico em até ±5 min
    const noon = ev.solarNoon!.getTime();
    let peak = noon;
    let peakEl = -Infinity;
    for (let m = -30; m <= 30; m += 1) {
      const t = noon + m * 60000;
      const el = solarPosition(new Date(t), LISBOA.lat, LISBOA.lon).elevation;
      if (el > peakEl) {
        peakEl = el;
        peak = t;
      }
    }
    expect(Math.abs(noon - peak)).toBeLessThanOrEqual(2 * 60000);
  });

  it('a duração da luz bate com a diferença nascer→pôr', () => {
    const diff = Math.round(
      (ev.sunset!.getTime() - ev.sunrise!.getTime()) / 60000,
    );
    expect(Math.abs(ev.daylightMinutes - diff)).toBeLessThanOrEqual(1);
    // solstício de junho em Lisboa: entre 14 e 16 horas de dia
    expect(ev.daylightMinutes).toBeGreaterThan(14 * 60);
    expect(ev.daylightMinutes).toBeLessThan(16 * 60);
  });

  it('a melhor luz fica dentro do dia e na ordem certa', () => {
    expect(ev.bestLightStart).not.toBeNull();
    expect(ev.bestLightEnd).not.toBeNull();
    expect(ev.bestLightStart!.getTime()).toBeGreaterThanOrEqual(
      ev.sunrise!.getTime(),
    );
    expect(ev.bestLightEnd!.getTime()).toBeLessThanOrEqual(
      ev.sunset!.getTime(),
    );
    const el = solarPosition(
      ev.bestLightStart!,
      LISBOA.lat,
      LISBOA.lon,
    ).elevation;
    expect(Math.abs(el - 15)).toBeLessThan(CROSSING_TOL);
  });

  it('ao meio-dia o sol fica a sul (hemisfério norte)', () => {
    const az = solarPosition(ev.solarNoon!, LISBOA.lat, LISBOA.lon).azimuth;
    expect(az).toBeGreaterThan(135);
    expect(az).toBeLessThan(225);
  });

  it('a elevação do pico é a que o próprio solarPosition confirma', () => {
    const el = solarPosition(ev.solarNoon!, LISBOA.lat, LISBOA.lon).elevation;
    expect(Math.abs(el - ev.noonElevation)).toBeLessThan(1);
  });
});

describe('sunEvents — dia normal (São Paulo, solstício de dezembro)', () => {
  const ev = sunEvents(localDay(2026, 12, 21), SAO_PAULO.lat, SAO_PAULO.lon);

  it('ao meio-dia o sol fica a norte (hemisfério sul)', () => {
    const az = solarPosition(ev.solarNoon!, SAO_PAULO.lat, SAO_PAULO.lon)
      .azimuth;
    const toNorth = Math.min(az, 360 - az);
    expect(toNorth).toBeLessThan(45);
  });

  it('nascer e pôr existem e o dia tem ~13-14 horas de luz', () => {
    expect(ev.sunrise).not.toBeNull();
    expect(ev.sunset).not.toBeNull();
    expect(ev.daylightMinutes).toBeGreaterThan(13 * 60);
    expect(ev.daylightMinutes).toBeLessThan(14 * 60 + 30);
  });
});

describe('sunEvents — dia polar (regressão: amostras vs minutos)', () => {
  // Tromsø, 15 de julho: sol da meia-noite. Com o bug, o ecrã mostrava
  // "Pôr 02:24" e "2h24 de luz" ao lado de "Dia polar — sol 24h".
  const ev = sunEvents(localDay(2026, 7, 15), 69.65, 18.96);

  it('dia polar: sem nascer nem pôr fabricados, 24h de luz', () => {
    expect(ev.polarDay).toBe(true);
    expect(ev.polarNight).toBe(false);
    expect(ev.sunrise).toBeNull();
    expect(ev.sunset).toBeNull();
    expect(ev.daylightMinutes).toBe(1440);
  });

  it('o meio-dia solar continua a existir e alto', () => {
    expect(ev.solarNoon).not.toBeNull();
    expect(ev.noonElevation).toBeGreaterThan(20);
  });

  it('a melhor luz cobre o dia inteiro quando o sol não baixa de 15°', () => {
    // 85°N em julho: o mínimo do dia (~16.5°) fica acima dos 15° da melhor
    // luz em qualquer fuso — a janela tem de sair dia completo (1440 min).
    // Com o bug, o fim era dayStart + 144 MINUTOS… erro de 10×.
    const ev2 = sunEvents(localDay(2026, 7, 15), 85, 0);
    expect(ev2.polarDay).toBe(true);
    expect(ev2.bestLightStart).not.toBeNull();
    expect(ev2.bestLightEnd).not.toBeNull();
    const spanMin =
      (ev2.bestLightEnd!.getTime() - ev2.bestLightStart!.getTime()) / 60000;
    expect(spanMin).toBeGreaterThanOrEqual(1400);
  });
});

describe('sunEvents — noite polar', () => {
  // 80°N em janeiro: o sol nem roça o horizonte (máx ~−11°).
  const ev = sunEvents(localDay(2026, 1, 15), 80, 0);

  it('noite polar: sem eventos, zero horas de luz, sem melhor luz', () => {
    expect(ev.polarNight).toBe(true);
    expect(ev.polarDay).toBe(false);
    expect(ev.sunrise).toBeNull();
    expect(ev.sunset).toBeNull();
    expect(ev.daylightMinutes).toBe(0);
    expect(ev.bestLightStart).toBeNull();
    expect(ev.bestLightEnd).toBeNull();
  });
});

describe('sunStatus — o emblema com o limiar dos eventos', () => {
  const ev = sunEvents(localDay(2026, 6, 21), LISBOA.lat, LISBOA.lon);

  it('dentro da janela do nascer é "a nascer", mesmo com sol abaixo de 0°', () => {
    // o bug antigo: badge "Abaixo do horizonte" ~6 min depois do nascer
    // mostrado, porque o emblema usava 0° e os eventos −0.833°
    const t = ev.sunrise!.getTime() + 5 * 60000;
    expect(sunStatus(-0.5, ev, t)).toBe('rising');
  });

  it('dentro da janela do pôr é "a pôr"', () => {
    const t = ev.sunset!.getTime() - 5 * 60000;
    expect(sunStatus(-0.5, ev, t)).toBe('setting');
  });

  it('entre −0.833° e 0°, fora das janelas, já é "acima" — e −0.9° é "abaixo"', () => {
    const t =
      ev.sunrise!.getTime() + (TWILIGHT_WINDOW_MIN + 10) * 60000;
    expect(sunStatus(-0.5, ev, t)).toBe('up');
    expect(sunStatus(-0.9, ev, t)).toBe('down');
  });

  it('ao meio-dia é "acima"', () => {
    expect(
      sunStatus(ev.noonElevation, ev, ev.solarNoon!.getTime()),
    ).toBe('up');
  });

  it('nos extremos, dia e noite polar ganham sempre', () => {
    const polar = sunEvents(localDay(2026, 7, 15), 69.65, 18.96);
    expect(
      sunStatus(1.4, polar, polar.solarNoon!.getTime()),
    ).toBe('polar_day');
    const night = sunEvents(localDay(2026, 1, 15), 80, 0);
    expect(
      sunStatus(-11.5, night, night.solarNoon!.getTime()),
    ).toBe('polar_night');
  });
});
import React from 'react';
import { Text, View } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import ChristmasDecoration, {
  festivePeriod,
  isChristmasPeriod,
  isNewYearPeriod,
} from '../src/components/ChristmasDecoration';
import ChristmasModal from '../src/components/ChristmasModal';

describe('período natalino', () => {
  it('começa em 1 de dezembro', () => {
    expect(isChristmasPeriod(new Date(2026, 11, 1, 0, 0, 0))).toBe(true);
    expect(isChristmasPeriod(new Date(2026, 10, 30, 23, 59, 59))).toBe(false);
  });

  it('inclui todo o dia 25 e termina à meia-noite', () => {
    expect(isChristmasPeriod(new Date(2026, 11, 25, 23, 59, 59, 999))).toBe(true);
    expect(isChristmasPeriod(new Date(2026, 11, 26, 0, 0, 0))).toBe(false);
  });
});

describe('semana do ano novo', () => {
  it('vai do dia 26 de dezembro ao dia 1 de janeiro', () => {
    expect(isNewYearPeriod(new Date(2026, 11, 25, 23, 59, 59, 999))).toBe(false);
    expect(isNewYearPeriod(new Date(2026, 11, 26, 0, 0, 0))).toBe(true);
    expect(isNewYearPeriod(new Date(2026, 11, 31, 23, 59, 59, 999))).toBe(true);
    expect(isNewYearPeriod(new Date(2027, 0, 1, 23, 59, 59, 999))).toBe(true);
  });

  it('acaba depois do dia 1 de janeiro', () => {
    expect(isNewYearPeriod(new Date(2027, 0, 2, 0, 0, 0))).toBe(false);
    expect(isNewYearPeriod(new Date(2026, 10, 31, 12, 0, 0))).toBe(false);
  });

  it('diz em que período estamos', () => {
    expect(festivePeriod(new Date(2026, 11, 20, 12, 0, 0))).toBe('christmas');
    expect(festivePeriod(new Date(2026, 11, 27, 12, 0, 0))).toBe('newyear');
    expect(festivePeriod(new Date(2027, 0, 1, 12, 0, 0))).toBe('newyear');
    expect(festivePeriod(new Date(2027, 0, 5, 12, 0, 0))).toBeNull();
  });
});

describe('decoração natalina', () => {
  let renderer: TestRenderer.ReactTestRenderer | undefined;

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    if (renderer) {
      act(() => renderer?.unmount());
    }
    renderer = undefined;
    jest.useRealTimers();
  });

  const renderAt = (date: Date) => {
    jest.setSystemTime(date);
    act(() => {
      renderer = TestRenderer.create(<ChristmasDecoration />);
    });
  };

  const decorations = () =>
    renderer!.root
      .findAllByType(View)
      .filter(node => node.props.testID === 'christmas-decoration');

  it('mostra símbolos sem bloquear toques ou a acessibilidade', () => {
    renderAt(new Date(2026, 11, 25, 12, 0, 0));
    const overlay = decorations()[0];
    const symbols = renderer!.root.findAllByType(Text).map(node => node.props.children);

    expect(overlay.props.pointerEvents).toBe('none');
    expect(overlay.props.accessibilityElementsHidden).toBe(true);
    expect(overlay.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(symbols).toEqual(expect.arrayContaining(['🎄', '🎁', '🎅']));
  });

  it('a semana do ano novo troca os símbolos e só acaba depois de 1 de janeiro', () => {
    renderAt(new Date(2026, 11, 26, 12, 0, 0));
    const symbols = renderer!.root.findAllByType(Text).map(node => node.props.children);
    expect(symbols).toEqual(expect.arrayContaining(['🎆', '🎉', '🥂']));
    expect(symbols).not.toContain('🎄');

    act(() => {
      jest.setSystemTime(new Date(2027, 0, 1, 23, 59, 59, 999));
      jest.advanceTimersByTime(100);
    });
    expect(decorations()).toHaveLength(1);

    act(() => {
      jest.setSystemTime(new Date(2027, 0, 2, 0, 0, 0));
      jest.advanceTimersByTime(13 * 60 * 60 * 1000);
    });
    expect(decorations()).toHaveLength(0);
  });

  it('decora também os modais nativos', () => {
    jest.setSystemTime(new Date(2026, 11, 25, 12, 0, 0));
    act(() => {
      renderer = TestRenderer.create(
        <ChristmasModal visible transparent>
          <Text>Conteúdo</Text>
        </ChristmasModal>,
      );
    });

    expect(decorations()).toHaveLength(1);
    expect(renderer!.root.findAllByType(Text).map(node => node.props.children)).toContain(
      'Conteúdo',
    );
  });
});

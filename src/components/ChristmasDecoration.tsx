import React, { useEffect, useState } from 'react';
import {
  AppState,
  StyleSheet,
  Text,
  View,
  type TextStyle,
} from 'react-native';

const CHRISTMAS_SYMBOLS: ReadonlyArray<{ symbol: string; style: TextStyle }> = [
  { symbol: '🎄', style: { top: '6%', left: '3%', fontSize: 30 } },
  { symbol: '❄️', style: { top: '17%', right: '4%', fontSize: 24 } },
  { symbol: '🎁', style: { top: '36%', right: '2%', fontSize: 23 } },
  { symbol: '🔔', style: { bottom: '31%', left: '4%', fontSize: 23 } },
  { symbol: '✨', style: { bottom: '17%', right: '6%', fontSize: 24 } },
  { symbol: '🎅', style: { bottom: '5%', left: '11%', fontSize: 26 } },
];

const NEW_YEAR_SYMBOLS: ReadonlyArray<{ symbol: string; style: TextStyle }> = [
  { symbol: '🎆', style: { top: '6%', left: '3%', fontSize: 30 } },
  { symbol: '🥂', style: { top: '17%', right: '4%', fontSize: 24 } },
  { symbol: '🎉', style: { top: '36%', right: '2%', fontSize: 23 } },
  { symbol: '🎊', style: { bottom: '31%', left: '4%', fontSize: 23 } },
  { symbol: '✨', style: { bottom: '17%', right: '6%', fontSize: 24 } },
  { symbol: '🧨', style: { bottom: '5%', left: '11%', fontSize: 24 } },
];

export type FestivePeriod = 'christmas' | 'newyear';

export const isChristmasPeriod = (date: Date): boolean =>
  date.getMonth() === 11 && date.getDate() <= 25;

export const isNewYearPeriod = (date: Date): boolean => {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11 && day >= 26) return true;
  return month === 0 && day === 1;
};

export const festivePeriod = (date: Date): FestivePeriod | null => {
  if (isChristmasPeriod(date)) return 'christmas';
  if (isNewYearPeriod(date)) return 'newyear';
  return null;
};

const unrefTimer = (timer: ReturnType<typeof setTimeout>) => {
  const candidate = timer as unknown as { unref?: () => void };
  candidate.unref?.();
};

const ChristmasDecoration = () => {
  const [period, setPeriod] = useState(() => festivePeriod(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const refresh = () => setPeriod(festivePeriod(new Date()));
    const schedule = () => {
      if (timer !== null) {
        clearTimeout(timer);
      }
      const now = new Date();
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(() => {
        refresh();
        schedule();
      }, Math.max(100, midnight.getTime() - now.getTime()));
      unrefTimer(timer);
    };

    refresh();
    schedule();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
        schedule();
      }
    });

    return () => {
      if (timer !== null) {
        clearTimeout(timer);
      }
      subscription.remove();
    };
  }, []);

  if (!period) {
    return null;
  }

  const symbols = period === 'christmas' ? CHRISTMAS_SYMBOLS : NEW_YEAR_SYMBOLS;

  return (
    <View
      testID="christmas-decoration"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.overlay}>
      {symbols.map(({ symbol, style }, index) => (
        <Text
          key={`${symbol}-${index}`}
          allowFontScaling={false}
          style={[styles.symbol, style]}>
          {symbol}
        </Text>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
  },
  symbol: {
    position: 'absolute',
    opacity: 0.58,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});

export default ChristmasDecoration;

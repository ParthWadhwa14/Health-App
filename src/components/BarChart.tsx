import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, radius } from '../theme';

interface BarItem {
  label: string;
  value: number;
  highlight?: boolean;
}

interface BarChartProps {
  data: BarItem[];
  goal?: number;
  color: string;
  height?: number;
}

export const BarChart: React.FC<BarChartProps> = ({
  data,
  goal,
  color,
  height = 108,
}) => {
  const maxVal = Math.max(goal ?? 0, ...data.map((d) => d.value), 1);

  return (
    <View style={styles.wrapper}>
      <View style={[styles.barsRow, { height }]}>
        {data.map((item, idx) => {
          const pct = Math.max(0.12, item.value / maxVal);
          return (
            <View key={`${item.label}-${idx}`} style={styles.col}>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${Math.min(100, Math.round(pct * 100))}%`,
                      backgroundColor: item.highlight
                        ? color
                        : item.value > 0
                        ? `${color}55`
                        : '#E6E4DC',
                    },
                  ]}
                />
              </View>
              <View
                style={[
                  styles.dayPill,
                  item.highlight && { backgroundColor: color },
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    item.highlight && { color: '#FFFFFF', fontWeight: '700' },
                  ]}
                >
                  {item.label.slice(0, 1)}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  col: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  barTrack: {
    flex: 1,
    width: 14,
    backgroundColor: '#F0EFEA',
    borderRadius: radius.full,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: radius.full,
  },
  dayPill: {
    marginTop: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
  },
});

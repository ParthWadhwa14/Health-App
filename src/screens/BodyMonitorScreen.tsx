import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import {
  getDailyCalorieTotalsForDates,
  getMealLogsByDate,
  getStepsForDates,
} from '../db/database';
import { MealLog } from '../types';
import { calculateBMI, getTodayDateString } from '../utils/nutritionMath';
import { cardShadow, colors, radius, spacing } from '../theme';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function getMonthDates(year: number, month: number): string[] {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const list: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    list.push(`${year}-${mm}-${dd}`);
  }
  return list;
}

export const BodyMonitorScreen: React.FC<{ navigation: any }> = ({
  navigation,
}) => {
  const { profile, plan, bodyLogs, logBodyMetrics } = useHealth();
  const today = getTodayDateString();

  const [weightInput, setWeightInput] = useState('');
  const [heightInput, setHeightInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [saving, setSaving] = useState(false);

  // Calendar state
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);
  const [monthMeals, setMonthMeals] = useState<
    Record<string, { calories: number; protein: number; carbs: number; fat: number }>
  >({});
  const [monthSteps, setMonthSteps] = useState<Record<string, number>>({});
  const [selectedDayMeals, setSelectedDayMeals] = useState<MealLog[]>([]);

  useEffect(() => {
    if (!profile) return;
    setWeightInput(String(profile.weight_kg));
    setHeightInput(String(profile.height_cm));
  }, [profile]);

  const monthDates = useMemo(
    () => getMonthDates(calYear, calMonth),
    [calYear, calMonth]
  );

  const loadMonthData = useCallback(async () => {
    const [mCal, mSteps] = await Promise.all([
      getDailyCalorieTotalsForDates(monthDates),
      getStepsForDates(monthDates),
    ]);
    setMonthMeals(mCal);
    setMonthSteps(mSteps);
  }, [monthDates]);

  useEffect(() => {
    loadMonthData();
  }, [loadMonthData, bodyLogs]);

  useEffect(() => {
    getMealLogsByDate(selectedDate).then(setSelectedDayMeals);
  }, [selectedDate, monthMeals]);

  const weightByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const b of bodyLogs) map[b.date] = b.weight_kg;
    return map;
  }, [bodyLogs]);

  if (!profile || !plan) return null;

  const { bmi, category } = calculateBMI(profile.weight_kg, profile.height_cm);
  const weightDiff = Number(
    (profile.weight_kg - profile.target_weight_kg).toFixed(1)
  );

  const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();
  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString(
    'en-US',
    { month: 'long', year: 'numeric' }
  );

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  const handleLogBody = async () => {
    const w = Number(weightInput);
    const h = Number(heightInput);
    if (!w || w < 25 || w > 250 || !h || h < 100 || h > 240) {
      Alert.alert(
        'Check values',
        'Please enter a valid weight (kg) and height (cm).'
      );
      return;
    }
    setSaving(true);
    try {
      await logBodyMetrics(w, h, noteInput.trim() || undefined, selectedDate);
      setNoteInput('');
      await loadMonthData();
      Alert.alert(
        'Logged!',
        `Saved ${w} kg & ${h} cm for ${selectedDate}. Your BMR & daily calorie goal have been updated.`
      );
    } finally {
      setSaving(false);
    }
  };

  const selCal = monthMeals[selectedDate]?.calories ?? 0;
  const selProtein = monthMeals[selectedDate]?.protein ?? 0;
  const selSteps = monthSteps[selectedDate] ?? 0;
  const selWeight = weightByDate[selectedDate];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.headerTitle}>Body Monitor</Text>
            <Text style={styles.headerSub}>
              Track weight, height, BMI & daily calendar progress
            </Text>
          </View>
          <TouchableOpacity
            style={styles.planBtn}
            onPress={() => navigation.navigate('Plan')}
          >
            <Ionicons name="flag-outline" size={14} color={colors.teal} />
            <Text style={styles.planBtnText}>Edit Goal</Text>
          </TouchableOpacity>
        </View>

        {/* GOAL & BMI SUMMARY CARD */}
        <View style={[styles.darkCard, cardShadow]}>
          <View style={styles.darkTop}>
            <View>
              <Text style={styles.darkSub}>Current → Target Weight</Text>
              <Text style={styles.darkBig}>
                {profile.weight_kg} kg{' '}
                <Text style={{ color: colors.lime }}>→</Text>{' '}
                {profile.target_weight_kg} kg
              </Text>
            </View>
            <View style={styles.bmiPill}>
              <Text style={styles.bmiVal}>BMI {bmi}</Text>
              <Text style={styles.bmiCat}>{category}</Text>
            </View>
          </View>
          <View style={styles.darkStatsRow}>
            <View style={styles.darkStat}>
              <Text style={styles.darkStatVal}>
                {weightDiff > 0
                  ? `${weightDiff} kg to lose`
                  : weightDiff < 0
                  ? `${Math.abs(weightDiff)} kg to gain`
                  : 'At goal!'}
              </Text>
              <Text style={styles.darkStatLbl}>Goal status</Text>
            </View>
            <View style={styles.darkStat}>
              <Text style={styles.darkStatVal}>{profile.height_cm} cm</Text>
              <Text style={styles.darkStatLbl}>Height</Text>
            </View>
            <View style={styles.darkStat}>
              <Text style={styles.darkStatVal}>
                {plan.baseCalorieTarget} kcal
              </Text>
              <Text style={styles.darkStatLbl}>Base target</Text>
            </View>
          </View>
        </View>

        {/* LOG WEIGHT & HEIGHT CARD */}
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.sectionTitle}>
            Log Measurements ({selectedDate === today ? 'Today' : selectedDate})
          </Text>
          <View style={styles.inputRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Weight (kg)</Text>
              <TextInput
                style={styles.input}
                value={weightInput}
                onChangeText={setWeightInput}
                keyboardType="decimal-pad"
                placeholder="75"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Height (cm)</Text>
              <TextInput
                style={styles.input}
                value={heightInput}
                onChangeText={setHeightInput}
                keyboardType="decimal-pad"
                placeholder="175"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          </View>
          <TextInput
            style={styles.input}
            value={noteInput}
            onChangeText={setNoteInput}
            placeholder="Optional note (e.g. morning empty stomach)"
            placeholderTextColor={colors.textMuted}
          />
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleLogBody}
            disabled={saving}
          >
            <Text style={styles.saveBtnText}>
              {saving ? 'Saving...' : 'Save Weight & Recalculate Plan'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* FULL INTERACTIVE PROGRESS CALENDAR */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.calHeader}>
            <TouchableOpacity
              style={styles.calNavBtn}
              onPress={() => shiftMonth(-1)}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.calMonthTitle}>{monthLabel}</Text>
            <TouchableOpacity
              style={styles.calNavBtn}
              onPress={() => shiftMonth(1)}
            >
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekHeaderRow}>
            {WEEKDAYS.map((w, i) => (
              <Text key={i} style={styles.weekDayLbl}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.calGrid}>
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <View key={`empty-${idx}`} style={styles.calCell} />
            ))}
            {monthDates.map((dateStr, idx) => {
              const dayNum = idx + 1;
              const isSelected = dateStr === selectedDate;
              const isToday = dateStr === today;
              const hasMeals = (monthMeals[dateStr]?.calories ?? 0) > 0;
              const hasSteps = (monthSteps[dateStr] ?? 0) > 0;
              const hasWeight = weightByDate[dateStr] !== undefined;

              return (
                <TouchableOpacity
                  key={dateStr}
                  style={[
                    styles.calCell,
                    isToday && styles.calCellToday,
                    isSelected && styles.calCellSelected,
                  ]}
                  onPress={() => setSelectedDate(dateStr)}
                >
                  <Text
                    style={[
                      styles.calDayNum,
                      isSelected && { color: '#FFFFFF', fontWeight: '800' },
                    ]}
                  >
                    {dayNum}
                  </Text>
                  <View style={styles.dotRow}>
                    {hasMeals && (
                      <View
                        style={[styles.calDot, { backgroundColor: colors.coral }]}
                      />
                    )}
                    {hasSteps && (
                      <View
                        style={[styles.calDot, { backgroundColor: colors.teal }]}
                      />
                    )}
                    {hasWeight && (
                      <View
                        style={[
                          styles.calDot,
                          { backgroundColor: colors.violet },
                        ]}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            <LegendDot color={colors.coral} text="Meals" />
            <LegendDot color={colors.teal} text="Steps" />
            <LegendDot color={colors.violet} text="Weight" />
          </View>

          {/* Selected Day Snapshot */}
          <View style={styles.daySnapshot}>
            <Text style={styles.snapshotTitle}>
              Summary for {selectedDate === today ? 'Today' : selectedDate}
            </Text>
            <View style={styles.snapshotGrid}>
              <View style={styles.snapBox}>
                <Text style={[styles.snapVal, { color: colors.coral }]}>
                  {selCal}
                </Text>
                <Text style={styles.snapLbl}>kcal</Text>
              </View>
              <View style={styles.snapBox}>
                <Text style={[styles.snapVal, { color: colors.violet }]}>
                  {Math.round(selProtein)}g
                </Text>
                <Text style={styles.snapLbl}>protein</Text>
              </View>
              <View style={styles.snapBox}>
                <Text style={[styles.snapVal, { color: colors.teal }]}>
                  {selSteps.toLocaleString()}
                </Text>
                <Text style={styles.snapLbl}>steps</Text>
              </View>
              <View style={styles.snapBox}>
                <Text style={styles.snapVal}>
                  {selWeight !== undefined ? `${selWeight}kg` : '—'}
                </Text>
                <Text style={styles.snapLbl}>weight</Text>
              </View>
            </View>

            {/* Exact foods eaten on the selected calendar day */}
            <View style={{ marginTop: 6, gap: 6 }}>
              <Text style={styles.dayMealsHeading}>
                Foods eaten on {selectedDate === today ? 'Today' : selectedDate} (
                {selectedDayMeals.length})
              </Text>
              {selectedDayMeals.length === 0 ? (
                <Text style={styles.emptyMealsDay}>
                  No foods logged on this day.
                </Text>
              ) : (
                selectedDayMeals.map((m) => (
                  <View key={m.id} style={styles.dayMealItem}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dayMealName}>
                        {m.name}{' '}
                        <Text style={styles.dayMealType}>({m.meal_type})</Text>
                      </Text>
                      <Text style={styles.dayMealMeta}>
                        {m.quantity} • P {m.protein}g • C {m.carbs}g • F {m.fat}g
                      </Text>
                    </View>
                    <Text style={styles.dayMealCal}>{m.calories} kcal</Text>
                  </View>
                ))
              )}
            </View>
          </View>
        </View>

        {/* WEIGHT HISTORY LIST */}
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.sectionTitle}>Recent Weight Logs</Text>
          {bodyLogs.length === 0 ? (
            <Text style={styles.emptyText}>
              Log your weight above to start tracking your progress over time.
            </Text>
          ) : (
            <View style={{ gap: 8, marginTop: 6 }}>
              {bodyLogs.slice(0, 10).map((b) => (
                <View key={b.date} style={styles.historyRow}>
                  <View>
                    <Text style={styles.historyDate}>{b.date}</Text>
                    {!!b.note && (
                      <Text style={styles.historyNote}>{b.note}</Text>
                    )}
                  </View>
                  <Text style={styles.historyVal}>
                    {b.weight_kg} kg • {b.height_cm} cm
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const LegendDot: React.FC<{ color: string; text: string }> = ({
  color,
  text,
}) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
    <View style={[styles.calDot, { backgroundColor: color }]} />
    <Text style={{ color: colors.textSecondary, fontSize: 11 }}>{text}</Text>
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.md, paddingBottom: 36, gap: 16 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { color: colors.text, fontSize: 24, fontWeight: '800' },
  headerSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  planBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.tealSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  planBtnText: { color: colors.teal, fontSize: 12, fontWeight: '700' },
  darkCard: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 14,
  },
  darkTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  darkSub: { color: '#9CA3AF', fontSize: 12 },
  darkBig: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginTop: 3 },
  bmiPill: {
    backgroundColor: 'rgba(184, 240, 65, 0.16)',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: 'center',
  },
  bmiVal: { color: colors.lime, fontSize: 13, fontWeight: '800' },
  bmiCat: { color: '#E5E7EB', fontSize: 10, fontWeight: '600' },
  darkStatsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.md,
    paddingVertical: 10,
  },
  darkStat: { flex: 1, alignItems: 'center' },
  darkStatVal: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  darkStatLbl: { color: '#9CA3AF', fontSize: 10, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 12,
  },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  inputRow: { flexDirection: 'row', gap: 10 },
  lbl: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  input: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  saveBtn: {
    backgroundColor: colors.teal,
    borderRadius: radius.full,
    paddingVertical: 13,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  calHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  calNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonthTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  weekHeaderRow: { flexDirection: 'row' },
  weekDayLbl: {
    width: '14.28%',
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  calCellToday: {
    backgroundColor: colors.tealSoft,
  },
  calCellSelected: {
    backgroundColor: colors.ink,
  },
  calDayNum: { color: colors.text, fontSize: 13, fontWeight: '600' },
  dotRow: { flexDirection: 'row', gap: 2, marginTop: 2, height: 5 },
  calDot: { width: 5, height: 5, borderRadius: 2.5 },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    marginTop: 2,
  },
  daySnapshot: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.md,
    padding: 12,
    gap: 10,
  },
  snapshotTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
  snapshotGrid: { flexDirection: 'row', gap: 6 },
  snapBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  snapVal: { color: colors.text, fontSize: 14, fontWeight: '800' },
  snapLbl: { color: colors.textMuted, fontSize: 10, marginTop: 2 },
  dayMealsHeading: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 4,
  },
  emptyMealsDay: { color: colors.textMuted, fontSize: 12 },
  dayMealItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  dayMealName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  dayMealType: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  dayMealMeta: { color: colors.textSecondary, fontSize: 11, marginTop: 1 },
  dayMealCal: { color: colors.coral, fontSize: 12, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: 13 },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.sm,
    padding: 12,
  },
  historyDate: { color: colors.text, fontSize: 13, fontWeight: '700' },
  historyNote: { color: colors.textSecondary, fontSize: 11, marginTop: 1 },
  historyVal: { color: colors.teal, fontSize: 13, fontWeight: '800' },
});

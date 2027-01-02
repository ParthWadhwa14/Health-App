import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { ActivityRings } from '../components/ProgressRing';
import { BarChart } from '../components/BarChart';
import { formatShortDay, KCAL_PER_STEP } from '../utils/nutritionMath';
import { MealType } from '../types';
import { cardShadow, colors, radius, spacing } from '../theme';

export const DailyAnalysisScreen: React.FC = () => {
  const {
    profile,
    plan,
    totals,
    alerts,
    stepRecord,
    pedometerAvailable,
    healthConnectConnected,
    stepSyncStatus,
    meals,
    weeklyData,
    today,
    addManualSteps,
    syncGoogleFitSteps,
  } = useHealth();
  const [customSteps, setCustomSteps] = useState('');

  if (!profile || !plan) return null;

  const calRatio = totals.calories / Math.max(1, plan.adjustedCalorieTarget);
  const stepRatio = stepRecord.steps / Math.max(1, profile.step_goal);
  const proteinRatio = totals.protein / Math.max(1, plan.proteinGrams);
  const netBalance = totals.calories - (plan.tdee + plan.stepBurnKcal);
  const kcalBurned = Math.round(stepRecord.steps * KCAL_PER_STEP);
  const distanceKm = ((stepRecord.steps * 0.76) / 1000).toFixed(2);

  const mealBuckets: Record<MealType, number> = {
    Breakfast: 0,
    Lunch: 0,
    Dinner: 0,
    Snack: 0,
  };
  for (const m of meals) {
    mealBuckets[m.meal_type] = (mealBuckets[m.meal_type] ?? 0) + m.calories;
  }

  const avgWeeklySteps = Math.round(
    weeklyData.reduce((s, d) => s + d.steps, 0) / Math.max(1, weeklyData.length)
  );

  const handleCustomAdd = async () => {
    const num = parseInt(customSteps.trim(), 10);
    if (isNaN(num) || num === 0) {
      Alert.alert('Enter steps', 'Please enter a valid number (e.g. 1500).');
      return;
    }
    await addManualSteps(num);
    setCustomSteps('');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.headerTitle}>Activity & Steps</Text>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      healthConnectConnected || pedometerAvailable
                        ? colors.teal
                        : colors.amber,
                  },
                ]}
              />
              <Text style={styles.statusText} numberOfLines={2}>
                {stepSyncStatus}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.syncFitBtn}
            onPress={() => syncGoogleFitSteps(true)}
          >
            <Ionicons name="sync" size={14} color={colors.ink} />
            <Text style={styles.syncFitText}>
              {healthConnectConnected ? 'Refresh Fit' : 'Sync Google Fit'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* CONCENTRIC ACTIVITY RINGS */}
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.sectionTitle}>Daily Activity Rings</Text>
          <View style={styles.ringsRow}>
            <ActivityRings
              size={124}
              strokeWidth={11}
              rings={[
                {
                  progress: calRatio,
                  color: colors.coral,
                  trackColor: colors.coralSoft,
                },
                {
                  progress: stepRatio,
                  color: colors.teal,
                  trackColor: colors.tealSoft,
                },
                {
                  progress: proteinRatio,
                  color: colors.violet,
                  trackColor: colors.violetSoft,
                },
              ]}
            />
            <View style={styles.legendCol}>
              <LegendRow
                color={colors.coral}
                label="Calories"
                value={`${totals.calories} / ${plan.adjustedCalorieTarget}`}
              />
              <LegendRow
                color={colors.teal}
                label="Steps"
                value={`${stepRecord.steps.toLocaleString()} / ${(
                  profile.step_goal / 1000
                ).toFixed(0)}k`}
              />
              <LegendRow
                color={colors.violet}
                label="Protein"
                value={`${Math.round(totals.protein)}g / ${plan.proteinGrams}g`}
              />
            </View>
          </View>
        </View>

        {/* COMBINED LIVE STEPS TRACKER & QUICK ADJUST */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.topRow}>
            <View>
              <Text style={styles.mutedLabel}>Steps Today</Text>
              <Text style={styles.bigMetric}>
                {stepRecord.steps.toLocaleString()}{' '}
                <Text style={styles.unitMetric}>
                  / {profile.step_goal.toLocaleString()}
                </Text>
              </Text>
            </View>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>+{kcalBurned} kcal • {distanceKm} km</Text>
            </View>
          </View>

          <View style={styles.quickRow}>
            {[-500, 500, 1000, 2500].map((delta) => (
              <TouchableOpacity
                key={delta}
                style={[
                  styles.quickBtn,
                  delta < 0 && { backgroundColor: colors.roseSoft },
                ]}
                onPress={() => addManualSteps(delta)}
              >
                <Text
                  style={[
                    styles.quickBtnText,
                    delta < 0 && { color: colors.rose },
                  ]}
                >
                  {delta > 0 ? `+${delta}` : delta}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              placeholder="Custom steps (e.g. 1200)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={customSteps}
              onChangeText={setCustomSteps}
            />
            <TouchableOpacity style={styles.addBtn} onPress={handleCustomAdd}>
              <Text style={styles.addBtnText}>Add</Text>
            </TouchableOpacity>
          </View>

          <View style={{ marginTop: 14 }}>
            <View style={styles.topRow}>
              <Text style={styles.mutedLabel}>7-Day Steps</Text>
              <Text style={styles.avgText}>
                Avg {avgWeeklySteps.toLocaleString()}/day
              </Text>
            </View>
            <View style={{ marginTop: 10 }}>
              <BarChart
                data={weeklyData.map((d) => ({
                  label: formatShortDay(d.date),
                  value: d.steps,
                  highlight: d.date === today,
                }))}
                goal={profile.step_goal}
                color={colors.teal}
                height={96}
              />
            </View>
          </View>
        </View>

        {/* VITAMINS, MINERALS & DEFICIENCY ALERTS */}
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.sectionTitle}>Vitamins & Micronutrients (% DV)</Text>
          <View style={{ gap: 10, marginTop: 10 }}>
            <MicroBar label="Fiber" value={`${totals.fiber}g / 30g`} pct={(totals.fiber / 30) * 100} color={colors.teal} />
            <MicroBar label="Vitamin B12" value={`${totals.vitamin_b12}%`} pct={totals.vitamin_b12} color={colors.violet} />
            <MicroBar label="Vitamin D" value={`${totals.vitamin_d}%`} pct={totals.vitamin_d} color={colors.amber} />
            <MicroBar label="Iron" value={`${totals.iron}%`} pct={totals.iron} color={colors.coral} />
            <MicroBar label="Calcium" value={`${totals.calcium}%`} pct={totals.calcium} color={colors.blue} />
            <MicroBar label="Vitamin C" value={`${totals.vitamin_c}%`} pct={totals.vitamin_c} color={colors.tealLight} />
            <MicroBar label="Vitamin A" value={`${totals.vitamin_a}%`} pct={totals.vitamin_a} color={colors.amber} />
          </View>

          {alerts.length > 0 && (
            <View style={{ gap: 8, marginTop: 14 }}>
              <Text style={styles.alertHeading}>Smart Nutrition Alerts</Text>
              {alerts.slice(0, 4).map((a) => (
                <View
                  key={a.id}
                  style={[
                    styles.alertBox,
                    {
                      backgroundColor:
                        a.severity === 'warn'
                          ? colors.coralSoft
                          : colors.amberSoft,
                    },
                  ]}
                >
                  <Ionicons
                    name={a.severity === 'warn' ? 'warning' : 'information-circle'}
                    size={16}
                    color={a.severity === 'warn' ? colors.coral : colors.amber}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.alertTitle}>{a.message}</Text>
                    <Text style={styles.alertSub}>{a.suggestion}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* CALORIES 7-DAY TREND */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.topRow}>
            <View>
              <Text style={styles.mutedLabel}>Calories Today</Text>
              <Text style={styles.bigMetric}>
                {totals.calories.toLocaleString()}{' '}
                <Text style={styles.unitMetric}>kcal</Text>
              </Text>
            </View>
            <View
              style={[
                styles.netPill,
                {
                  backgroundColor:
                    netBalance <= 0 ? colors.tealSoft : colors.amberSoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.netPillText,
                  { color: netBalance <= 0 ? colors.teal : colors.amber },
                ]}
              >
                {netBalance <= 0
                  ? `${Math.abs(netBalance)} deficit`
                  : `+${netBalance} surplus`}
              </Text>
            </View>
          </View>

          <View style={{ marginTop: 14 }}>
            <BarChart
              data={weeklyData.map((d) => ({
                label: formatShortDay(d.date),
                value: d.calories,
                highlight: d.date === today,
              }))}
              goal={plan.baseCalorieTarget}
              color={colors.coral}
              height={96}
            />
          </View>

          <View style={styles.mealGrid}>
            {(['Breakfast', 'Lunch', 'Dinner', 'Snack'] as MealType[]).map(
              (mt) => (
                <View key={mt} style={styles.mealBox}>
                  <Text style={styles.mealVal}>{mealBuckets[mt]}</Text>
                  <Text style={styles.mealLbl}>{mt}</Text>
                </View>
              )
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const LegendRow: React.FC<{ color: string; label: string; value: string }> = ({
  color,
  label,
  value,
}) => (
  <View style={styles.legendRow}>
    <View style={[styles.dot, { backgroundColor: color }]} />
    <View>
      <Text style={styles.legendLbl}>{label}</Text>
      <Text style={styles.legendVal}>{value}</Text>
    </View>
  </View>
);

const MicroBar: React.FC<{
  label: string;
  value: string;
  pct: number;
  color: string;
}> = ({ label, value, pct, color }) => (
  <View style={{ gap: 4 }}>
    <View style={styles.microTop}>
      <Text style={styles.microLbl}>{label}</Text>
      <Text style={styles.microVal}>{value}</Text>
    </View>
    <View style={styles.microTrack}>
      <View
        style={[
          styles.microFill,
          {
            width: `${Math.min(100, Math.max(2, Math.round(pct)))}%`,
            backgroundColor: color,
          },
        ]}
      />
    </View>
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.md, paddingBottom: 36, gap: 16 },
  headerTitle: { color: colors.text, fontSize: 24, fontWeight: '800' },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  syncFitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.lime,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  syncFitText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: colors.textSecondary, fontSize: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  ringsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginTop: 14,
  },
  legendCol: { flex: 1, gap: 12 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendLbl: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  legendVal: { color: colors.text, fontSize: 13, fontWeight: '800' },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mutedLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  bigMetric: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 2 },
  unitMetric: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  stepPill: {
    backgroundColor: colors.tealSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  stepPillText: { color: colors.teal, fontSize: 11, fontWeight: '800' },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  quickBtn: {
    flex: 1,
    backgroundColor: colors.tealSoft,
    borderRadius: radius.full,
    paddingVertical: 9,
    alignItems: 'center',
  },
  quickBtnText: { color: colors.teal, fontWeight: '800', fontSize: 12 },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 13,
  },
  addBtn: {
    backgroundColor: colors.ink,
    borderRadius: radius.full,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  avgText: { color: colors.teal, fontSize: 12, fontWeight: '700' },
  microTop: { flexDirection: 'row', justifyContent: 'space-between' },
  microLbl: { color: colors.text, fontSize: 12, fontWeight: '700' },
  microVal: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  microTrack: {
    height: 7,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  microFill: { height: '100%', borderRadius: radius.full },
  alertHeading: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  alertBox: {
    flexDirection: 'row',
    gap: 10,
    padding: 11,
    borderRadius: radius.md,
    alignItems: 'flex-start',
  },
  alertTitle: { color: colors.text, fontSize: 12, fontWeight: '800' },
  alertSub: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  netPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  netPillText: { fontSize: 11, fontWeight: '800' },
  mealGrid: { flexDirection: 'row', gap: 8, marginTop: 14 },
  mealBox: {
    flex: 1,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  mealVal: { color: colors.text, fontSize: 15, fontWeight: '800' },
  mealLbl: { color: colors.textSecondary, fontSize: 10, marginTop: 2 },
});

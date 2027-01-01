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
import { ProgressRing } from '../components/ProgressRing';
import { BarChart } from '../components/BarChart';
import { formatShortDay, KCAL_PER_STEP } from '../utils/nutritionMath';
import { cardShadow, colors, radius, spacing } from '../theme';

export const StepsScreen: React.FC = () => {
  const {
    profile,
    stepRecord,
    pedometerAvailable,
    weeklyData,
    today,
    addManualSteps,
  } = useHealth();
  const [customSteps, setCustomSteps] = useState('');

  if (!profile) return null;

  const progress = stepRecord.steps / Math.max(1, profile.step_goal);
  const kcalBurned = Math.round(stepRecord.steps * KCAL_PER_STEP);
  const distanceKm = ((stepRecord.steps * 0.76) / 1000).toFixed(2);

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
        <View>
          <Text style={styles.headerTitle}>Steps</Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: pedometerAvailable
                    ? colors.teal
                    : colors.amber,
                },
              ]}
            />
            <Text style={styles.statusText}>
              {pedometerAvailable
                ? 'Auto step sensor active on your phone'
                : 'Preview mode — tap +500 or +1000 to test'}
            </Text>
          </View>
        </View>

        {/* Hero Progress Ring */}
        <View style={[styles.heroCard, cardShadow]}>
          <ProgressRing
            size={188}
            strokeWidth={14}
            progress={progress}
            color={colors.teal}
            trackColor={colors.tealSoft}
          >
            <Ionicons name="footsteps" size={24} color={colors.teal} />
            <Text style={styles.bigSteps}>
              {stepRecord.steps.toLocaleString()}
            </Text>
            <Text style={styles.goalText}>
              of {profile.step_goal.toLocaleString()} goal
            </Text>
          </ProgressRing>

          <View style={styles.statsStrip}>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{kcalBurned}</Text>
              <Text style={styles.statLbl}>kcal burned</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{distanceKm} km</Text>
              <Text style={styles.statLbl}>distance</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{Math.round(progress * 100)}%</Text>
              <Text style={styles.statLbl}>achieved</Text>
            </View>
          </View>
        </View>

        {/* Quick Adjust */}
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.sectionTitle}>Quick Adjust Steps</Text>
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
        </View>

        {/* Weekly Trend */}
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.sectionTitle}>Last 7 Days</Text>
          <View style={{ marginTop: 14 }}>
            <BarChart
              data={weeklyData.map((d) => ({
                label: formatShortDay(d.date),
                value: d.steps,
                highlight: d.date === today,
              }))}
              goal={profile.step_goal}
              color={colors.teal}
              height={118}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.md, paddingBottom: 36, gap: 16 },
  headerTitle: { color: colors.text, fontSize: 24, fontWeight: '800' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: colors.textSecondary, fontSize: 12 },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 20,
  },
  bigSteps: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '800',
    marginTop: 2,
  },
  goalText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  statsStrip: {
    flexDirection: 'row',
    width: '100%',
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statBox: { flex: 1, alignItems: 'center' },
  statVal: { color: colors.text, fontSize: 16, fontWeight: '800' },
  statLbl: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  divider: { width: 1, height: 26, backgroundColor: colors.border },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  quickBtn: {
    flex: 1,
    backgroundColor: colors.tealSoft,
    borderRadius: radius.full,
    paddingVertical: 10,
    alignItems: 'center',
  },
  quickBtnText: { color: colors.teal, fontWeight: '800', fontSize: 13 },
  inputRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  addBtn: {
    backgroundColor: colors.ink,
    borderRadius: radius.full,
    paddingHorizontal: 22,
    justifyContent: 'center',
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});

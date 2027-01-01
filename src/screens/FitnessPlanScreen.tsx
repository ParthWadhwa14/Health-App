import React, { useEffect, useState } from 'react';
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
import { ActivityLevel, Gender } from '../types';
import { calculateNutritionPlan } from '../utils/nutritionMath';
import { cardShadow, colors, radius, spacing } from '../theme';

const ACTIVITY_OPTIONS: {
  id: ActivityLevel;
  label: string;
  desc: string;
  icon: any;
  bg: string;
  tint: string;
}[] = [
  {
    id: 'sedentary',
    label: 'Sedentary',
    desc: 'Desk job, light walking',
    icon: 'laptop-outline',
    bg: colors.blueSoft,
    tint: colors.blue,
  },
  {
    id: 'light',
    label: 'Lightly Active',
    desc: '1–3 workouts per week',
    icon: 'walk-outline',
    bg: colors.tealSoft,
    tint: colors.teal,
  },
  {
    id: 'moderate',
    label: 'Moderately Active',
    desc: '3–5 workouts per week',
    icon: 'barbell-outline',
    bg: colors.limeSoft,
    tint: '#5E8A00',
  },
  {
    id: 'active',
    label: 'Very Active',
    desc: '6–7 intense sessions/wk',
    icon: 'flame-outline',
    bg: colors.coralSoft,
    tint: colors.coral,
  },
];

const MACRO_PRESETS = [
  { label: 'Balanced', detail: '30% P • 45% C • 25% F', p: 30, c: 45, f: 25 },
  { label: 'High Protein', detail: '35% P • 40% C • 25% F', p: 35, c: 40, f: 25 },
  { label: 'Low Carb', detail: '35% P • 25% C • 40% F', p: 35, c: 25, f: 40 },
];

export const FitnessPlanScreen: React.FC = () => {
  const { profile, stepRecord, saveProfile } = useHealth();

  const [age, setAge] = useState('25');
  const [gender, setGender] = useState<Gender>('male');
  const [heightCm, setHeightCm] = useState('175');
  const [weightKg, setWeightKg] = useState('75');
  const [targetWeightKg, setTargetWeightKg] = useState('70');
  const [targetWeeks, setTargetWeeks] = useState('12');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('light');
  const [stepGoal, setStepGoal] = useState('8000');
  const [proteinPct, setProteinPct] = useState(30);
  const [carbsPct, setCarbsPct] = useState(45);
  const [fatPct, setFatPct] = useState(25);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setAge(String(profile.age));
    setGender(profile.gender);
    setHeightCm(String(profile.height_cm));
    setWeightKg(String(profile.weight_kg));
    setTargetWeightKg(String(profile.target_weight_kg));
    setTargetWeeks(String(profile.target_weeks));
    setActivityLevel(profile.activity_level);
    setStepGoal(String(profile.step_goal));
    setProteinPct(profile.protein_pct);
    setCarbsPct(profile.carbs_pct);
    setFatPct(profile.fat_pct);
  }, [profile]);

  const draftProfile = {
    id: 1,
    name: profile?.name ?? 'Friend',
    age: Math.max(12, Number(age) || 25),
    gender,
    height_cm: Math.max(100, Number(heightCm) || 175),
    weight_kg: Math.max(30, Number(weightKg) || 75),
    target_weight_kg: Math.max(30, Number(targetWeightKg) || 70),
    target_weeks: Math.max(1, Number(targetWeeks) || 12),
    activity_level: activityLevel,
    step_goal: Math.max(1000, Number(stepGoal) || 8000),
    protein_pct: proteinPct,
    carbs_pct: carbsPct,
    fat_pct: fatPct,
    diet_type: 'vegetarian' as const,
  };

  const previewPlan = calculateNutritionPlan(draftProfile, stepRecord.steps);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { id: _id, ...rest } = draftProfile;
      await saveProfile(rest);
      Alert.alert('Plan Saved', 'Your daily calorie & macro targets are updated!');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Sleek Dark Summary Card (Inspired by Reference Image 2) */}
        <View style={[styles.darkSummaryCard, cardShadow]}>
          <View style={styles.limeBadge}>
            <Text style={styles.limeBadgeText}>Your plan is ready</Text>
          </View>
          <Text style={styles.summaryBig}>
            {previewPlan.adjustedCalorieTarget.toLocaleString()}{' '}
            <Text style={styles.summaryUnit}>kcal / day</Text>
          </Text>
          <Text style={styles.summarySub}>
            BMR {previewPlan.bmr} • TDEE {previewPlan.tdee} • Steps +
            {previewPlan.stepBurnKcal}
          </Text>

          <View style={styles.darkMacroRow}>
            <View style={styles.darkMacroItem}>
              <Text style={styles.darkMacroVal}>{previewPlan.proteinGrams}g</Text>
              <Text style={styles.darkMacroLbl}>Protein</Text>
            </View>
            <View style={styles.darkMacroItem}>
              <Text style={styles.darkMacroVal}>{previewPlan.carbsGrams}g</Text>
              <Text style={styles.darkMacroLbl}>Carbs</Text>
            </View>
            <View style={styles.darkMacroItem}>
              <Text style={styles.darkMacroVal}>{previewPlan.fatGrams}g</Text>
              <Text style={styles.darkMacroLbl}>Fats</Text>
            </View>
          </View>
        </View>

        {/* Body Metrics */}
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.sectionTitle}>Your Body & Goal</Text>
          <View style={styles.genderRow}>
            {(['male', 'female'] as Gender[]).map((g) => (
              <TouchableOpacity
                key={g}
                style={[styles.pillBtn, gender === g && styles.pillBtnActive]}
                onPress={() => setGender(g)}
              >
                <Text
                  style={[
                    styles.pillBtnText,
                    gender === g && styles.pillBtnTextActive,
                  ]}
                >
                  {g === 'male' ? 'Male' : 'Female'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.gridRow}>
            <Field label="Age" value={age} onChangeText={setAge} />
            <Field
              label="Height (cm)"
              value={heightCm}
              onChangeText={setHeightCm}
            />
          </View>
          <View style={styles.gridRow}>
            <Field
              label="Current (kg)"
              value={weightKg}
              onChangeText={setWeightKg}
            />
            <Field
              label="Target (kg)"
              value={targetWeightKg}
              onChangeText={setTargetWeightKg}
            />
          </View>
          <View style={styles.gridRow}>
            <Field
              label="Weeks"
              value={targetWeeks}
              onChangeText={setTargetWeeks}
            />
            <Field
              label="Step Goal"
              value={stepGoal}
              onChangeText={setStepGoal}
            />
          </View>
        </View>

        {/* Activity Level Selector Cards (Inspired by Image 2) */}
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.sectionTitle}>How active are you?</Text>
          <View style={{ gap: 10 }}>
            {ACTIVITY_OPTIONS.map((opt) => {
              const selected = activityLevel === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[
                    styles.choiceCard,
                    selected && styles.choiceCardSelected,
                  ]}
                  onPress={() => setActivityLevel(opt.id)}
                >
                  <View
                    style={[styles.choiceIcon, { backgroundColor: opt.bg }]}
                  >
                    <Ionicons name={opt.icon} size={18} color={opt.tint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.choiceTitle}>{opt.label}</Text>
                    <Text style={styles.choiceDesc}>{opt.desc}</Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      selected && styles.radioOuterSelected,
                    ]}
                  >
                    {selected && <View style={styles.radioInner} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Macro Presets */}
        <View style={[styles.card, cardShadow]}>
          <Text style={styles.sectionTitle}>Macro Split</Text>
          <View style={{ gap: 8 }}>
            {MACRO_PRESETS.map((preset) => {
              const active =
                proteinPct === preset.p &&
                carbsPct === preset.c &&
                fatPct === preset.f;
              return (
                <TouchableOpacity
                  key={preset.label}
                  style={[
                    styles.choiceCard,
                    active && styles.choiceCardSelected,
                  ]}
                  onPress={() => {
                    setProteinPct(preset.p);
                    setCarbsPct(preset.c);
                    setFatPct(preset.f);
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.choiceTitle}>{preset.label}</Text>
                    <Text style={styles.choiceDesc}>{preset.detail}</Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      active && styles.radioOuterSelected,
                    ]}
                  >
                    {active && <View style={styles.radioInner} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Sleek Dark Pill CTA with Lime Arrow Circle (from Reference Image 2) */}
        <TouchableOpacity
          style={styles.ctaBtn}
          onPress={handleSave}
          disabled={saving}
        >
          <Text style={styles.ctaBtnText}>
            {saving ? 'Saving...' : 'Save my plan'}
          </Text>
          <View style={styles.ctaArrowCircle}>
            <Ionicons name="arrow-forward" size={16} color={colors.ink} />
          </View>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const Field: React.FC<{
  label: string;
  value: string;
  onChangeText: (v: string) => void;
}> = ({ label, value, onChangeText }) => (
  <View style={{ flex: 1 }}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      keyboardType="decimal-pad"
      placeholderTextColor={colors.textMuted}
    />
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.md, paddingBottom: 40, gap: 16 },
  darkSummaryCard: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 6,
  },
  limeBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.lime,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    marginBottom: 4,
  },
  limeBadgeText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  summaryBig: { color: '#FFFFFF', fontSize: 32, fontWeight: '800' },
  summaryUnit: { fontSize: 15, color: '#9CA3AF', fontWeight: '600' },
  summarySub: { color: '#9CA3AF', fontSize: 12 },
  darkMacroRow: {
    flexDirection: 'row',
    marginTop: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.md,
    paddingVertical: 10,
  },
  darkMacroItem: { flex: 1, alignItems: 'center' },
  darkMacroVal: { color: colors.lime, fontSize: 16, fontWeight: '800' },
  darkMacroLbl: { color: '#D1D5DB', fontSize: 11, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 12,
  },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  genderRow: { flexDirection: 'row', gap: 10 },
  pillBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceSoft,
    alignItems: 'center',
  },
  pillBtnActive: { backgroundColor: colors.ink },
  pillBtnText: { color: colors.textSecondary, fontWeight: '700' },
  pillBtnTextActive: { color: '#FFFFFF' },
  gridRow: { flexDirection: 'row', gap: 10 },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 5,
  },
  input: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  choiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    padding: 12,
  },
  choiceCardSelected: {
    backgroundColor: colors.surface,
    borderColor: colors.ink,
  },
  choiceIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  choiceDesc: { color: colors.textSecondary, fontSize: 12, marginTop: 1 },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: colors.ink,
    backgroundColor: colors.lime,
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.ink,
  },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.ink,
    borderRadius: radius.full,
    paddingVertical: 15,
  },
  ctaBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  ctaArrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

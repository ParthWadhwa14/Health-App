import {
  ActivityLevel,
  DailyNutritionPlan,
  MealLog,
  NutrientAlert,
  NutritionTotals,
  UserProfile,
} from '../types';

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

export const KCAL_PER_STEP = 0.04;

export function getTodayDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLastNDates(n: number): string[] {
  const dates: string[] = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    dates.push(getTodayDateString(d));
  }
  return dates;
}

export function formatShortDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
}

export function calculateBMI(weightKg: number, heightCm: number): {
  bmi: number;
  category: string;
} {
  const hM = Math.max(0.5, heightCm / 100);
  const bmi = Number((weightKg / (hM * hM)).toFixed(1));
  let category = 'Healthy';
  if (bmi < 18.5) category = 'Underweight';
  else if (bmi < 25) category = 'Healthy';
  else if (bmi < 30) category = 'Overweight';
  else category = 'Obese';
  return { bmi, category };
}

export function calculateNutritionPlan(
  profile: UserProfile,
  todaySteps: number
): DailyNutritionPlan {
  const baseBmr =
    10 * profile.weight_kg +
    6.25 * profile.height_cm -
    5 * profile.age +
    (profile.gender === 'male' ? 5 : -161);

  const bmr = Math.round(Math.max(1000, baseBmr));
  const multiplier = ACTIVITY_MULTIPLIERS[profile.activity_level] ?? 1.2;
  const tdee = Math.round(bmr * multiplier);

  const weightDiffKg = profile.target_weight_kg - profile.weight_kg;
  const weeks = Math.max(1, profile.target_weeks);

  let goalMode: 'lose' | 'maintain' | 'gain' = 'maintain';
  let rawDailyDelta = 0;

  if (Math.abs(weightDiffKg) >= 0.25) {
    goalMode = weightDiffKg < 0 ? 'lose' : 'gain';
    rawDailyDelta = (weightDiffKg * 7700) / (weeks * 7);
    rawDailyDelta = Math.max(-750, Math.min(500, rawDailyDelta));
  }

  const goalDeltaKcal = Math.round(rawDailyDelta);
  const minSafeCalories = profile.gender === 'male' ? 1400 : 1200;
  const baseCalorieTarget = Math.max(minSafeCalories, tdee + goalDeltaKcal);

  const stepBurnKcal = Math.round(Math.max(0, todaySteps) * KCAL_PER_STEP);
  const adjustedCalorieTarget = baseCalorieTarget + stepBurnKcal;

  const totalPct =
    profile.protein_pct + profile.carbs_pct + profile.fat_pct || 100;
  const pRatio = profile.protein_pct / totalPct;
  const cRatio = profile.carbs_pct / totalPct;
  const fRatio = profile.fat_pct / totalPct;

  const proteinGrams = Math.round((adjustedCalorieTarget * pRatio) / 4);
  const carbsGrams = Math.round((adjustedCalorieTarget * cRatio) / 4);
  const fatGrams = Math.round((adjustedCalorieTarget * fRatio) / 9);
  const weeklyRateKg = Number(((goalDeltaKcal * 7) / 7700).toFixed(2));

  return {
    bmr,
    tdee,
    goalDeltaKcal,
    baseCalorieTarget,
    stepBurnKcal,
    adjustedCalorieTarget,
    proteinGrams,
    carbsGrams,
    fatGrams,
    weeklyRateKg,
    goalMode,
  };
}

export function sumMeals(meals: MealLog[]): NutritionTotals {
  return meals.reduce<NutritionTotals>(
    (acc, item) => ({
      calories: acc.calories + Math.round(item.calories || 0),
      protein: Number((acc.protein + (item.protein || 0)).toFixed(1)),
      carbs: Number((acc.carbs + (item.carbs || 0)).toFixed(1)),
      fat: Number((acc.fat + (item.fat || 0)).toFixed(1)),
      fiber: Number((acc.fiber + (item.fiber || 0)).toFixed(1)),
      vitamin_a: Math.round(acc.vitamin_a + (item.vitamin_a || 0)),
      vitamin_c: Math.round(acc.vitamin_c + (item.vitamin_c || 0)),
      vitamin_d: Math.round(acc.vitamin_d + (item.vitamin_d || 0)),
      vitamin_b12: Math.round(acc.vitamin_b12 + (item.vitamin_b12 || 0)),
      iron: Math.round(acc.iron + (item.iron || 0)),
      calcium: Math.round(acc.calcium + (item.calcium || 0)),
    }),
    {
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      fiber: 0,
      vitamin_a: 0,
      vitamin_c: 0,
      vitamin_d: 0,
      vitamin_b12: 0,
      iron: 0,
      calcium: 0,
    }
  );
}

export function computeNutrientAlerts(
  totals: NutritionTotals,
  plan: DailyNutritionPlan,
  mealCount: number
): NutrientAlert[] {
  if (mealCount === 0) return [];
  const alerts: NutrientAlert[] = [];

  if (totals.vitamin_b12 < 30) {
    alerts.push({
      id: 'b12',
      nutrient: 'Vitamin B12',
      severity: 'warn',
      message: `Low Vitamin B12 (${totals.vitamin_b12}% DV)`,
      suggestion: 'Add milk, dahi/curd, paneer, or B12-fortified foods.',
    });
  }
  if (totals.vitamin_d < 25) {
    alerts.push({
      id: 'vitd',
      nutrient: 'Vitamin D',
      severity: 'warn',
      message: `Low Vitamin D (${totals.vitamin_d}% DV)`,
      suggestion: 'Get 15 min morning sunlight or add fortified milk/mushrooms.',
    });
  }
  if (totals.iron < 40) {
    alerts.push({
      id: 'iron',
      nutrient: 'Iron',
      severity: 'info',
      message: `Iron is low (${totals.iron}% DV)`,
      suggestion: 'Add palak, rajma, kala chana, soya chunks, or roasted chana.',
    });
  }
  if (totals.calcium < 40) {
    alerts.push({
      id: 'calcium',
      nutrient: 'Calcium',
      severity: 'info',
      message: `Calcium is low (${totals.calcium}% DV)`,
      suggestion: 'Have a glass of milk, katori dahi, paneer, or tofu.',
    });
  }
  if (totals.vitamin_c < 35) {
    alerts.push({
      id: 'vitc',
      nutrient: 'Vitamin C',
      severity: 'info',
      message: `Low Vitamin C (${totals.vitamin_c}% DV)`,
      suggestion: 'Add nimbu pani, guava, orange, or green salad with lemon.',
    });
  }
  if (totals.fiber < 15) {
    alerts.push({
      id: 'fiber',
      nutrient: 'Fiber',
      severity: 'info',
      message: `Fiber is ${totals.fiber}g / 30g`,
      suggestion: 'Include dal, sprouts, green sabzi, oats, or fruit.',
    });
  }
  if (totals.calories >= plan.adjustedCalorieTarget * 0.5 && totals.protein < plan.proteinGrams * 0.4) {
    alerts.push({
      id: 'protein',
      nutrient: 'Protein',
      severity: 'warn',
      message: `Protein lagging (${Math.round(totals.protein)}g / ${plan.proteinGrams}g)`,
      suggestion: 'Boost with soya chunks, paneer, whey scoop, dal, or sprouts.',
    });
  }

  return alerts;
}

export type Gender = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';
export type MealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
export type LogSource = 'select' | 'text' | 'image';
export type AIProviderId = 'groq' | 'gemini' | 'openrouter';

export interface Micronutrients {
  fiber: number; // grams (DV ~ 30g)
  vitaminA: number; // % DV (0-100+)
  vitaminC: number; // % DV
  vitaminD: number; // % DV
  vitaminB12: number; // % DV
  iron: number; // % DV
  calcium: number; // % DV
}

export interface UserProfile {
  id: number;
  name: string;
  age: number;
  gender: Gender;
  height_cm: number;
  weight_kg: number;
  target_weight_kg: number;
  target_weeks: number;
  activity_level: ActivityLevel;
  step_goal: number;
  protein_pct: number;
  carbs_pct: number;
  fat_pct: number;
  diet_type: 'vegetarian';
}

export interface FoodItem {
  id: number;
  name: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  vitamin_a: number;
  vitamin_c: number;
  vitamin_d: number;
  vitamin_b12: number;
  iron: number;
  calcium: number;
  category: string;
  is_custom: number;
}

export interface MealLog {
  id: number;
  date: string; // YYYY-MM-DD
  meal_type: MealType;
  name: string;
  quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  vitamin_a: number;
  vitamin_c: number;
  vitamin_d: number;
  vitamin_b12: number;
  iron: number;
  calcium: number;
  source: LogSource;
  note?: string | null;
  created_at: string;
}

export interface ParsedFoodDraft {
  name: string;
  quantity: string;
  servings: number; // multiplier for easy editing (e.g. 1 roti -> 3 -> 7)
  baseCalories: number;
  baseProtein: number;
  baseCarbs: number;
  baseFat: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  vitamin_a: number;
  vitamin_c: number;
  vitamin_d: number;
  vitamin_b12: number;
  iron: number;
  calcium: number;
}

export interface DailyStepRecord {
  date: string; // YYYY-MM-DD
  steps: number;
  sensor_steps: number;
  manual_adjustment: number;
  updated_at: string;
}

export interface BodyLogRecord {
  date: string; // YYYY-MM-DD
  weight_kg: number;
  height_cm: number;
  note?: string | null;
  updated_at: string;
}

export interface CoachMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  provider?: string | null;
  created_at: string;
}

export interface DailyNutritionPlan {
  bmr: number;
  tdee: number;
  goalDeltaKcal: number;
  baseCalorieTarget: number;
  stepBurnKcal: number;
  adjustedCalorieTarget: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  weeklyRateKg: number;
  goalMode: 'lose' | 'maintain' | 'gain';
}

export interface AIConfig {
  groqKey: string;
  geminiKey: string;
  openrouterKey: string;
  serperKey: string;
  priority: AIProviderId[];
}

export interface NutritionTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  vitamin_a: number;
  vitamin_c: number;
  vitamin_d: number;
  vitamin_b12: number;
  iron: number;
  calcium: number;
}

export interface NutrientAlert {
  id: string;
  nutrient: string;
  severity: 'warn' | 'info';
  message: string;
  suggestion: string;
}

export interface DailyContextSummary {
  date: string;
  profile: UserProfile;
  plan: DailyNutritionPlan;
  steps: number;
  totals: NutritionTotals;
  alerts: NutrientAlert[];
  meals: MealLog[];
  weeklySummary: {
    date: string;
    calories: number;
    protein: number;
    steps: number;
  }[];
  recentWeights: BodyLogRecord[];
}

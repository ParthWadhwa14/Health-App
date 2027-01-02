import {
  BodyLogRecord,
  CoachMessage,
  DailyStepRecord,
  FoodItem,
  LogSource,
  MealLog,
  MealType,
  UserProfile,
} from '../types';
import { SEED_FOODS } from './seedFoods';

interface WebStore {
  version: number;
  profile: UserProfile;
  foods: FoodItem[];
  meals: MealLog[];
  steps: Record<string, DailyStepRecord>;
  bodyLogs: Record<string, BodyLogRecord>;
  messages: CoachMessage[];
  nextIds: {
    food: number;
    meal: number;
    message: number;
  };
}

const STORAGE_KEY = 'health_app_web_db_v2_veg';

function createInitialStore(): WebStore {
  const seededFoods: FoodItem[] = SEED_FOODS.map((f, idx) => ({
    ...f,
    id: idx + 1,
    is_custom: 0,
  }));

  return {
    version: 2,
    profile: {
      id: 1,
      name: 'Friend',
      age: 22,
      gender: 'male',
      height_cm: 175,
      weight_kg: 75,
      target_weight_kg: 70,
      target_weeks: 12,
      activity_level: 'light',
      step_goal: 8000,
      protein_pct: 30,
      carbs_pct: 45,
      fat_pct: 25,
      diet_type: 'vegetarian',
    },
    foods: seededFoods,
    meals: [],
    steps: {},
    bodyLogs: {},
    messages: [],
    nextIds: {
      food: seededFoods.length + 1,
      meal: 1,
      message: 1,
    },
  };
}

let memoryFallback: WebStore | null = null;

function readStore(): WebStore {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WebStore;
      if (parsed && parsed.version === 3) {
        return parsed;
      }
      // Seamless v2 -> v3 upgrade: refresh built-in foods to ICMR-NIN calibrated values while preserving user profile, meals, steps & custom foods!
      if (parsed && parsed.version === 2) {
        const customFoods = (parsed.foods || []).filter((f) => f.is_custom === 1);
        const refreshedBuiltIn: FoodItem[] = SEED_FOODS.map((f, idx) => ({
          ...f,
          id: idx + 1,
          is_custom: 0,
        }));
        const upgraded: WebStore = {
          ...parsed,
          version: 3,
          foods: [...refreshedBuiltIn, ...customFoods],
          nextIds: {
            ...parsed.nextIds,
            food: Math.max(parsed.nextIds?.food || 1, refreshedBuiltIn.length + customFoods.length + 2),
          },
        };
        writeStore(upgraded);
        return upgraded;
      }
    }
  } catch {
    // ignore storage errors
  }
  if (!memoryFallback) {
    memoryFallback = { ...createInitialStore(), version: 3 };
    writeStore(memoryFallback);
  }
  return memoryFallback;
}

function writeStore(store: WebStore): void {
  memoryFallback = store;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export async function getUserProfile(): Promise<UserProfile> {
  return readStore().profile;
}

export async function updateUserProfile(
  profile: Omit<UserProfile, 'id'>
): Promise<void> {
  const store = readStore();
  store.profile = {
    id: 1,
    ...profile,
    name: profile.name.trim() || 'Friend',
    diet_type: 'vegetarian',
  };
  writeStore(store);
}

export async function getFoodLibrary(search = ''): Promise<FoodItem[]> {
  const store = readStore();
  const q = search.trim().toLowerCase();
  const filtered = q
    ? store.foods.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q)
      )
    : store.foods;

  return [...filtered].sort((a, b) => {
    if (b.is_custom !== a.is_custom) return b.is_custom - a.is_custom;
    return a.name.localeCompare(b.name);
  });
}

export async function addCustomFood(
  food: Omit<FoodItem, 'id' | 'is_custom'>
): Promise<number> {
  const store = readStore();
  const id = store.nextIds.food++;
  store.foods.push({
    ...food,
    id,
    category: food.category || 'My Staples',
    is_custom: 1,
  });
  writeStore(store);
  return id;
}

export async function deleteCustomFood(id: number): Promise<void> {
  const store = readStore();
  store.foods = store.foods.filter((f) => !(f.id === id && f.is_custom === 1));
  writeStore(store);
}

export async function getMealLogsByDate(date: string): Promise<MealLog[]> {
  const store = readStore();
  return store.meals
    .filter((m) => m.date === date)
    .sort((a, b) => b.id - a.id);
}

export async function addMealLogs(
  items: {
    date: string;
    meal_type: MealType;
    name: string;
    quantity: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
    vitamin_a?: number;
    vitamin_c?: number;
    vitamin_d?: number;
    vitamin_b12?: number;
    iron?: number;
    calcium?: number;
    source: LogSource;
    note?: string;
  }[]
): Promise<void> {
  const store = readStore();
  const now = new Date().toISOString();
  for (const item of items) {
    store.meals.push({
      id: store.nextIds.meal++,
      date: item.date,
      meal_type: item.meal_type,
      name: item.name,
      quantity: item.quantity,
      calories: Math.round(item.calories),
      protein: Number((item.protein || 0).toFixed(1)),
      carbs: Number((item.carbs || 0).toFixed(1)),
      fat: Number((item.fat || 0).toFixed(1)),
      fiber: Number((item.fiber || 0).toFixed(1)),
      vitamin_a: Math.round(item.vitamin_a || 0),
      vitamin_c: Math.round(item.vitamin_c || 0),
      vitamin_d: Math.round(item.vitamin_d || 0),
      vitamin_b12: Math.round(item.vitamin_b12 || 0),
      iron: Math.round(item.iron || 0),
      calcium: Math.round(item.calcium || 0),
      source: item.source,
      note: item.note ?? null,
      created_at: now,
    });
  }
  writeStore(store);
}

export async function updateMealLog(
  id: number,
  updates: {
    meal_type: MealType;
    name: string;
    quantity: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
    vitamin_a?: number;
    vitamin_c?: number;
    vitamin_d?: number;
    vitamin_b12?: number;
    iron?: number;
    calcium?: number;
  }
): Promise<void> {
  const store = readStore();
  store.meals = store.meals.map((m) =>
    m.id === id
      ? {
          ...m,
          meal_type: updates.meal_type,
          name: updates.name,
          quantity: updates.quantity,
          calories: Math.round(updates.calories),
          protein: Number((updates.protein || 0).toFixed(1)),
          carbs: Number((updates.carbs || 0).toFixed(1)),
          fat: Number((updates.fat || 0).toFixed(1)),
          fiber: Number((updates.fiber ?? m.fiber ?? 0).toFixed(1)),
          vitamin_a: Math.round(updates.vitamin_a ?? m.vitamin_a ?? 0),
          vitamin_c: Math.round(updates.vitamin_c ?? m.vitamin_c ?? 0),
          vitamin_d: Math.round(updates.vitamin_d ?? m.vitamin_d ?? 0),
          vitamin_b12: Math.round(updates.vitamin_b12 ?? m.vitamin_b12 ?? 0),
          iron: Math.round(updates.iron ?? m.iron ?? 0),
          calcium: Math.round(updates.calcium ?? m.calcium ?? 0),
        }
      : m
  );
  writeStore(store);
}

export async function deleteMealLog(id: number): Promise<void> {
  const store = readStore();
  store.meals = store.meals.filter((m) => m.id !== id);
  writeStore(store);
}

export async function getDailyCalorieTotalsForDates(
  dates: string[]
): Promise<
  Record<string, { calories: number; protein: number; carbs: number; fat: number }>
> {
  const store = readStore();
  const dateSet = new Set(dates);
  const map: Record<
    string,
    { calories: number; protein: number; carbs: number; fat: number }
  > = {};

  for (const m of store.meals) {
    if (!dateSet.has(m.date)) continue;
    const prev = map[m.date] ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
    map[m.date] = {
      calories: Math.round(prev.calories + m.calories),
      protein: Number((prev.protein + m.protein).toFixed(1)),
      carbs: Number((prev.carbs + m.carbs).toFixed(1)),
      fat: Number((prev.fat + m.fat).toFixed(1)),
    };
  }
  return map;
}

export async function getDailySteps(date: string): Promise<DailyStepRecord> {
  const store = readStore();
  return (
    store.steps[date] ?? {
      date,
      steps: 0,
      sensor_steps: 0,
      manual_adjustment: 0,
      updated_at: new Date().toISOString(),
    }
  );
}

export async function saveSensorSteps(
  date: string,
  sensorSteps: number
): Promise<DailyStepRecord> {
  const store = readStore();
  const current = await getDailySteps(date);
  const nextSensor = Math.max(current.sensor_steps, Math.round(sensorSteps));
  const total = Math.max(0, nextSensor + current.manual_adjustment);
  const rec: DailyStepRecord = {
    date,
    steps: total,
    sensor_steps: nextSensor,
    manual_adjustment: current.manual_adjustment,
    updated_at: new Date().toISOString(),
  };
  store.steps[date] = rec;
  writeStore(store);
  return rec;
}

export async function adjustManualSteps(
  date: string,
  delta: number
): Promise<DailyStepRecord> {
  const store = readStore();
  const current = await getDailySteps(date);
  const nextManual = current.manual_adjustment + Math.round(delta);
  const total = Math.max(0, current.sensor_steps + nextManual);
  const clampedManual = total - current.sensor_steps;
  const rec: DailyStepRecord = {
    date,
    steps: total,
    sensor_steps: current.sensor_steps,
    manual_adjustment: clampedManual,
    updated_at: new Date().toISOString(),
  };
  store.steps[date] = rec;
  writeStore(store);
  return rec;
}

export async function getStepsForDates(
  dates: string[]
): Promise<Record<string, number>> {
  const store = readStore();
  const map: Record<string, number> = {};
  for (const d of dates) {
    if (store.steps[d]) map[d] = store.steps[d].steps;
  }
  return map;
}

export async function saveBodyLog(
  date: string,
  weightKg: number,
  heightCm: number,
  note?: string
): Promise<void> {
  const store = readStore();
  store.bodyLogs[date] = {
    date,
    weight_kg: weightKg,
    height_cm: heightCm,
    note: note ?? null,
    updated_at: new Date().toISOString(),
  };
  store.profile.weight_kg = weightKg;
  store.profile.height_cm = heightCm;
  writeStore(store);
}

export async function getBodyLogs(limit = 60): Promise<BodyLogRecord[]> {
  const store = readStore();
  return Object.values(store.bodyLogs)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

export async function getCoachMessages(): Promise<CoachMessage[]> {
  return readStore().messages.slice(-80);
}

export async function addCoachMessage(
  role: 'user' | 'assistant',
  content: string,
  provider?: string
): Promise<CoachMessage> {
  const store = readStore();
  const msg: CoachMessage = {
    id: store.nextIds.message++,
    role,
    content,
    provider: provider ?? null,
    created_at: new Date().toISOString(),
  };
  store.messages.push(msg);
  writeStore(store);
  return msg;
}

export async function clearCoachMessages(): Promise<void> {
  const store = readStore();
  store.messages = [];
  writeStore(store);
}

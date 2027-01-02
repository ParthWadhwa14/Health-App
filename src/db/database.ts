import * as SQLite from 'expo-sqlite';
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

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = initDatabase();
  }
  return dbPromise;
}

async function safeAlter(db: SQLite.SQLiteDatabase, sql: string) {
  try {
    await db.execAsync(sql);
  } catch {
    // column already exists
  }
}

async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('health_app.db');

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS user_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL DEFAULT 'Parth',
      age INTEGER NOT NULL DEFAULT 22,
      gender TEXT NOT NULL DEFAULT 'male',
      height_cm REAL NOT NULL DEFAULT 175,
      weight_kg REAL NOT NULL DEFAULT 75,
      target_weight_kg REAL NOT NULL DEFAULT 70,
      target_weeks INTEGER NOT NULL DEFAULT 12,
      activity_level TEXT NOT NULL DEFAULT 'light',
      step_goal INTEGER NOT NULL DEFAULT 8000,
      protein_pct INTEGER NOT NULL DEFAULT 30,
      carbs_pct INTEGER NOT NULL DEFAULT 45,
      fat_pct INTEGER NOT NULL DEFAULT 25,
      diet_type TEXT NOT NULL DEFAULT 'vegetarian'
    );

    CREATE TABLE IF NOT EXISTS food_library (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      serving TEXT NOT NULL,
      calories REAL NOT NULL,
      protein REAL NOT NULL,
      carbs REAL NOT NULL,
      fat REAL NOT NULL,
      fiber REAL NOT NULL DEFAULT 0,
      vitamin_a REAL NOT NULL DEFAULT 0,
      vitamin_c REAL NOT NULL DEFAULT 0,
      vitamin_d REAL NOT NULL DEFAULT 0,
      vitamin_b12 REAL NOT NULL DEFAULT 0,
      iron REAL NOT NULL DEFAULT 0,
      calcium REAL NOT NULL DEFAULT 0,
      category TEXT NOT NULL DEFAULT 'Custom',
      is_custom INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS meal_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      name TEXT NOT NULL,
      quantity TEXT NOT NULL,
      calories REAL NOT NULL,
      protein REAL NOT NULL,
      carbs REAL NOT NULL,
      fat REAL NOT NULL,
      fiber REAL NOT NULL DEFAULT 0,
      vitamin_a REAL NOT NULL DEFAULT 0,
      vitamin_c REAL NOT NULL DEFAULT 0,
      vitamin_d REAL NOT NULL DEFAULT 0,
      vitamin_b12 REAL NOT NULL DEFAULT 0,
      iron REAL NOT NULL DEFAULT 0,
      calcium REAL NOT NULL DEFAULT 0,
      source TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_steps (
      date TEXT PRIMARY KEY,
      steps INTEGER NOT NULL DEFAULT 0,
      sensor_steps INTEGER NOT NULL DEFAULT 0,
      manual_adjustment INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS body_logs (
      date TEXT PRIMARY KEY,
      weight_kg REAL NOT NULL,
      height_cm REAL NOT NULL,
      note TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coach_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      provider TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_meal_logs_date ON meal_logs(date);
  `);

  // Safe migrations for existing installs
  await safeAlter(db, `ALTER TABLE user_profile ADD COLUMN diet_type TEXT NOT NULL DEFAULT 'vegetarian'`);
  for (const col of ['fiber', 'vitamin_a', 'vitamin_c', 'vitamin_d', 'vitamin_b12', 'iron', 'calcium']) {
    await safeAlter(db, `ALTER TABLE food_library ADD COLUMN ${col} REAL NOT NULL DEFAULT 0`);
    await safeAlter(db, `ALTER TABLE meal_logs ADD COLUMN ${col} REAL NOT NULL DEFAULT 0`);
  }

  const existingProfile = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM user_profile WHERE id = 1'
  );
  if (!existingProfile) {
    await db.runAsync(
      `INSERT INTO user_profile (id, name, age, gender, height_cm, weight_kg, target_weight_kg, target_weeks, activity_level, step_goal, protein_pct, carbs_pct, fat_pct, diet_type)
       VALUES (1, 'Friend', 22, 'male', 175, 75, 70, 12, 'light', 8000, 30, 45, 25, 'vegetarian')`
    );
  }

  // Refresh built-in pure-veg food library to ICMR-NIN calibrated v3 values (preserves custom foods & meals)
  const verRow = await db.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version'
  );
  const builtInCount = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM food_library WHERE is_custom = 0'
  );
  if (!verRow || verRow.user_version < 3 || !builtInCount || builtInCount.count < 100) {
    await db.runAsync('DELETE FROM food_library WHERE is_custom = 0');
    for (const food of SEED_FOODS) {
      await db.runAsync(
        `INSERT INTO food_library (name, serving, calories, protein, carbs, fat, fiber, vitamin_a, vitamin_c, vitamin_d, vitamin_b12, iron, calcium, category, is_custom)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          food.name,
          food.serving,
          food.calories,
          food.protein,
          food.carbs,
          food.fat,
          food.fiber,
          food.vitamin_a,
          food.vitamin_c,
          food.vitamin_d,
          food.vitamin_b12,
          food.iron,
          food.calcium,
          food.category,
        ]
      );
    }
    await db.execAsync('PRAGMA user_version = 3');
  }

  return db;
}

export async function getUserProfile(): Promise<UserProfile> {
  const db = await getDb();
  const row = await db.getFirstAsync<UserProfile>(
    'SELECT * FROM user_profile WHERE id = 1'
  );
  if (!row) throw new Error('Default user profile missing');
  return { ...row, diet_type: 'vegetarian' };
}

export async function updateUserProfile(
  profile: Omit<UserProfile, 'id'>
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE user_profile
     SET name = ?, age = ?, gender = ?, height_cm = ?, weight_kg = ?,
         target_weight_kg = ?, target_weeks = ?, activity_level = ?,
         step_goal = ?, protein_pct = ?, carbs_pct = ?, fat_pct = ?, diet_type = 'vegetarian'
     WHERE id = 1`,
    [
      profile.name.trim() || 'Friend',
      profile.age,
      profile.gender,
      profile.height_cm,
      profile.weight_kg,
      profile.target_weight_kg,
      profile.target_weeks,
      profile.activity_level,
      profile.step_goal,
      profile.protein_pct,
      profile.carbs_pct,
      profile.fat_pct,
    ]
  );
}

export async function getFoodLibrary(search = ''): Promise<FoodItem[]> {
  const db = await getDb();
  const trimmed = search.trim();
  if (!trimmed) {
    return db.getAllAsync<FoodItem>(
      'SELECT * FROM food_library ORDER BY is_custom DESC, category ASC, name ASC'
    );
  }
  const pattern = `%${trimmed}%`;
  return db.getAllAsync<FoodItem>(
    'SELECT * FROM food_library WHERE name LIKE ? OR category LIKE ? ORDER BY is_custom DESC, name ASC',
    [pattern, pattern]
  );
}

export async function addCustomFood(
  food: Omit<FoodItem, 'id' | 'is_custom'>
): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    `INSERT INTO food_library (name, serving, calories, protein, carbs, fat, fiber, vitamin_a, vitamin_c, vitamin_d, vitamin_b12, iron, calcium, category, is_custom)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      food.name,
      food.serving,
      food.calories,
      food.protein,
      food.carbs,
      food.fat,
      food.fiber ?? 0,
      food.vitamin_a ?? 0,
      food.vitamin_c ?? 0,
      food.vitamin_d ?? 0,
      food.vitamin_b12 ?? 0,
      food.iron ?? 0,
      food.calcium ?? 0,
      food.category || 'My Staples',
    ]
  );
  return res.lastInsertRowId;
}

export async function deleteCustomFood(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM food_library WHERE id = ? AND is_custom = 1', [
    id,
  ]);
}

export async function getMealLogsByDate(date: string): Promise<MealLog[]> {
  const db = await getDb();
  return db.getAllAsync<MealLog>(
    'SELECT * FROM meal_logs WHERE date = ? ORDER BY id DESC',
    [date]
  );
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
  const db = await getDb();
  const now = new Date().toISOString();
  for (const item of items) {
    await db.runAsync(
      `INSERT INTO meal_logs (date, meal_type, name, quantity, calories, protein, carbs, fat, fiber, vitamin_a, vitamin_c, vitamin_d, vitamin_b12, iron, calcium, source, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.date,
        item.meal_type,
        item.name,
        item.quantity,
        Math.round(item.calories),
        Number((item.protein || 0).toFixed(1)),
        Number((item.carbs || 0).toFixed(1)),
        Number((item.fat || 0).toFixed(1)),
        Number((item.fiber || 0).toFixed(1)),
        Math.round(item.vitamin_a || 0),
        Math.round(item.vitamin_c || 0),
        Math.round(item.vitamin_d || 0),
        Math.round(item.vitamin_b12 || 0),
        Math.round(item.iron || 0),
        Math.round(item.calcium || 0),
        item.source,
        item.note ?? null,
        now,
      ]
    );
  }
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
  const db = await getDb();
  await db.runAsync(
    `UPDATE meal_logs
     SET meal_type = ?, name = ?, quantity = ?, calories = ?, protein = ?, carbs = ?, fat = ?,
         fiber = ?, vitamin_a = ?, vitamin_c = ?, vitamin_d = ?, vitamin_b12 = ?, iron = ?, calcium = ?
     WHERE id = ?`,
    [
      updates.meal_type,
      updates.name,
      updates.quantity,
      Math.round(updates.calories),
      Number((updates.protein || 0).toFixed(1)),
      Number((updates.carbs || 0).toFixed(1)),
      Number((updates.fat || 0).toFixed(1)),
      Number((updates.fiber || 0).toFixed(1)),
      Math.round(updates.vitamin_a || 0),
      Math.round(updates.vitamin_c || 0),
      Math.round(updates.vitamin_d || 0),
      Math.round(updates.vitamin_b12 || 0),
      Math.round(updates.iron || 0),
      Math.round(updates.calcium || 0),
      id,
    ]
  );
}

export async function deleteMealLog(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM meal_logs WHERE id = ?', [id]);
}

export async function getDailyCalorieTotalsForDates(
  dates: string[]
): Promise<
  Record<string, { calories: number; protein: number; carbs: number; fat: number }>
> {
  const db = await getDb();
  if (dates.length === 0) return {};
  const placeholders = dates.map(() => '?').join(',');
  const rows = await db.getAllAsync<{
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>(
    `SELECT date,
            COALESCE(SUM(calories), 0) as calories,
            COALESCE(SUM(protein), 0) as protein,
            COALESCE(SUM(carbs), 0) as carbs,
            COALESCE(SUM(fat), 0) as fat
     FROM meal_logs
     WHERE date IN (${placeholders})
     GROUP BY date`,
    dates
  );
  const map: Record<
    string,
    { calories: number; protein: number; carbs: number; fat: number }
  > = {};
  for (const r of rows) {
    map[r.date] = {
      calories: Math.round(r.calories),
      protein: Number(r.protein.toFixed(1)),
      carbs: Number(r.carbs.toFixed(1)),
      fat: Number(r.fat.toFixed(1)),
    };
  }
  return map;
}

export async function getDailySteps(date: string): Promise<DailyStepRecord> {
  const db = await getDb();
  const row = await db.getFirstAsync<DailyStepRecord>(
    'SELECT * FROM daily_steps WHERE date = ?',
    [date]
  );
  if (row) return row;
  return {
    date,
    steps: 0,
    sensor_steps: 0,
    manual_adjustment: 0,
    updated_at: new Date().toISOString(),
  };
}

export async function saveSensorSteps(
  date: string,
  sensorSteps: number
): Promise<DailyStepRecord> {
  const db = await getDb();
  const current = await getDailySteps(date);
  const nextSensor = Math.max(current.sensor_steps, Math.round(sensorSteps));
  const total = Math.max(0, nextSensor + current.manual_adjustment);
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO daily_steps (date, steps, sensor_steps, manual_adjustment, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       steps = excluded.steps,
       sensor_steps = excluded.sensor_steps,
       updated_at = excluded.updated_at`,
    [date, total, nextSensor, current.manual_adjustment, now]
  );

  return {
    date,
    steps: total,
    sensor_steps: nextSensor,
    manual_adjustment: current.manual_adjustment,
    updated_at: now,
  };
}

export async function adjustManualSteps(
  date: string,
  delta: number
): Promise<DailyStepRecord> {
  const db = await getDb();
  const current = await getDailySteps(date);
  const nextManual = current.manual_adjustment + Math.round(delta);
  const total = Math.max(0, current.sensor_steps + nextManual);
  const clampedManual = total - current.sensor_steps;
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO daily_steps (date, steps, sensor_steps, manual_adjustment, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       steps = excluded.steps,
       manual_adjustment = excluded.manual_adjustment,
       updated_at = excluded.updated_at`,
    [date, total, current.sensor_steps, clampedManual, now]
  );

  return {
    date,
    steps: total,
    sensor_steps: current.sensor_steps,
    manual_adjustment: clampedManual,
    updated_at: now,
  };
}

export async function getStepsForDates(
  dates: string[]
): Promise<Record<string, number>> {
  const db = await getDb();
  if (dates.length === 0) return {};
  const placeholders = dates.map(() => '?').join(',');
  const rows = await db.getAllAsync<{ date: string; steps: number }>(
    `SELECT date, steps FROM daily_steps WHERE date IN (${placeholders})`,
    dates
  );
  const map: Record<string, number> = {};
  for (const r of rows) {
    map[r.date] = r.steps;
  }
  return map;
}

// --- Body Logs (Weight & Height Monitoring) ---
export async function saveBodyLog(
  date: string,
  weightKg: number,
  heightCm: number,
  note?: string
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO body_logs (date, weight_kg, height_cm, note, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       weight_kg = excluded.weight_kg,
       height_cm = excluded.height_cm,
       note = excluded.note,
       updated_at = excluded.updated_at`,
    [date, weightKg, heightCm, note ?? null, now]
  );
  // Also sync latest weight/height into user_profile so BMR/TDEE recalculates automatically
  await db.runAsync(
    'UPDATE user_profile SET weight_kg = ?, height_cm = ? WHERE id = 1',
    [weightKg, heightCm]
  );
}

export async function getBodyLogs(limit = 60): Promise<BodyLogRecord[]> {
  const db = await getDb();
  return db.getAllAsync<BodyLogRecord>(
    'SELECT * FROM body_logs ORDER BY date DESC LIMIT ?',
    [limit]
  );
}

export async function getCoachMessages(): Promise<CoachMessage[]> {
  const db = await getDb();
  return db.getAllAsync<CoachMessage>(
    'SELECT * FROM coach_messages ORDER BY id ASC LIMIT 80'
  );
}

export async function addCoachMessage(
  role: 'user' | 'assistant',
  content: string,
  provider?: string
): Promise<CoachMessage> {
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.runAsync(
    `INSERT INTO coach_messages (role, content, provider, created_at)
     VALUES (?, ?, ?, ?)`,
    [role, content, provider ?? null, now]
  );
  return {
    id: res.lastInsertRowId,
    role,
    content,
    provider: provider ?? null,
    created_at: now,
  };
}

export async function clearCoachMessages(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM coach_messages');
}

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import { Pedometer } from 'expo-sensors';
import { syncStepsFromHealthConnect } from '../services/healthConnectSteps';
import {
  addMealLogs,
  adjustManualSteps,
  deleteMealLog,
  getBodyLogs,
  getDailyCalorieTotalsForDates,
  getDailySteps,
  getMealLogsByDate,
  getStepsForDates,
  getUserProfile,
  saveBodyLog,
  saveSensorSteps,
  updateMealLog,
  updateUserProfile,
} from '../db/database';
import {
  BodyLogRecord,
  DailyContextSummary,
  DailyNutritionPlan,
  DailyStepRecord,
  LogSource,
  MealLog,
  MealType,
  NutrientAlert,
  NutritionTotals,
  UserProfile,
} from '../types';
import {
  calculateNutritionPlan,
  computeNutrientAlerts,
  getLastNDates,
  getTodayDateString,
  sumMeals,
} from '../utils/nutritionMath';

interface WeeklyDayPoint {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  steps: number;
}

interface HealthContextValue {
  loading: boolean;
  today: string;
  profile: UserProfile | null;
  plan: DailyNutritionPlan | null;
  stepRecord: DailyStepRecord;
  pedometerAvailable: boolean;
  healthConnectConnected: boolean;
  stepSyncStatus: string;
  meals: MealLog[];
  totals: NutritionTotals;
  alerts: NutrientAlert[];
  weeklyData: WeeklyDayPoint[];
  bodyLogs: BodyLogRecord[];
  refreshAll: () => Promise<void>;
  syncGoogleFitSteps: (requestPermission?: boolean) => Promise<void>;
  saveProfile: (next: Omit<UserProfile, 'id'>) => Promise<void>;
  logMeals: (
    items: {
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
  ) => Promise<void>;
  editMeal: (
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
  ) => Promise<void>;
  removeMeal: (id: number) => Promise<void>;
  addManualSteps: (delta: number) => Promise<void>;
  logBodyMetrics: (weightKg: number, heightCm: number, note?: string, date?: string) => Promise<void>;
  getDailyContext: () => DailyContextSummary | null;
}

const HealthContext = createContext<HealthContextValue | null>(null);

export const HealthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const today = getTodayDateString();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [meals, setMeals] = useState<MealLog[]>([]);
  const [bodyLogs, setBodyLogs] = useState<BodyLogRecord[]>([]);
  const [stepRecord, setStepRecord] = useState<DailyStepRecord>({
    date: today,
    steps: 0,
    sensor_steps: 0,
    manual_adjustment: 0,
    updated_at: new Date().toISOString(),
  });
  const [pedometerAvailable, setPedometerAvailable] = useState(false);
  const [healthConnectConnected, setHealthConnectConnected] = useState(false);
  const [stepSyncStatus, setStepSyncStatus] = useState(
    Platform.OS === 'android'
      ? 'Tap Sync Google Fit for 24/7 background steps'
      : 'Preview mode — auto-syncs with Google Fit on Android APK'
  );
  const [weeklyData, setWeeklyData] = useState<WeeklyDayPoint[]>([]);
  const sensorBaseRef = useRef<number>(0);

  const refreshAll = useCallback(async () => {
    const currentDate = getTodayDateString();
    const last7 = getLastNDates(7);

    const [prof, todayMeals, todaySteps, weekMeals, weekSteps, bLogs] =
      await Promise.all([
        getUserProfile(),
        getMealLogsByDate(currentDate),
        getDailySteps(currentDate),
        getDailyCalorieTotalsForDates(last7),
        getStepsForDates(last7),
        getBodyLogs(60),
      ]);

    setProfile(prof);
    setMeals(todayMeals);
    setStepRecord(todaySteps);
    setBodyLogs(bLogs);
    sensorBaseRef.current = todaySteps.sensor_steps;

    setWeeklyData(
      last7.map((d) => ({
        date: d,
        calories: weekMeals[d]?.calories ?? 0,
        protein: weekMeals[d]?.protein ?? 0,
        carbs: weekMeals[d]?.carbs ?? 0,
        fat: weekMeals[d]?.fat ?? 0,
        steps: weekSteps[d] ?? 0,
      }))
    );
    setLoading(false);
  }, []);

  const syncGoogleFitSteps = useCallback(
    async (requestPermission = false) => {
      if (Platform.OS !== 'android') return;
      const res = await syncStepsFromHealthConnect(requestPermission);
      setHealthConnectConnected(res.connected);
      setStepSyncStatus(res.statusMessage);
      if (res.connected) {
        const entries = Object.entries(res.dailyMap);
        for (const [dateStr, stepsCount] of entries) {
          if (stepsCount > 0) {
            await saveSensorSteps(dateStr, stepsCount);
          }
        }
        await refreshAll();
      }
    },
    [refreshAll]
  );

  useEffect(() => {
    refreshAll().then(() => {
      if (Platform.OS === 'android') {
        syncGoogleFitSteps(false);
      }
    });
  }, [refreshAll, syncGoogleFitSteps]);

  // Re-sync 24/7 Google Fit / Health Connect steps every time app returns to foreground!
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncGoogleFitSteps(false);
      }
    });
    return () => sub.remove();
  }, [syncGoogleFitSteps]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let subscription: { remove: () => void } | null = null;
    let active = true;

    const startPedometer = async () => {
      try {
        const available = await Pedometer.isAvailableAsync();
        if (!active) return;
        setPedometerAvailable(available);
        if (!available) return;

        const perm = await Pedometer.requestPermissionsAsync();
        if (!perm.granted || !active) return;

        const currentDate = getTodayDateString();
        if (Platform.OS === 'ios') {
          const startOfDay = new Date();
          startOfDay.setHours(0, 0, 0, 0);
          try {
            const past = await Pedometer.getStepCountAsync(startOfDay, new Date());
            if (past && active) {
              const updated = await saveSensorSteps(currentDate, past.steps);
              sensorBaseRef.current = updated.sensor_steps;
              setStepRecord(updated);
            }
          } catch {
            // fallback to live watcher only
          }
        }

        const baseAtSubscribe = sensorBaseRef.current;
        subscription = Pedometer.watchStepCount(async (result) => {
          if (!active) return;
          const totalSensor = baseAtSubscribe + result.steps;
          const updated = await saveSensorSteps(
            getTodayDateString(),
            totalSensor
          );
          setStepRecord(updated);
        });
      } catch {
        setPedometerAvailable(false);
      }
    };

    startPedometer();
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);

  const totals = useMemo(() => sumMeals(meals), [meals]);

  const plan = useMemo(() => {
    if (!profile) return null;
    return calculateNutritionPlan(profile, stepRecord.steps);
  }, [profile, stepRecord.steps]);

  const alerts = useMemo(() => {
    if (!plan) return [];
    return computeNutrientAlerts(totals, plan, meals.length);
  }, [totals, plan, meals.length]);

  const saveProfile = useCallback(
    async (next: Omit<UserProfile, 'id'>) => {
      await updateUserProfile(next);
      await refreshAll();
    },
    [refreshAll]
  );

  const logMeals = useCallback(
    async (
      items: {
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
    ) => {
      const date = getTodayDateString();
      await addMealLogs(items.map((it) => ({ ...it, date })));
      await refreshAll();
    },
    [refreshAll]
  );

  const editMeal = useCallback(
    async (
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
    ) => {
      await updateMealLog(id, updates);
      await refreshAll();
    },
    [refreshAll]
  );

  const removeMeal = useCallback(
    async (id: number) => {
      await deleteMealLog(id);
      await refreshAll();
    },
    [refreshAll]
  );

  const addManualSteps = useCallback(
    async (delta: number) => {
      const updated = await adjustManualSteps(getTodayDateString(), delta);
      setStepRecord(updated);
      await refreshAll();
    },
    [refreshAll]
  );

  const logBodyMetrics = useCallback(
    async (weightKg: number, heightCm: number, note?: string, date?: string) => {
      await saveBodyLog(date ?? getTodayDateString(), weightKg, heightCm, note);
      await refreshAll();
    },
    [refreshAll]
  );

  const getDailyContext = useCallback((): DailyContextSummary | null => {
    if (!profile || !plan) return null;
    return {
      date: getTodayDateString(),
      profile,
      plan,
      steps: stepRecord.steps,
      totals,
      alerts,
      meals,
      weeklySummary: weeklyData.map((d) => ({
        date: d.date,
        calories: d.calories,
        protein: d.protein,
        steps: d.steps,
      })),
      recentWeights: bodyLogs,
    };
  }, [profile, plan, stepRecord.steps, totals, alerts, meals, weeklyData, bodyLogs]);

  const value: HealthContextValue = {
    loading,
    today,
    profile,
    plan,
    stepRecord,
    pedometerAvailable,
    healthConnectConnected,
    stepSyncStatus,
    meals,
    totals,
    alerts,
    weeklyData,
    bodyLogs,
    refreshAll,
    syncGoogleFitSteps,
    saveProfile,
    logMeals,
    editMeal,
    removeMeal,
    addManualSteps,
    logBodyMetrics,
    getDailyContext,
  };

  return (
    <HealthContext.Provider value={value}>{children}</HealthContext.Provider>
  );
};

export function useHealth(): HealthContextValue {
  const ctx = useContext(HealthContext);
  if (!ctx) throw new Error('useHealth must be used inside HealthProvider');
  return ctx;
}

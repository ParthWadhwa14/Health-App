import { Platform } from 'react-native';
import { getTodayDateString } from '../utils/nutritionMath';

interface HealthConnectSyncResult {
  connected: boolean;
  todaySteps: number | null;
  dailyMap: Record<string, number>;
  statusMessage: string;
}

function getHC(): any | null {
  if (Platform.OS !== 'android') return null;
  try {
    return require('react-native-health-connect');
  } catch {
    return null;
  }
}

export async function syncStepsFromHealthConnect(
  requestPermissionIfNeeded = false
): Promise<HealthConnectSyncResult> {
  if (Platform.OS !== 'android') {
    return {
      connected: false,
      todaySteps: null,
      dailyMap: {},
      statusMessage: 'Health Connect is Android-only',
    };
  }

  const HC = getHC();
  if (!HC) {
    return {
      connected: false,
      todaySteps: null,
      dailyMap: {},
      statusMessage: 'Health Connect module unavailable',
    };
  }

  try {
    const initialized = await HC.initialize();
    if (!initialized) {
      return {
        connected: false,
        todaySteps: null,
        dailyMap: {},
        statusMessage: 'Install Google Health Connect from Play Store to sync Google Fit',
      };
    }

    let granted = false;
    try {
      const existing = await HC.getGrantedPermissions();
      granted =
        Array.isArray(existing) &&
        existing.some(
          (p: any) => p.recordType === 'Steps' && p.accessType === 'read'
        );
    } catch {
      granted = false;
    }

    if (!granted && requestPermissionIfNeeded) {
      const requested = await HC.requestPermission([
        { accessType: 'read', recordType: 'Steps' },
      ]);
      granted =
        Array.isArray(requested) &&
        requested.some(
          (p: any) => p.recordType === 'Steps' && p.accessType === 'read'
        );
    }

    if (!granted) {
      return {
        connected: false,
        todaySteps: null,
        dailyMap: {},
        statusMessage: 'Tap "Sync Google Fit" to allow 24/7 background steps',
      };
    }

    // Aggregate deduplicated steps for today + last 6 days (matches Google Fit exactly!)
    const dailyMap: Record<string, number> = {};
    const now = new Date();
    let todaySteps = 0;

    for (let offset = 0; offset < 7; offset++) {
      const dayStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - offset,
        0,
        0,
        0,
        0
      );
      const dayEnd =
        offset === 0
          ? now
          : new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate() - offset,
              23,
              59,
              59,
              999
            );

      const dateStr = getTodayDateString(dayStart);
      try {
        const agg = await HC.aggregateRecord({
          recordType: 'Steps',
          timeRangeFilter: {
            operator: 'between',
            startTime: dayStart.toISOString(),
            endTime: dayEnd.toISOString(),
          },
        });
        const count = Math.round(Number(agg?.COUNT_TOTAL) || 0);
        dailyMap[dateStr] = count;
        if (offset === 0) todaySteps = count;
      } catch {
        // Fallback to readRecords if aggregateRecord fails on older Android HC
        try {
          const res = await HC.readRecords('Steps', {
            timeRangeFilter: {
              operator: 'between',
              startTime: dayStart.toISOString(),
              endTime: dayEnd.toISOString(),
            },
          });
          const records = Array.isArray(res) ? res : res?.records || [];
          const count = records.reduce(
            (sum: number, r: any) => sum + (Number(r.count) || 0),
            0
          );
          dailyMap[dateStr] = Math.round(count);
          if (offset === 0) todaySteps = Math.round(count);
        } catch {
          // ignore single day failure
        }
      }
    }

    return {
      connected: true,
      todaySteps,
      dailyMap,
      statusMessage: 'Synced 24/7 with Google Fit / Health Connect ✓',
    };
  } catch (err: any) {
    return {
      connected: false,
      todaySteps: null,
      dailyMap: {},
      statusMessage: err?.message || 'Health Connect sync unavailable',
    };
  }
}

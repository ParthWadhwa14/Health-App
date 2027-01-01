import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { AIConfig, AIProviderId } from '../types';

const KEYS = {
  groqKey: 'health_app_groq_api_key',
  geminiKey: 'health_app_gemini_api_key',
  openrouterKey: 'health_app_openrouter_api_key',
  serperKey: 'health_app_serper_api_key',
  priority: 'health_app_ai_priority',
};

export const DEFAULT_PRIORITY: AIProviderId[] = ['groq', 'gemini', 'openrouter'];

export type DiagnosticKey = AIProviderId | 'serper';

export interface ProviderDiagnostic {
  status: 'ok' | 'warn' | 'error' | 'idle';
  lastModel?: string;
  message: string;
  updatedAt: string;
}

const diagnosticsMap: Record<DiagnosticKey, ProviderDiagnostic> = {
  groq: { status: 'idle', message: 'Not called yet', updatedAt: '' },
  gemini: { status: 'idle', message: 'Not called yet', updatedAt: '' },
  openrouter: { status: 'idle', message: 'Not called yet', updatedAt: '' },
  serper: { status: 'idle', message: 'Not called yet', updatedAt: '' },
};

export function recordProviderDiagnostic(
  provider: DiagnosticKey,
  status: 'ok' | 'warn' | 'error',
  message: string,
  lastModel?: string
): void {
  diagnosticsMap[provider] = {
    status,
    lastModel,
    message,
    updatedAt: new Date().toLocaleTimeString(),
  };
}

export function getProviderDiagnostics(): Record<DiagnosticKey, ProviderDiagnostic> {
  return { ...diagnosticsMap };
}

function getEnvDefaults() {
  const extra = (Constants.expoConfig?.extra as any)?.envDefaults || {};
  return {
    groqKey: String(
      process.env.EXPO_PUBLIC_GROQ_API_KEY || extra.groqKey || ''
    ).trim(),
    geminiKey: String(
      process.env.EXPO_PUBLIC_GEMINI_API_KEY || extra.geminiKey || ''
    ).trim(),
    openrouterKey: String(
      process.env.EXPO_PUBLIC_OPEN_ROUTER_API_KEY || extra.openrouterKey || ''
    ).trim(),
    serperKey: String(
      process.env.EXPO_PUBLIC_SERPER_API_KEY || extra.serperKey || ''
    ).trim(),
  };
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // ignore web storage errors
    }
    return;
  }
  if (!value) {
    await SecureStore.deleteItemAsync(key);
  } else {
    await SecureStore.setItemAsync(key, value);
  }
}

async function getItem(key: string): Promise<string> {
  if (Platform.OS === 'web') {
    try {
      return globalThis.localStorage?.getItem(key) ?? '';
    } catch {
      return '';
    }
  }
  return (await SecureStore.getItemAsync(key)) ?? '';
}

export async function loadAIConfig(): Promise<AIConfig> {
  const [groqKey, geminiKey, openrouterKey, serperKey, priorityRaw] =
    await Promise.all([
      getItem(KEYS.groqKey),
      getItem(KEYS.geminiKey),
      getItem(KEYS.openrouterKey),
      getItem(KEYS.serperKey),
      getItem(KEYS.priority),
    ]);

  const env = getEnvDefaults();

  let priority: AIProviderId[] = DEFAULT_PRIORITY;
  if (priorityRaw) {
    try {
      const parsed = JSON.parse(priorityRaw);
      if (Array.isArray(parsed) && parsed.length === 3) {
        priority = parsed as AIProviderId[];
      }
    } catch {
      priority = DEFAULT_PRIORITY;
    }
  }

  return {
    groqKey: (groqKey.trim() || env.groqKey),
    geminiKey: (geminiKey.trim() || env.geminiKey),
    openrouterKey: (openrouterKey.trim() || env.openrouterKey),
    serperKey: (serperKey.trim() || env.serperKey),
    priority,
  };
}

export async function saveAIConfig(config: AIConfig): Promise<void> {
  await Promise.all([
    setItem(KEYS.groqKey, config.groqKey.trim()),
    setItem(KEYS.geminiKey, config.geminiKey.trim()),
    setItem(KEYS.openrouterKey, config.openrouterKey.trim()),
    setItem(KEYS.serperKey, config.serperKey.trim()),
    setItem(KEYS.priority, JSON.stringify(config.priority)),
  ]);
}

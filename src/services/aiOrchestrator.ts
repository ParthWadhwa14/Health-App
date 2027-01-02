import { Platform } from 'react-native';
import {
  AIConfig,
  AIProviderId,
  CoachMessage,
  DailyContextSummary,
  FoodItem,
  ParsedFoodDraft,
} from '../types';
import { loadAIConfig, recordProviderDiagnostic } from './aiConfig';
import {
  buildFitnessCoachMasterPrompt,
  FOOD_TEXT_MASTER_PROMPT,
  FOOD_VISION_MASTER_PROMPT,
} from './masterPrompts';
import { parseFoodTextLocally } from '../utils/localFoodParser';

export const PROVIDER_META: Record<
  AIProviderId,
  { label: string; subtitle: string; signupUrl: string }
> = {
  groq: {
    label: 'Groq',
    subtitle: 'Ultra-fast cascade (GPT-OSS 120B, Qwen 3.8 27B, GPT-OSS 20B)',
    signupUrl: 'console.groq.com/keys',
  },
  gemini: {
    label: 'Google Gemini',
    subtitle: 'Best food-photo vision & high free quota (Gemini 2.5 & 2.0 Flash)',
    signupUrl: 'aistudio.google.com/apikey',
  },
  openrouter: {
    label: 'OpenRouter',
    subtitle: 'Auto-routed free model pool (openrouter/free, Gemma 4, Nemotron VL)',
    signupUrl: 'openrouter.ai/keys',
  },
};

interface ModelCandidate {
  provider: AIProviderId;
  model: string;
  label: string;
  timeoutMs: number;
}

// Interleaved best-to-fallback model waterfall (live 2027 Groq + Gemini + OpenRouter models)
const TEXT_MODEL_WATERFALL: ModelCandidate[] = [
  { provider: 'groq', model: 'openai/gpt-oss-120b', label: 'Groq GPT-OSS 120B', timeoutMs: 12000 },
  { provider: 'gemini', model: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', timeoutMs: 15000 },
  { provider: 'groq', model: 'qwen/qwen3.8-27b', label: 'Groq Qwen 3.8 27B', timeoutMs: 12000 },
  { provider: 'openrouter', model: 'openrouter/free', label: 'OpenRouter Free Auto', timeoutMs: 16000 },
  { provider: 'groq', model: 'openai/gpt-oss-20b', label: 'Groq GPT-OSS 20B', timeoutMs: 10000 },
  { provider: 'openrouter', model: 'google/gemma-4-31b-it:free', label: 'OpenRouter Gemma 4 31B', timeoutMs: 16000 },
  { provider: 'gemini', model: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', timeoutMs: 14000 },
  { provider: 'openrouter', model: 'google/gemma-4-26b-a4b-it:free', label: 'OpenRouter Gemma 4 26B', timeoutMs: 16000 },
];

const VISION_MODEL_WATERFALL: ModelCandidate[] = [
  { provider: 'gemini', model: 'gemini-2.5-flash', label: 'Gemini 2.5 Vision', timeoutMs: 22000 },
  { provider: 'openrouter', model: 'nvidia/nemotron-3.5-super-vl:free', label: 'OpenRouter Nemotron VL', timeoutMs: 22000 },
  { provider: 'gemini', model: 'gemini-2.0-flash', label: 'Gemini 2.0 Vision', timeoutMs: 18000 },
  { provider: 'openrouter', model: 'google/gemma-4-31b-it:free', label: 'OpenRouter Gemma 4 Vision', timeoutMs: 20000 },
];

// Track temporary per-model cooldowns (60s on 429)
const modelCooldownUntil: Record<string, number> = {};

function getKeyForProvider(config: AIConfig, id: AIProviderId): string {
  if (id === 'groq') return config.groqKey;
  if (id === 'gemini') return config.geminiKey;
  return config.openrouterKey;
}

function getOrderedCandidates(
  config: AIConfig,
  waterfall: ModelCandidate[]
): ModelCandidate[] {
  const now = Date.now();
  const available = waterfall.filter(
    (c) => getKeyForProvider(config, c.provider).length > 0
  );

  const topProvider = config.priority[0];
  return [...available].sort((a, b) => {
    const aCooling = (modelCooldownUntil[`${a.provider}:${a.model}`] ?? 0) > now ? 1 : 0;
    const bCooling = (modelCooldownUntil[`${b.provider}:${b.model}`] ?? 0) > now ? 1 : 0;
    if (aCooling !== bCooling) return aCooling - bCooling;
    if (a.provider === topProvider && b.provider !== topProvider) return -0.5;
    return 0;
  });
}

function xhrRequest(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<{ ok: boolean; status: number; text: () => Promise<string>; json: () => Promise<any> }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open((options.method || 'GET').toUpperCase(), url, true);
    xhr.timeout = timeoutMs;
    const headers = (options.headers || {}) as Record<string, string>;
    for (const [k, v] of Object.entries(headers)) {
      xhr.setRequestHeader(k, v);
    }
    xhr.onload = () => {
      const raw = xhr.responseText || '';
      resolve({
        ok: xhr.status >= 200 && xhr.status < 300,
        status: xhr.status,
        text: async () => raw,
        json: async () => JSON.parse(raw),
      });
    };
    xhr.onerror = () =>
      reject(new Error('Network error — check internet connection'));
    xhr.ontimeout = () =>
      reject(new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s`));
    xhr.send((options.body as any) ?? null);
  });
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<{ ok: boolean; status: number; text: () => Promise<string>; json: () => Promise<any> }> {
  const effectiveTimeout = Math.max(timeoutMs, 20000);
  // On Android/iOS, use battle-tested XMLHttpRequest (OkHttp) to avoid Expo SDK 58 expo/fetch AbortController cancel bug
  if (Platform.OS !== 'web') {
    return xhrRequest(url, options, effectiveTimeout);
  }
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(
      () => reject(new Error(`Timed out after ${Math.round(effectiveTimeout / 1000)}s`)),
      effectiveTimeout
    )
  );
  return Promise.race([fetch(url, options), timeoutPromise]);
}

// --- Serper.dev Web Search Tool (Agentic Grounding) ---
export async function searchSerper(
  query: string,
  apiKey?: string
): Promise<string> {
  const key = (apiKey ?? (await loadAIConfig()).serperKey).trim();
  if (!key) return '';

  try {
    const res = await fetchWithTimeout(
      'https://google.serper.dev/search',
      {
        method: 'POST',
        headers: {
          'X-API-KEY': key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ q: query, num: 4 }),
      },
      9000
    );
    if (!res.ok) {
      recordProviderDiagnostic('serper', 'error', `HTTP ${res.status} — check Serper key`);
      return '';
    }
    const data = await res.json();
    const snippets: string[] = [];
    if (data?.answerBox?.answer) snippets.push(`Answer: ${data.answerBox.answer}`);
    if (data?.answerBox?.snippet) snippets.push(data.answerBox.snippet);
    if (Array.isArray(data?.organic)) {
      for (const item of data.organic.slice(0, 3)) {
        if (item.snippet) snippets.push(`${item.title}: ${item.snippet}`);
      }
    }
    recordProviderDiagnostic('serper', 'ok', 'Connected & returning live search results');
    return snippets.join('\n');
  } catch (err: any) {
    recordProviderDiagnostic('serper', 'warn', err?.message || 'Timeout / network issue');
    return '';
  }
}

/**
 * Atwater Energy Balance & Sanity Guard:
 * Ensures calories match 4*P + 4*C + 9*F and catches LLM hallucinations.
 */
function parseAndValidateFoodJson(raw: string): {
  items: ParsedFoodDraft[];
  reasoning: string;
} {
  const cleaned = raw
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace !== -1
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

  const parsed = JSON.parse(jsonSlice);
  const reasoning = typeof parsed?.reasoning === 'string' ? parsed.reasoning.trim() : '';
  const arr = Array.isArray(parsed) ? parsed : parsed?.items;
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error('Invalid or empty items array');
  }

  const drafts: ParsedFoodDraft[] = arr
    .map((item: any) => {
      const servings = Math.max(0.25, Number(item.servings) || 1);
      const protein = Math.max(0, Number((Number(item.protein) || 0).toFixed(1)));
      const carbs = Math.max(0, Number((Number(item.carbs) || 0).toFixed(1)));
      const fat = Math.max(0, Number((Number(item.fat) || 0).toFixed(1)));

      // Atwater sanity check: 4*P + 4*C + 9*F
      const atwaterKcal = Math.round(protein * 4 + carbs * 4 + fat * 9);
      let calories = Math.max(0, Math.round(Number(item.calories) || 0));
      if (atwaterKcal > 15 && (calories === 0 || Math.abs(calories - atwaterKcal) / atwaterKcal > 0.25)) {
        calories = atwaterKcal;
      }

      return {
        name: String(item.name || '').trim(),
        quantity: String(item.quantity || '1 serving').trim(),
        servings,
        baseCalories: Number((calories / servings).toFixed(1)),
        baseProtein: Number((protein / servings).toFixed(2)),
        baseCarbs: Number((carbs / servings).toFixed(2)),
        baseFat: Number((fat / servings).toFixed(2)),
        calories,
        protein,
        carbs,
        fat,
        fiber: Math.max(0, Number((Number(item.fiber) || 0).toFixed(1))),
        vitamin_a: Math.min(200, Math.max(0, Math.round(Number(item.vitamin_a) || 0))),
        vitamin_c: Math.min(300, Math.max(0, Math.round(Number(item.vitamin_c) || 0))),
        vitamin_d: Math.min(200, Math.max(0, Math.round(Number(item.vitamin_d) || 0))),
        vitamin_b12: Math.min(200, Math.max(0, Math.round(Number(item.vitamin_b12) || 0))),
        iron: Math.min(200, Math.max(0, Math.round(Number(item.iron) || 0))),
        calcium: Math.min(200, Math.max(0, Math.round(Number(item.calcium) || 0))),
      };
    })
    .filter((d) => d.name.length > 0 && d.calories > 0);

  if (drafts.length === 0) {
    throw new Error('Model returned zero valid food items');
  }
  return { items: drafts, reasoning };
}

// --- Low-level provider calls ---
async function callOpenAICompatible(params: {
  provider: 'groq' | 'openrouter';
  apiKey: string;
  model: string;
  messages: any[];
  timeoutMs: number;
  temperature?: number;
}): Promise<string> {
  const url =
    params.provider === 'groq'
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : 'https://openrouter.ai/api/v1/chat/completions';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.apiKey}`,
  };
  if (params.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://parthwadhwa14.github.io/Health-App/';
    headers['X-Title'] = 'Health App';
  }

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: params.model,
        messages: params.messages,
        temperature: params.temperature ?? 0.2,
      }),
    },
    params.timeoutMs
  );

  if (res.status === 429) {
    modelCooldownUntil[`${params.provider}:${params.model}`] = Date.now() + 60_000;
    throw new Error('429 rate limited');
  }
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 90)}` : ''}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text || typeof text !== 'string' || text.trim().length < 2) {
    throw new Error('Empty response');
  }
  return text;
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemPrompt?: string;
  parts: any[];
  timeoutMs: number;
  temperature?: number;
}): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${params.model}:generateContent?key=${encodeURIComponent(
    params.apiKey
  )}`;

  const body: any = {
    contents: [{ role: 'user', parts: params.parts }],
    generationConfig: {
      temperature: params.temperature ?? 0.2,
    },
  };
  if (params.systemPrompt) {
    body.systemInstruction = { parts: [{ text: params.systemPrompt }] };
  }

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    params.timeoutMs
  );

  if (res.status === 429) {
    modelCooldownUntil[`gemini:${params.model}`] = Date.now() + 60_000;
    throw new Error('429 rate limited');
  }
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 90)}` : ''}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p: any) => p.text || '')
    .join('')
    .trim();
  if (!text || text.length < 2) {
    throw new Error('Empty response');
  }
  return text;
}

/**
 * Silent multi-model waterfall runner.
 * Never shows intermediate/bad responses on frontend — automatically cascades on timeout, HTTP error, or bad JSON.
 */
async function runModelWaterfall<T>(
  waterfall: ModelCandidate[],
  executor: (candidate: ModelCandidate, apiKey: string) => Promise<T>
): Promise<{ result: T; label: string; usedFallback: boolean }> {
  const config = await loadAIConfig();
  const candidates = getOrderedCandidates(config, waterfall);

  if (candidates.length === 0) {
    throw new Error('NO_API_KEYS');
  }

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const apiKey = getKeyForProvider(config, candidate.provider);
    try {
      const result = await executor(candidate, apiKey);
      recordProviderDiagnostic(
        candidate.provider,
        'ok',
        `Working (${candidate.label})`,
        candidate.model
      );
      return {
        result,
        label: candidate.label,
        usedFallback: i > 0,
      };
    } catch (err: any) {
      const msg = String(err?.message || 'Request failed');
      recordProviderDiagnostic(
        candidate.provider,
        msg.includes('429') ? 'warn' : 'error',
        `${candidate.label}: ${msg}`,
        candidate.model
      );
      continue;
    }
  }

  throw new Error('ALL_MODELS_FAILED');
}

// --- Public Agentic Capabilities ---

export async function analyzeFoodText(
  description: string,
  localCatalog: FoodItem[] = []
): Promise<{
  items: ParsedFoodDraft[];
  reasoning: string;
  providerLabel: string;
  usedFallback: boolean;
  usedWebSearch: boolean;
}> {
  const config = await loadAIConfig();

  // Stage 1: Check local catalog + Serper web search for unfamiliar/packaged items
  let webContext = '';
  let localHint = '';
  if (localCatalog.length > 0) {
    const localCheck = parseFoodTextLocally(description, localCatalog);
    if (localCheck.matched.length > 0) {
      localHint = `ICMR-NIN local reference for matched items: ${localCheck.matched
        .map((m) => `${m.name} (${m.quantity}) = ${m.calories} kcal, P ${m.protein}g, C ${m.carbs}g, F ${m.fat}g`)
        .join('; ')}`;
    }
    if (config.serperKey && localCheck.unmatchedSegments.length > 0) {
      webContext = await searchSerper(
        `${localCheck.unmatchedSegments.join(' ')} nutrition calories protein per 100g`,
        config.serperKey
      );
    }
  }

  const userPrompt = [
    `Meal description: "${description}"`,
    localHint,
    webContext ? `Live web nutrition data:\n${webContext}` : '',
    'Return strict JSON with reasoning + items array.',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const { result, label, usedFallback } = await runModelWaterfall(
      TEXT_MODEL_WATERFALL,
      async (candidate, apiKey) => {
        let rawText: string;
        if (candidate.provider === 'gemini') {
          rawText = await callGemini({
            apiKey,
            model: candidate.model,
            systemPrompt: FOOD_TEXT_MASTER_PROMPT,
            parts: [{ text: userPrompt }],
            timeoutMs: candidate.timeoutMs,
          });
        } else {
          rawText = await callOpenAICompatible({
            provider: candidate.provider,
            apiKey,
            model: candidate.model,
            messages: [
              { role: 'system', content: FOOD_TEXT_MASTER_PROMPT },
              { role: 'user', content: userPrompt },
            ],
            timeoutMs: candidate.timeoutMs,
          });
        }
        return parseAndValidateFoodJson(rawText);
      }
    );

    return {
      items: result.items,
      reasoning: result.reasoning,
      providerLabel: usedFallback ? `${label} (auto-fallback)` : label,
      usedFallback,
      usedWebSearch: webContext.length > 0,
    };
  } catch {
    const localParsed = parseFoodTextLocally(description, localCatalog);
    if (localParsed.matched.length > 0) {
      return {
        items: localParsed.matched,
        reasoning: 'Matched against your ICMR-NIN calibrated offline pure-veg dictionary.',
        providerLabel: 'Offline Smart Dictionary (fallback)',
        usedFallback: true,
        usedWebSearch: false,
      };
    }

    throw new Error(
      'Could not match this meal with AI or offline dictionary. Verify your API keys in Settings or pick from the Veg List.'
    );
  }
}

export async function analyzeFoodImage(
  base64Data: string,
  mimeType: string,
  note?: string
): Promise<{
  items: ParsedFoodDraft[];
  reasoning: string;
  providerLabel: string;
  usedFallback: boolean;
}> {
  const userNote = note?.trim()
    ? `User note: "${note.trim()}". Use this to calibrate oil/ghee, count, and weight.`
    : 'Assume realistic home-cooked or hostel-mess pure-vegetarian Indian portions.';
  const promptText = `Analyze this meal or nutrition label photo step-by-step. Identify every vegetarian item, exact visible count/portion, calories, macros, fiber, and vitamin %DV. ${userNote}`;

  try {
    const { result, label, usedFallback } = await runModelWaterfall(
      VISION_MODEL_WATERFALL,
      async (candidate, apiKey) => {
        let rawText: string;
        if (candidate.provider === 'gemini') {
          rawText = await callGemini({
            apiKey,
            model: candidate.model,
            systemPrompt: FOOD_VISION_MASTER_PROMPT,
            parts: [
              { text: promptText },
              { inlineData: { mimeType, data: base64Data } },
            ],
            timeoutMs: candidate.timeoutMs,
          });
        } else {
          rawText = await callOpenAICompatible({
            provider: candidate.provider,
            apiKey,
            model: candidate.model,
            messages: [
              { role: 'system', content: FOOD_VISION_MASTER_PROMPT },
              {
                role: 'user',
                content: [
                  { type: 'text', text: promptText },
                  {
                    type: 'image_url',
                    image_url: { url: `data:${mimeType};base64,${base64Data}` },
                  },
                ],
              },
            ],
            timeoutMs: candidate.timeoutMs,
          });
        }
        return parseAndValidateFoodJson(rawText);
      }
    );

    return {
      items: result.items,
      reasoning: result.reasoning,
      providerLabel: usedFallback ? `${label} (auto-fallback)` : label,
      usedFallback,
    };
  } catch {
    throw new Error('PHOTO_FALLBACK_TO_TEXT');
  }
}

export async function askFitnessCoach(
  question: string,
  context: DailyContextSummary,
  recentHistory: CoachMessage[]
): Promise<{
  reply: string;
  providerLabel: string;
  usedFallback: boolean;
}> {
  const config = await loadAIConfig();

  let webContext = '';
  if (
    config.serperKey &&
    /calorie|protein|vitamin|supplement|brand|recipe|best|how much|vs|compare|b12|iron/i.test(
      question
    )
  ) {
    webContext = await searchSerper(
      `vegetarian Indian fitness nutrition ${question}`,
      config.serperKey
    );
  }

  const systemPrompt = buildFitnessCoachMasterPrompt(context, webContext);

  const historySlice = recentHistory.slice(-8).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const { result, label, usedFallback } = await runModelWaterfall(
    TEXT_MODEL_WATERFALL,
    async (candidate, apiKey) => {
      if (candidate.provider === 'gemini') {
        const transcript = historySlice
          .map((m) => `${m.role === 'user' ? 'User' : 'Coach'}: ${m.content}`)
          .join('\n');
        const combined = transcript
          ? `Recent chat:\n${transcript}\n\nUser: ${question}`
          : question;
        return callGemini({
          apiKey,
          model: candidate.model,
          systemPrompt,
          parts: [{ text: combined }],
          timeoutMs: candidate.timeoutMs,
          temperature: 0.4,
        });
      }
      return callOpenAICompatible({
        provider: candidate.provider,
        apiKey,
        model: candidate.model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...historySlice,
          { role: 'user', content: question },
        ],
        timeoutMs: candidate.timeoutMs,
        temperature: 0.4,
      });
    }
  );

  return {
    reply: result.trim(),
    providerLabel: usedFallback ? `${label} (auto-fallback)` : label,
    usedFallback,
  };
}

/**
 * Reliable, future-proof API key verification (uses auth/models endpoints for Groq & OpenRouter so retired model slugs never cause false 404s!)
 */
export async function testProviderConnection(
  providerId: AIProviderId | 'serper',
  apiKey: string
): Promise<string> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    recordProviderDiagnostic(providerId, 'error', 'No API key entered');
    throw new Error('Enter an API key first');
  }

  const start = Date.now();
  try {
    if (providerId === 'serper') {
      const snippet = await searchSerper('chapati calories nutrition', trimmed);
      if (!snippet) throw new Error('Serper returned no results — check key');
      const ms = Date.now() - start;
      const msg = `Verified ✓ • Serper Web Search (${ms}ms)`;
      recordProviderDiagnostic('serper', 'ok', msg);
      return msg;
    }

    if (providerId === 'groq') {
      const res = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/models',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${trimmed}` },
        },
        10000
      );
      if (res.status === 401) {
        throw new Error('Invalid Groq API key (401)');
      }
      if (!res.ok) {
        throw new Error(`Groq HTTP ${res.status}`);
      }
      const data = await res.json();
      const count = Array.isArray(data?.data) ? data.data.length : 0;
      const ms = Date.now() - start;
      const msg = `Verified ✓ • Groq (${count} live models, ${ms}ms)`;
      recordProviderDiagnostic('groq', 'ok', msg, 'models-api');
      return msg;
    }

    if (providerId === 'openrouter') {
      const res = await fetchWithTimeout(
        'https://openrouter.ai/api/v1/auth/key',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${trimmed}` },
        },
        10000
      );
      if (res.status === 401) {
        throw new Error('Invalid OpenRouter API key (401)');
      }
      if (!res.ok) {
        throw new Error(`OpenRouter HTTP ${res.status}`);
      }
      const ms = Date.now() - start;
      const msg = `Verified ✓ • OpenRouter Active (${ms}ms)`;
      recordProviderDiagnostic('openrouter', 'ok', msg, 'openrouter/free');
      return msg;
    }

    // Gemini live ping
    await callGemini({
      apiKey: trimmed,
      model: 'gemini-2.5-flash',
      parts: [{ text: 'Reply with OK' }],
      timeoutMs: 12000,
    });
    const ms = Date.now() - start;
    const msg = `Verified ✓ • Gemini 2.5 Flash (${ms}ms)`;
    recordProviderDiagnostic('gemini', 'ok', msg, 'gemini-2.5-flash');
    return msg;
  } catch (err: any) {
    const errMsg = String(err?.message || 'Verification failed');
    recordProviderDiagnostic(
      providerId,
      errMsg.includes('429') ? 'warn' : 'error',
      `Failed ✕ • ${errMsg}`
    );
    throw err;
  }
}

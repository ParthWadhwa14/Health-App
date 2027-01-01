import {
  AIConfig,
  AIProviderId,
  CoachMessage,
  DailyContextSummary,
  FoodItem,
  ParsedFoodDraft,
} from '../types';
import { loadAIConfig, recordProviderDiagnostic } from './aiConfig';
import { parseFoodTextLocally } from '../utils/localFoodParser';

export const PROVIDER_META: Record<
  AIProviderId,
  { label: string; subtitle: string; signupUrl: string }
> = {
  groq: {
    label: 'Groq',
    subtitle: 'Ultra-fast multi-model cascade (Llama 3.3, Llama 4 Scout/Maverick, 8B)',
    signupUrl: 'console.groq.com/keys',
  },
  gemini: {
    label: 'Google Gemini',
    subtitle: 'Best food-photo vision & high free quota (Gemini 2.5 & 2.0 Flash)',
    signupUrl: 'aistudio.google.com/apikey',
  },
  openrouter: {
    label: 'OpenRouter',
    subtitle: 'Backup free model pool (Llama 3.3, Gemma 3, Mistral Small)',
    signupUrl: 'openrouter.ai/keys',
  },
};

interface ModelCandidate {
  provider: AIProviderId;
  model: string;
  label: string;
  timeoutMs: number;
}

// Interleaved best-to-fallback model waterfall (Groq <-> Gemini <-> OpenRouter)
const TEXT_MODEL_WATERFALL: ModelCandidate[] = [
  { provider: 'groq', model: 'llama-3.3-70b-versatile', label: 'Groq Llama 3.3 70B', timeoutMs: 12000 },
  { provider: 'gemini', model: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', timeoutMs: 14000 },
  { provider: 'groq', model: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'Groq Llama 4 Scout', timeoutMs: 12000 },
  { provider: 'gemini', model: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', timeoutMs: 14000 },
  { provider: 'groq', model: 'llama-3.1-8b-instant', label: 'Groq Llama 3.1 8B', timeoutMs: 10000 },
  { provider: 'openrouter', model: 'meta-llama/llama-3.3-70b-instruct:free', label: 'OpenRouter Llama 3.3', timeoutMs: 16000 },
  { provider: 'openrouter', model: 'google/gemma-3-27b-it:free', label: 'OpenRouter Gemma 3', timeoutMs: 16000 },
  { provider: 'openrouter', model: 'mistralai/mistral-small-3.1-24b-instruct:free', label: 'OpenRouter Mistral', timeoutMs: 16000 },
];

const VISION_MODEL_WATERFALL: ModelCandidate[] = [
  { provider: 'gemini', model: 'gemini-2.5-flash', label: 'Gemini 2.5 Vision', timeoutMs: 18000 },
  { provider: 'groq', model: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'Groq Llama 4 Scout Vision', timeoutMs: 15000 },
  { provider: 'groq', model: 'meta-llama/llama-4-maverick-17b-128e-instruct', label: 'Groq Llama 4 Maverick Vision', timeoutMs: 15000 },
  { provider: 'gemini', model: 'gemini-2.0-flash', label: 'Gemini 2.0 Vision', timeoutMs: 16000 },
  { provider: 'openrouter', model: 'google/gemma-3-27b-it:free', label: 'OpenRouter Gemma 3 Vision', timeoutMs: 18000 },
  { provider: 'openrouter', model: 'meta-llama/llama-3.2-11b-vision-instruct:free', label: 'OpenRouter Llama 3.2 Vision', timeoutMs: 18000 },
];

// Track temporary per-model cooldowns (60s on 429 or repeated error)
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

  // Respect user's #1 preferred provider first while keeping interleaved fallbacks
  const topProvider = config.priority[0];
  const boosted = [...available].sort((a, b) => {
    const aCooling = (modelCooldownUntil[`${a.provider}:${a.model}`] ?? 0) > now ? 1 : 0;
    const bCooling = (modelCooldownUntil[`${b.provider}:${b.model}`] ?? 0) > now ? 1 : 0;
    if (aCooling !== bCooling) return aCooling - bCooling;
    // Keep natural waterfall order, only float the very first model of user's #1 provider if not already first
    if (a.provider === topProvider && b.provider !== topProvider) return -0.5;
    return 0;
  });

  return boosted;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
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

const FOOD_JSON_SYSTEM_PROMPT = `You are an expert Indian vegetarian nutritionist (specializing in North Indian, Punjabi, and hostel mess meals).
The user is a PURE VEGETARIAN (never suggest or guess eggs, chicken, meat, or fish).
Return ONLY valid JSON with NO markdown code fences and NO prose.
Schema:
{"items":[{"name":"string","quantity":"string","servings":number,"calories":number,"protein":number,"carbs":number,"fat":number,"fiber":number,"vitamin_a":number,"vitamin_c":number,"vitamin_d":number,"vitamin_b12":number,"iron":number,"calcium":number}]}
Rules:
- Split multi-item meals into separate items (e.g. "3 roti, 100g rice, chole" -> 3 items).
- "servings" should reflect the count/multiplier (e.g. 3 for "3 medium rotis", 1 for "100g rice").
- Calories, protein(g), carbs(g), fat(g), fiber(g) are TOTAL for that item's quantity.
- vitamin_a, vitamin_c, vitamin_d, vitamin_b12, iron, calcium are estimated % of Daily Value (%DV, integers 0-200).
- Use realistic home/mess Indian portions unless oil/ghee/restaurant is mentioned.
- Never return an empty items array if food is described or visible.`;

function parseAndValidateFoodJson(raw: string): ParsedFoodDraft[] {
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
  const arr = Array.isArray(parsed) ? parsed : parsed?.items;
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error('Invalid or empty items array');
  }

  const drafts: ParsedFoodDraft[] = arr
    .map((item: any) => {
      const servings = Math.max(0.25, Number(item.servings) || 1);
      const calories = Math.max(0, Math.round(Number(item.calories) || 0));
      const protein = Math.max(0, Number((Number(item.protein) || 0).toFixed(1)));
      const carbs = Math.max(0, Number((Number(item.carbs) || 0).toFixed(1)));
      const fat = Math.max(0, Number((Number(item.fat) || 0).toFixed(1)));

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
        vitamin_a: Math.max(0, Math.round(Number(item.vitamin_a) || 0)),
        vitamin_c: Math.max(0, Math.round(Number(item.vitamin_c) || 0)),
        vitamin_d: Math.max(0, Math.round(Number(item.vitamin_d) || 0)),
        vitamin_b12: Math.max(0, Math.round(Number(item.vitamin_b12) || 0)),
        iron: Math.max(0, Math.round(Number(item.iron) || 0)),
        calcium: Math.max(0, Math.round(Number(item.calcium) || 0)),
      };
    })
    .filter((d) => d.name.length > 0 && d.calories > 0);

  if (drafts.length === 0) {
    throw new Error('Model returned zero valid food items');
  }
  return drafts;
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
    headers['HTTP-Referer'] = 'https://personal-health-app.local';
    headers['X-Title'] = 'Personal Health App';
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
    throw new Error(`HTTP ${res.status}`);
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
    throw new Error(`HTTP ${res.status}`);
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
      // Silently cascade to the next model in the waterfall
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
  providerLabel: string;
  usedFallback: boolean;
  usedWebSearch: boolean;
}> {
  const config = await loadAIConfig();

  // Step 1: Check if Serper web search should enrich unfamiliar / branded items
  let webContext = '';
  if (config.serperKey && localCatalog.length > 0) {
    const localCheck = parseFoodTextLocally(description, localCatalog);
    if (localCheck.unmatchedSegments.length > 0) {
      webContext = await searchSerper(
        `${localCheck.unmatchedSegments.join(' ')} nutrition calories protein macros`,
        config.serperKey
      );
    }
  }

  const userPrompt = webContext
    ? `Meal description: "${description}"\n\nLive web nutrition reference:\n${webContext}\n\nReturn structured JSON with calories, macros, fiber, and vitamin %DV.`
    : `Meal description: "${description}"\nReturn structured JSON with calories, macros, fiber, and vitamin %DV.`;

  try {
    const { result, label, usedFallback } = await runModelWaterfall(
      TEXT_MODEL_WATERFALL,
      async (candidate, apiKey) => {
        let rawText: string;
        if (candidate.provider === 'gemini') {
          rawText = await callGemini({
            apiKey,
            model: candidate.model,
            systemPrompt: FOOD_JSON_SYSTEM_PROMPT,
            parts: [{ text: userPrompt }],
            timeoutMs: candidate.timeoutMs,
          });
        } else {
          rawText = await callOpenAICompatible({
            provider: candidate.provider,
            apiKey,
            model: candidate.model,
            messages: [
              { role: 'system', content: FOOD_JSON_SYSTEM_PROMPT },
              { role: 'user', content: userPrompt },
            ],
            timeoutMs: candidate.timeoutMs,
          });
        }
        return parseAndValidateFoodJson(rawText);
      }
    );

    return {
      items: result,
      providerLabel: usedFallback ? `${label} (auto-fallback)` : label,
      usedFallback,
      usedWebSearch: webContext.length > 0,
    };
  } catch {
    // Graceful Offline Fallback: Smart Local Pure-Veg Indian Dictionary Parser!
    const localParsed = parseFoodTextLocally(description, localCatalog);
    if (localParsed.matched.length > 0) {
      return {
        items: localParsed.matched,
        providerLabel: 'Offline Smart Dictionary (fallback)',
        usedFallback: true,
        usedWebSearch: false,
      };
    }

    throw new Error(
      'Could not match this meal with AI or offline dictionary. Add a free Groq/Gemini/OpenRouter key in Settings or pick from the Food List.'
    );
  }
}

export async function analyzeFoodImage(
  base64Data: string,
  mimeType: string,
  note?: string
): Promise<{
  items: ParsedFoodDraft[];
  providerLabel: string;
  usedFallback: boolean;
}> {
  const userNote = note?.trim()
    ? `User note: "${note.trim()}". Factor this into oil/ghee/portions.`
    : 'Assume standard home-cooked or hostel mess pure-vegetarian Indian portions.';
  const promptText = `Identify every vegetarian food item visible in this photo and estimate calories, macros, fiber, and vitamin %DV. ${userNote}`;

  try {
    const { result, label, usedFallback } = await runModelWaterfall(
      VISION_MODEL_WATERFALL,
      async (candidate, apiKey) => {
        let rawText: string;
        if (candidate.provider === 'gemini') {
          rawText = await callGemini({
            apiKey,
            model: candidate.model,
            systemPrompt: FOOD_JSON_SYSTEM_PROMPT,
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
              { role: 'system', content: FOOD_JSON_SYSTEM_PROMPT },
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
      items: result,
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

  // Optional Serper web search grounding when user asks about specific foods/supplements/science
  let webContext = '';
  if (
    config.serperKey &&
    /calorie|protein|vitamin|supplement|brand|recipe|best|how much|vs/i.test(question)
  ) {
    webContext = await searchSerper(
      `vegetarian Indian fitness nutrition ${question}`,
      config.serperKey
    );
  }

  const remainingKcal = context.plan.adjustedCalorieTarget - context.totals.calories;
  const remainingProtein = Math.max(
    0,
    Math.round(context.plan.proteinGrams - context.totals.protein)
  );
  const mealSummary =
    context.meals.length > 0
      ? context.meals
          .map(
            (m) =>
              `- ${m.meal_type}: ${m.name} (${m.quantity}) — ${m.calories} kcal, ${m.protein}g P, ${m.carbs}g C, ${m.fat}g F, Fiber ${m.fiber}g, VitA ${m.vitamin_a}%, VitC ${m.vitamin_c}%, VitD ${m.vitamin_d}%, B12 ${m.vitamin_b12}%, Iron ${m.iron}%, Calcium ${m.calcium}%`
          )
          .join('\n')
      : 'No meals logged yet today.';

  const weeklyText = context.weeklySummary
    .map((d) => `${d.date}: ${d.calories} kcal, ${d.protein}g P, ${d.steps} steps`)
    .join(' | ');

  const weightText =
    context.recentWeights.length > 0
      ? context.recentWeights
          .slice(0, 5)
          .map((w) => `${w.date}: ${w.weight_kg}kg`)
          .join(', ')
      : `${context.profile.weight_kg}kg`;

  const alertText =
    context.alerts.length > 0
      ? context.alerts.map((a) => `- ${a.message}`).join('\n')
      : 'No major nutrient alerts yet.';

  const systemPrompt = `You are ${context.profile.name}'s personal Agentic Fitness & Nutrition Coach.
CRITICAL RULE: ${context.profile.name} is a STRICT PURE VEGETARIAN (Punjabi / Indian / hostel mess diet). NEVER recommend eggs, chicken, fish, or meat. Always suggest realistic vegetarian Indian & hostel-mess-friendly foods (paneer, soya chunks/chaap, dal, rajma, chole, curd/dahi, milk, sprouts, roasted chana, oats, whey/plant protein, palak, fruits).

LIVE USER DATA (${context.date}):
- Name: ${context.profile.name} | Age: ${context.profile.age} | Height: ${context.profile.height_cm} cm | Weight: ${context.profile.weight_kg} kg -> Target: ${context.profile.target_weight_kg} kg (${context.plan.goalMode}, ${context.profile.target_weeks} wks)
- Recent Weight Log: ${weightText}
- Today's Calorie Target: ${context.plan.adjustedCalorieTarget} kcal (Base ${context.plan.baseCalorieTarget} + ${context.plan.stepBurnKcal} from ${context.steps} steps / ${context.profile.step_goal} goal)
- Eaten Today: ${context.totals.calories} kcal | Remaining: ${remainingKcal} kcal
- Macros: Protein ${context.totals.protein}g / ${context.plan.proteinGrams}g (need ${remainingProtein}g more), Carbs ${context.totals.carbs}g / ${context.plan.carbsGrams}g, Fat ${context.totals.fat}g / ${context.plan.fatGrams}g, Fiber ${context.totals.fiber}g / 30g
- Vitamins & Minerals (%DV today): Vit A ${context.totals.vitamin_a}%, Vit C ${context.totals.vitamin_c}%, Vit D ${context.totals.vitamin_d}%, Vit B12 ${context.totals.vitamin_b12}%, Iron ${context.totals.iron}%, Calcium ${context.totals.calcium}%
- Active Nutrient Alerts:
${alertText}
- Today's Meals:
${mealSummary}
- 7-Day History: ${weeklyText}
${webContext ? `\nLIVE WEB SEARCH CONTEXT:\n${webContext}` : ''}

Give concise, practical, encouraging advice tailored directly to these exact numbers.
Format in clean plain text using simple bullet points (•) and line breaks — do NOT use raw markdown syntax like ### or **bold**.
If the user asks for a vitamin, mineral, or micronutrient report, provide a clear structured breakdown of EVERY key nutrient (Vitamin B12, Vitamin D, Vitamin C, Vitamin A, Iron, Calcium, Fiber), highlight what is sufficient vs. low, and suggest exact pure-vegetarian Indian / Punjabi / hostel-mess foods to close each gap.`;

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
          temperature: 0.5,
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
        temperature: 0.5,
      });
    }
  );

  return {
    reply: result.trim(),
    providerLabel: usedFallback ? `${label} (auto-fallback)` : label,
    usedFallback,
  };
}

export async function testProviderConnection(
  providerId: AIProviderId | 'serper',
  apiKey: string
): Promise<string> {
  const trimmed = apiKey.trim();
  if (!trimmed) throw new Error('Enter an API key first');

  if (providerId === 'serper') {
    const snippet = await searchSerper('chapati calories nutrition', trimmed);
    if (!snippet) throw new Error('Serper returned no results — check key');
    return 'Serper Web Search connected!';
  }

  if (providerId === 'groq') {
    await callOpenAICompatible({
      provider: 'groq',
      apiKey: trimmed,
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: 'Reply with OK' }],
      timeoutMs: 10000,
    });
    return 'Groq multi-model cascade connected!';
  }
  if (providerId === 'gemini') {
    await callGemini({
      apiKey: trimmed,
      model: 'gemini-2.5-flash',
      parts: [{ text: 'Reply with OK' }],
      timeoutMs: 12000,
    });
    return 'Google Gemini connected!';
  }
  await callOpenAICompatible({
    provider: 'openrouter',
    apiKey: trimmed,
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    messages: [{ role: 'user', content: 'Reply with OK' }],
    timeoutMs: 14000,
  });
  return 'OpenRouter connected!';
}

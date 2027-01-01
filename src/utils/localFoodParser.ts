import { FoodItem, ParsedFoodDraft } from '../types';

const WORD_NUMBERS: Record<string, number> = {
  half: 0.5,
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

const SYNONYMS: Record<string, string[]> = {
  roti: ['chapati', 'phulka'],
  rotis: ['chapati', 'phulka'],
  chapatis: ['chapati'],
  chawal: ['rice'],
  dahi: ['curd', 'dahi'],
  chickpea: ['chole', 'chickpea', 'chana'],
  chickpeas: ['chole', 'chickpea', 'chana'],
  spinach: ['palak', 'spinach'],
  badam: ['almonds', 'badam'],
  almond: ['almonds', 'badam'],
  kaju: ['cashews', 'kaju'],
  cashew: ['cashews', 'kaju'],
  nutri: ['soya', 'chunks'],
  'soya wadi': ['soya', 'chunks'],
  sabzi: ['sabzi'],
  macroni: ['macaroni'],
  paranthas: ['paratha'],
  parantha: ['paratha'],
  parathas: ['paratha'],
  curd: ['curd', 'dahi'],
  chaas: ['chaas', 'buttermilk'],
  milk: ['milk'],
  chai: ['chai'],
  coffee: ['coffee'],
  ghee: ['ghee'],
};

function normalizeTokens(text: string): string[] {
  const lower = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const rawTokens = lower.split(/\s+/).filter(Boolean);
  const expanded: string[] = [];
  for (const t of rawTokens) {
    expanded.push(t);
    if (SYNONYMS[t]) {
      expanded.push(...SYNONYMS[t]);
    }
    if (t.endsWith('s') && t.length > 3) {
      expanded.push(t.slice(0, -1));
    }
  }
  return Array.from(new Set(expanded));
}

function extractServingGrams(serving: string): number | null {
  const m = serving.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|grams|ml)/i);
  return m ? Number(m[1]) : null;
}

export function foodItemToDraft(
  food: FoodItem,
  servings = 1,
  customQuantity?: string
): ParsedFoodDraft {
  const mult = Math.max(0.25, Number(servings.toFixed(2)));
  return {
    name: food.name,
    quantity:
      customQuantity ||
      (mult === 1 ? food.serving : `${mult} × ${food.serving}`),
    servings: mult,
    baseCalories: food.calories,
    baseProtein: food.protein,
    baseCarbs: food.carbs,
    baseFat: food.fat,
    calories: Math.round(food.calories * mult),
    protein: Number((food.protein * mult).toFixed(1)),
    carbs: Number((food.carbs * mult).toFixed(1)),
    fat: Number((food.fat * mult).toFixed(1)),
    fiber: Number((food.fiber * mult).toFixed(1)),
    vitamin_a: Math.round(food.vitamin_a * mult),
    vitamin_c: Math.round(food.vitamin_c * mult),
    vitamin_d: Math.round(food.vitamin_d * mult),
    vitamin_b12: Math.round(food.vitamin_b12 * mult),
    iron: Math.round(food.iron * mult),
    calcium: Math.round(food.calcium * mult),
  };
}

/**
 * Offline smart natural-language parser against the large pure-veg dictionary.
 * Understands phrases like "3 medium roti, 100g rice, and 1 katori chickpea".
 */
export function parseFoodTextLocally(
  input: string,
  catalog: FoodItem[]
): { matched: ParsedFoodDraft[]; unmatchedSegments: string[] } {
  const segments = input
    .split(/(?:,|\band\b|\bwith\b|\+|\&|\n)+/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const matched: ParsedFoodDraft[] = [];
  const unmatchedSegments: string[] = [];

  for (const seg of segments) {
    // Check gram/ml quantity e.g. "100g rice" or "250 ml milk"
    const gramMatch = seg.match(/(\d+(?:\.\d+)?)\s*(g|gm|grams|ml)\b/i);
    let explicitGrams: number | null = null;
    let countQty = 1;

    if (gramMatch) {
      explicitGrams = Number(gramMatch[1]);
    } else {
      const numMatch = seg.match(/^(\d+(?:\.\d+)?)\b/);
      if (numMatch) {
        countQty = Number(numMatch[1]);
      } else {
        const firstWord = seg.toLowerCase().split(/\s+/)[0];
        if (WORD_NUMBERS[firstWord]) {
          countQty = WORD_NUMBERS[firstWord];
        }
      }
    }

    const segTokens = normalizeTokens(seg).filter(
      (t) =>
        !/^\d+$/.test(t) &&
        !['g', 'gm', 'grams', 'ml', 'katori', 'bowl', 'cup', 'plate', 'piece', 'pieces', 'some', 'of', 'the', 'my'].includes(t)
    );

    if (segTokens.length === 0) continue;

    let bestFood: FoodItem | null = null;
    let bestScore = 0;

    for (const food of catalog) {
      const foodTokens = normalizeTokens(`${food.name} ${food.category}`);
      let overlap = 0;
      for (const st of segTokens) {
        if (foodTokens.includes(st)) {
          overlap += st.length >= 4 ? 3 : 2;
        } else if (foodTokens.some((ft) => ft.includes(st) || st.includes(ft))) {
          overlap += 1;
        }
      }
      if (overlap > bestScore) {
        bestScore = overlap;
        bestFood = food;
      }
    }

    if (bestFood && bestScore >= 2) {
      let servings = countQty;
      let qtyLabel: string | undefined;

      if (explicitGrams !== null) {
        const baseGrams = extractServingGrams(bestFood.serving) ?? 100;
        servings = Math.max(0.2, explicitGrams / baseGrams);
        qtyLabel = `${explicitGrams}${gramMatch?.[2] || 'g'}`;
      } else if (
        bestFood.serving.toLowerCase().includes('10 pieces') &&
        countQty >= 4
      ) {
        servings = countQty / 10;
        qtyLabel = `${countQty} pieces`;
      } else if (
        bestFood.serving.toLowerCase().includes('2 pieces') &&
        countQty >= 1
      ) {
        servings = countQty / 2;
        qtyLabel = `${countQty} piece${countQty > 1 ? 's' : ''}`;
      }

      matched.push(foodItemToDraft(bestFood, servings, qtyLabel));
    } else {
      unmatchedSegments.push(seg);
    }
  }

  return { matched, unmatchedSegments };
}

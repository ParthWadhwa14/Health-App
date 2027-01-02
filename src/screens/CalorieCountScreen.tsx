import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Image,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { ProgressRing } from '../components/ProgressRing';
import {
  addCustomFood,
  deleteCustomFood,
  getFoodLibrary,
} from '../db/database';
import {
  analyzeFoodImage,
  analyzeFoodText,
} from '../services/aiOrchestrator';
import { foodItemToDraft } from '../utils/localFoodParser';
import {
  FoodItem,
  LogSource,
  MealLog,
  MealType,
  ParsedFoodDraft,
} from '../types';
import { cardShadow, colors, radius, spacing } from '../theme';

const MEAL_TYPES: MealType[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

const MEAL_EMOJI: Record<MealType, string> = {
  Breakfast: '🥣',
  Lunch: '🍛',
  Dinner: '🥗',
  Snack: '🍎',
};

export const CalorieCountScreen: React.FC<{ route?: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const { meals, totals, alerts, plan, logMeals, editMeal, removeMeal } =
    useHealth();

  const [mode, setMode] = useState<LogSource>(
    route?.params?.initialMode ?? 'select'
  );
  const [mealType, setMealType] = useState<MealType>('Lunch');

  useEffect(() => {
    if (route?.params?.initialMode) {
      setMode(route.params.initialMode);
    }
  }, [route?.params?.initialMode]);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [library, setLibrary] = useState<FoodItem[]>([]);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customServing, setCustomServing] = useState('1 serving');
  const [customCal, setCustomCal] = useState('');
  const [customP, setCustomP] = useState('');
  const [customC, setCustomC] = useState('');
  const [customF, setCustomF] = useState('');

  const [mealText, setMealText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  const [pickedImageUri, setPickedImageUri] = useState<string | null>(null);
  const [pickedBase64, setPickedBase64] = useState<string | null>(null);
  const [pickedMime, setPickedMime] = useState<string>('image/jpeg');
  const [photoNote, setPhotoNote] = useState('');

  // Pre-add editable confirmation modal (works for Photo, Text, AND List!)
  const [draftItems, setDraftItems] = useState<ParsedFoodDraft[]>([]);
  const [draftSource, setDraftSource] = useState<LogSource>('text');
  const [draftProvider, setDraftProvider] = useState<string>('');
  const [draftReasoning, setDraftReasoning] = useState<string>('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Post-add edit modal for already logged meals
  const [editingMeal, setEditingMeal] = useState<MealLog | null>(null);

  const loadLibrary = useCallback(async (q: string) => {
    const rows = await getFoodLibrary(q);
    setLibrary(rows);
  }, []);

  useEffect(() => {
    loadLibrary(search);
  }, [search, loadLibrary]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const f of library) set.add(f.category);
    return ['All', ...Array.from(set)];
  }, [library]);

  const visibleLibrary = useMemo(() => {
    if (selectedCategory === 'All') return library;
    return library.filter((f) => f.category === selectedCategory);
  }, [library, selectedCategory]);

  const targetKcal = plan?.adjustedCalorieTarget ?? 2000;
  const calPct = Math.min(
    100,
    Math.round((totals.calories / Math.max(1, targetKcal)) * 100)
  );
  const carbsPct = Math.round(
    (totals.carbs / Math.max(1, plan?.carbsGrams ?? 200)) * 100
  );
  const proteinPct = Math.round(
    (totals.protein / Math.max(1, plan?.proteinGrams ?? 120)) * 100
  );
  const fatPct = Math.round(
    (totals.fat / Math.max(1, plan?.fatGrams ?? 60)) * 100
  );

  const handleOpenSelectConfirm = (food: FoodItem) => {
    setDraftItems([foodItemToDraft(food, 1)]);
    setDraftSource('select');
    setDraftProvider('ICMR-NIN Pure-Veg Dictionary');
    setDraftReasoning('');
    setShowConfirmModal(true);
  };

  const handleQuickAddFood = async (food: FoodItem) => {
    await logMeals([
      {
        meal_type: mealType,
        name: food.name,
        quantity: food.serving,
        calories: food.calories,
        protein: food.protein,
        carbs: food.carbs,
        fat: food.fat,
        fiber: food.fiber,
        vitamin_a: food.vitamin_a,
        vitamin_c: food.vitamin_c,
        vitamin_d: food.vitamin_d,
        vitamin_b12: food.vitamin_b12,
        iron: food.iron,
        calcium: food.calcium,
        source: 'select',
      },
    ]);
  };

  const handleSaveCustomFood = async () => {
    if (!customName.trim() || !customCal.trim()) {
      Alert.alert('Missing fields', 'Enter at least a food name and calories.');
      return;
    }
    await addCustomFood({
      name: customName.trim(),
      serving: customServing.trim() || '1 serving',
      calories: Number(customCal) || 0,
      protein: Number(customP) || 0,
      carbs: Number(customC) || 0,
      fat: Number(customF) || 0,
      fiber: 2,
      vitamin_a: 0,
      vitamin_c: 0,
      vitamin_d: 0,
      vitamin_b12: 0,
      iron: 0,
      calcium: 0,
      category: 'My Staples',
    });
    setCustomName('');
    setCustomServing('1 serving');
    setCustomCal('');
    setCustomP('');
    setCustomC('');
    setCustomF('');
    setShowCustomModal(false);
    await loadLibrary(search);
  };

  const handleAnalyzeText = async () => {
    if (!mealText.trim()) {
      Alert.alert(
        'Describe your meal',
        'Example: "3 medium roti, 100g rice, and 1 katori chickpea"'
      );
      return;
    }
    setAnalyzing(true);
    try {
      const fullCatalog = await getFoodLibrary('');
      const res = await analyzeFoodText(mealText.trim(), fullCatalog);
      const label = res.usedWebSearch
        ? `${res.providerLabel} + Serper Web`
        : res.providerLabel;
      setDraftItems(res.items);
      setDraftSource('text');
      setDraftProvider(label);
      setDraftReasoning(res.reasoning || '');
      setShowConfirmModal(true);
    } catch (err: any) {
      Alert.alert('Could Not Parse Meal', err?.message || 'Try the Food List.', [
        { text: 'Open AI Settings', onPress: () => navigation.navigate('Settings') },
        { text: 'Use Food List', onPress: () => setMode('select') },
      ]);
    } finally {
      setAnalyzing(false);
    }
  };

  const pickPhoto = async (useCamera: boolean) => {
    try {
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission needed', 'Camera access is needed to scan meals.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission needed', 'Gallery access is needed to pick meal photos.');
          return;
        }
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.78,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.78,
            base64: true,
          });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        setPickedImageUri(asset.uri);
        setPickedBase64(asset.base64 ?? null);
        setPickedMime(asset.mimeType || 'image/jpeg');
      }
    } catch (err: any) {
      Alert.alert('Photo error', err?.message || 'Could not load image');
    }
  };

  const handleAnalyzePhoto = async () => {
    if (!pickedBase64) {
      Alert.alert('Select a photo first', 'Take a photo or choose one from your gallery.');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await analyzeFoodImage(pickedBase64, pickedMime, photoNote);
      setDraftItems(res.items);
      setDraftSource('image');
      setDraftProvider(res.providerLabel);
      setDraftReasoning(res.reasoning || '');
      setShowConfirmModal(true);
    } catch {
      // Smooth fallback: directly offer Type Meal in Natural Language!
      Alert.alert(
        'Photo Scan Unavailable',
        'Vision AI could not read this photo right now (or no vision key is configured). Switch directly to Type Meal in natural language?',
        [
          {
            text: 'Type Meal Instead',
            onPress: () => {
              setMode('text');
              if (photoNote.trim()) setMealText(photoNote.trim());
            },
          },
          {
            text: 'AI Settings',
            onPress: () => navigation.navigate('Settings'),
          },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const stepDraftServings = (index: number, delta: number) => {
    setDraftItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const oldServings = Math.max(0.25, item.servings || 1);
        const nextServings = Math.max(0.5, Number((oldServings + delta).toFixed(1)));
        const ratio = nextServings / oldServings;
        return {
          ...item,
          servings: nextServings,
          quantity: `${nextServings} × serving`,
          calories: Math.round(item.baseCalories * nextServings),
          protein: Number((item.baseProtein * nextServings).toFixed(1)),
          carbs: Number((item.baseCarbs * nextServings).toFixed(1)),
          fat: Number((item.baseFat * nextServings).toFixed(1)),
          fiber: Number((item.fiber * ratio).toFixed(1)),
          vitamin_a: Math.round(item.vitamin_a * ratio),
          vitamin_c: Math.round(item.vitamin_c * ratio),
          vitamin_d: Math.round(item.vitamin_d * ratio),
          vitamin_b12: Math.round(item.vitamin_b12 * ratio),
          iron: Math.round(item.iron * ratio),
          calcium: Math.round(item.calcium * ratio),
        };
      })
    );
  };

  const updateDraftField = (
    index: number,
    field: keyof ParsedFoodDraft,
    value: string
  ) => {
    setDraftItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'name' || field === 'quantity') {
          return { ...item, [field]: value };
        }
        return { ...item, [field]: Number(value) || 0 };
      })
    );
  };

  const removeDraftItem = (index: number) => {
    setDraftItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const confirmAndSaveDrafts = async () => {
    const valid = draftItems.filter((d) => d.name.trim().length > 0);
    if (valid.length === 0) return;
    await logMeals(
      valid.map((d) => ({
        meal_type: mealType,
        name: d.name.trim(),
        quantity: d.quantity.trim() || '1 serving',
        calories: d.calories,
        protein: d.protein,
        carbs: d.carbs,
        fat: d.fat,
        fiber: d.fiber,
        vitamin_a: d.vitamin_a,
        vitamin_c: d.vitamin_c,
        vitamin_d: d.vitamin_d,
        vitamin_b12: d.vitamin_b12,
        iron: d.iron,
        calcium: d.calcium,
        source: draftSource,
        note: draftSource === 'image' ? photoNote.trim() || undefined : undefined,
      }))
    );
    setShowConfirmModal(false);
    setDraftItems([]);
    setMealText('');
    setPickedImageUri(null);
    setPickedBase64(null);
    setPhotoNote('');
  };

  const handleSaveEditedMeal = async () => {
    if (!editingMeal) return;
    await editMeal(editingMeal.id, {
      meal_type: editingMeal.meal_type,
      name: editingMeal.name.trim() || 'Meal Item',
      quantity: editingMeal.quantity.trim() || '1 serving',
      calories: Number(editingMeal.calories) || 0,
      protein: Number(editingMeal.protein) || 0,
      carbs: Number(editingMeal.carbs) || 0,
      fat: Number(editingMeal.fat) || 0,
      fiber: editingMeal.fiber,
      vitamin_a: editingMeal.vitamin_a,
      vitamin_c: editingMeal.vitamin_c,
      vitamin_d: editingMeal.vitamin_d,
      vitamin_b12: editingMeal.vitamin_b12,
      iron: editingMeal.iron,
      calcium: editingMeal.calcium,
    });
    setEditingMeal(null);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header */}
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerTitle}>Nutrition</Text>
            <Text style={styles.headerSub}>100% Pure Vegetarian • Macros & Vitamins</Text>
          </View>
          <TouchableOpacity
            style={styles.keyPill}
            onPress={() => navigation.navigate('Settings')}
          >
            <Ionicons name="key-outline" size={14} color={colors.teal} />
            <Text style={styles.keyPillText}>AI Keys</Text>
          </TouchableOpacity>
        </View>

        {/* CALORIE GOAL CARD */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.goalTopRow}>
            <View>
              <Text style={styles.goalLabel}>Calorie Goal</Text>
              <Text style={styles.goalBig}>
                {targetKcal.toLocaleString()} kcal
              </Text>
            </View>
            <Text style={styles.goalProgressText}>
              <Text style={{ color: colors.text, fontWeight: '800' }}>
                {totals.calories.toLocaleString()}
              </Text>{' '}
              / {targetKcal.toLocaleString()}
            </Text>
          </View>
          <View style={styles.goalTrack}>
            <View
              style={[
                styles.goalFill,
                {
                  width: `${calPct}%`,
                  backgroundColor:
                    totals.calories > targetKcal ? colors.rose : colors.coral,
                },
              ]}
            />
          </View>
        </View>

        {/* 3 MACRO MINI-RING CARDS */}
        <View style={styles.macroGrid}>
          <MacroRingCard
            label="Carbs"
            grams={`${Math.round(totals.carbs)}g`}
            pct={carbsPct}
            color={colors.teal}
            track={colors.tealSoft}
          />
          <MacroRingCard
            label="Protein"
            grams={`${Math.round(totals.protein)}g`}
            pct={proteinPct}
            color={colors.coral}
            track={colors.coralSoft}
          />
          <MacroRingCard
            label="Fats"
            grams={`${Math.round(totals.fat)}g`}
            pct={fatPct}
            color={colors.amber}
            track={colors.amberSoft}
          />
        </View>

        {/* VITAMIN SNAPSHOT & ALERTS STRIP */}
        {meals.length > 0 && (
          <View style={[styles.card, cardShadow]}>
            <View style={styles.goalTopRow}>
              <Text style={styles.sectionTitle}>Vitamins & Minerals Today</Text>
              <Text style={styles.vitSub}>Fiber {totals.fiber}g</Text>
            </View>
            <View style={styles.vitChipsRow}>
              <VitPill label="B12" val={`${totals.vitamin_b12}%`} low={totals.vitamin_b12 < 30} />
              <VitPill label="Vit D" val={`${totals.vitamin_d}%`} low={totals.vitamin_d < 25} />
              <VitPill label="Iron" val={`${totals.iron}%`} low={totals.iron < 40} />
              <VitPill label="Calc" val={`${totals.calcium}%`} low={totals.calcium < 40} />
              <VitPill label="Vit C" val={`${totals.vitamin_c}%`} low={totals.vitamin_c < 35} />
            </View>
            {alerts.slice(0, 2).map((a) => (
              <View key={a.id} style={styles.miniAlert}>
                <Ionicons name="warning" size={14} color={colors.coral} />
                <Text style={styles.miniAlertText}>
                  <Text style={{ fontWeight: '800' }}>{a.message}:</Text> {a.suggestion}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* MEAL TYPE + 3-MODE LOGGER */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.mealTypeRow}>
            {MEAL_TYPES.map((mt) => (
              <TouchableOpacity
                key={mt}
                style={[
                  styles.mealTypePill,
                  mealType === mt && styles.mealTypePillActive,
                ]}
                onPress={() => setMealType(mt)}
              >
                <Text
                  style={[
                    styles.mealTypeText,
                    mealType === mt && styles.mealTypeTextActive,
                  ]}
                >
                  {mt}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.modeTabs}>
            {(
              [
                { id: 'image', label: 'Photo', icon: 'camera-outline' },
                { id: 'text', label: 'Text', icon: 'chatbubble-outline' },
                { id: 'select', label: 'Veg List', icon: 'list-outline' },
              ] as { id: LogSource; label: string; icon: any }[]
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[styles.modeTab, active && styles.modeTabActive]}
                  onPress={() => setMode(tab.id)}
                >
                  <Ionicons
                    name={tab.icon}
                    size={15}
                    color={active ? '#FFFFFF' : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.modeTabText,
                      active && styles.modeTabTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* MODE: PHOTO */}
          {mode === 'image' && (
            <View style={{ gap: 10 }}>
              <View style={styles.photoBtnRow}>
                <TouchableOpacity
                  style={styles.photoBtn}
                  onPress={() => pickPhoto(true)}
                >
                  <Ionicons name="camera" size={18} color={colors.violet} />
                  <Text style={styles.photoBtnText}>Camera</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.photoBtn}
                  onPress={() => pickPhoto(false)}
                >
                  <Ionicons name="images" size={18} color={colors.teal} />
                  <Text style={styles.photoBtnText}>Gallery</Text>
                </TouchableOpacity>
              </View>

              {pickedImageUri && (
                <Image
                  source={{ uri: pickedImageUri }}
                  style={styles.previewImg}
                  resizeMode="cover"
                />
              )}

              <TextInput
                style={styles.input}
                placeholder='Optional note (e.g. "mess dal, 3 rotis, less oil")'
                placeholderTextColor={colors.textMuted}
                value={photoNote}
                onChangeText={setPhotoNote}
              />

              <TouchableOpacity
                style={[
                  styles.coralBtn,
                  (!pickedBase64 || analyzing) && { opacity: 0.55 },
                ]}
                onPress={handleAnalyzePhoto}
                disabled={!pickedBase64 || analyzing}
              >
                {analyzing ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.coralBtnText}>Analyze Photo</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* MODE: TEXT */}
          {mode === 'text' && (
            <View style={{ gap: 10 }}>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                placeholder='e.g. "3 roti, 100g rice, 1 katori chole, 10 almonds"'
                placeholderTextColor={colors.textMuted}
                multiline
                value={mealText}
                onChangeText={setMealText}
              />
              <Text style={styles.helperHint}>
                Uses multi-model AI + Serper web search, with instant offline smart-dictionary fallback. You can edit quantities before saving!
              </Text>
              <TouchableOpacity
                style={[styles.coralBtn, analyzing && { opacity: 0.6 }]}
                onPress={handleAnalyzeText}
                disabled={analyzing}
              >
                {analyzing ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.coralBtnText}>Parse & Review Meal</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* MODE: SELECT (140+ Pure Veg Indian/Punjabi/Mess Catalog) */}
          {mode === 'select' && (
            <View style={{ gap: 10 }}>
              <View style={styles.searchRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Search roti, paratha, dal, paneer, soya, palak..."
                  placeholderTextColor={colors.textMuted}
                  value={search}
                  onChangeText={setSearch}
                />
                <TouchableOpacity
                  style={styles.newFoodBtn}
                  onPress={() => setShowCustomModal(true)}
                >
                  <Ionicons name="add" size={20} color={colors.teal} />
                </TouchableOpacity>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.catChip,
                        active && styles.catChipActive,
                      ]}
                      onPress={() => setSelectedCategory(cat)}
                    >
                      <Text
                        style={[
                          styles.catChipText,
                          active && styles.catChipTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={{ gap: 8 }}>
                {visibleLibrary.slice(0, 18).map((item) => (
                  <View key={item.id} style={styles.foodRow}>
                    <TouchableOpacity
                      style={{ flex: 1 }}
                      onPress={() => handleOpenSelectConfirm(item)}
                    >
                      <Text style={styles.foodName}>{item.name}</Text>
                      <Text style={styles.foodMeta}>
                        {item.serving} • {item.calories} kcal • P {item.protein}g • Tap to edit qty
                      </Text>
                    </TouchableOpacity>
                    {item.is_custom === 1 && (
                      <TouchableOpacity
                        style={{ padding: 6 }}
                        onPress={async () => {
                          await deleteCustomFood(item.id);
                          loadLibrary(search);
                        }}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={16}
                          color={colors.textMuted}
                        />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={styles.plusCircle}
                      onPress={() => handleQuickAddFood(item)}
                    >
                      <Ionicons name="add" size={18} color={colors.teal} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* TODAY'S MEALS LIST (Tap any meal to edit afterwards!) */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.goalTopRow}>
            <Text style={styles.sectionTitle}>Today's Meals</Text>
            <Text style={styles.vitSub}>Tap any item to edit</Text>
          </View>
          {meals.length === 0 ? (
            <Text style={styles.emptyText}>
              Nothing logged yet — snap a photo, type your meal, or pick from the pure-veg list.
            </Text>
          ) : (
            <View style={{ gap: 10, marginTop: 6 }}>
              {meals.map((m) => (
                <TouchableOpacity
                  key={m.id}
                  style={styles.loggedMealRow}
                  onPress={() => setEditingMeal({ ...m })}
                >
                  <View style={styles.mealEmojiCircle}>
                    <Text style={{ fontSize: 20 }}>
                      {MEAL_EMOJI[m.meal_type] ?? '🍽️'}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.loggedType}>
                      {m.meal_type} • {m.quantity}
                    </Text>
                    <Text style={styles.loggedName}>{m.name}</Text>
                    <Text style={styles.loggedMeta}>
                      {m.calories} kcal • P {m.protein}g • C {m.carbs}g • F {m.fat}g
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.editPill}
                    onPress={() => setEditingMeal({ ...m })}
                  >
                    <Ionicons name="create-outline" size={16} color={colors.teal} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.deletePill}
                    onPress={() =>
                      Alert.alert(
                        'Delete meal?',
                        `Remove "${m.name}" (${m.calories} kcal) from today's log?`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => removeMeal(m.id),
                          },
                        ]
                      )
                    }
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={colors.rose}
                    />
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* PRE-ADD EDITABLE CONFIRMATION MODAL (with Servings -/+ Stepper) */}
      <Modal
        visible={showConfirmModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowConfirmModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Review & Adjust Before Adding</Text>
            <Text style={styles.modalSub}>
              via {draftProvider} • Change servings (e.g. 1 → 3 → 7) or edit macros
            </Text>
            {!!draftReasoning && (
              <View style={styles.reasoningBox}>
                <Ionicons name="sparkles" size={14} color={colors.teal} />
                <Text style={styles.reasoningText}>{draftReasoning}</Text>
              </View>
            )}
            <ScrollView style={{ maxHeight: 370, marginVertical: 12 }}>
              {draftItems.map((item, idx) => (
                <View key={idx} style={styles.draftBox}>
                  <View style={styles.draftTopRow}>
                    <TextInput
                      style={[styles.draftInputName, { flex: 1 }]}
                      value={item.name}
                      onChangeText={(v) => updateDraftField(idx, 'name', v)}
                    />
                    {draftItems.length > 1 && (
                      <TouchableOpacity onPress={() => removeDraftItem(idx)}>
                        <Ionicons name="close-circle" size={20} color={colors.rose} />
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={styles.stepperRow}>
                    <TextInput
                      style={[styles.draftInputQty, { flex: 1 }]}
                      value={item.quantity}
                      onChangeText={(v) => updateDraftField(idx, 'quantity', v)}
                      placeholder="Quantity"
                      placeholderTextColor={colors.textMuted}
                    />
                    <View style={styles.stepperControls}>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => stepDraftServings(idx, -1)}
                      >
                        <Text style={styles.stepBtnText}>−</Text>
                      </TouchableOpacity>
                      <Text style={styles.stepCount}>{item.servings}×</Text>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => stepDraftServings(idx, 1)}
                      >
                        <Text style={styles.stepBtnText}>+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.draftMacroRow}>
                    <MiniNumInput
                      label="kcal"
                      value={String(item.calories)}
                      onChange={(v) => updateDraftField(idx, 'calories', v)}
                    />
                    <MiniNumInput
                      label="P (g)"
                      value={String(item.protein)}
                      onChange={(v) => updateDraftField(idx, 'protein', v)}
                    />
                    <MiniNumInput
                      label="C (g)"
                      value={String(item.carbs)}
                      onChange={(v) => updateDraftField(idx, 'carbs', v)}
                    />
                    <MiniNumInput
                      label="F (g)"
                      value={String(item.fat)}
                      onChange={(v) => updateDraftField(idx, 'fat', v)}
                    />
                  </View>
                </View>
              ))}
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowConfirmModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.coralBtn, { flex: 1 }]}
                onPress={confirmAndSaveDrafts}
              >
                <Text style={styles.coralBtnText}>Add to {mealType}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* POST-ADD EDIT EXISTING MEAL MODAL */}
      <Modal
        visible={editingMeal !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setEditingMeal(null)}
      >
        <View style={styles.modalBackdrop}>
          {editingMeal && (
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Edit Logged Meal</Text>
              <Text style={styles.modalSub}>Update quantity, calories, or macros anytime</Text>
              <View style={{ gap: 10, marginVertical: 12 }}>
                <View style={styles.mealTypeRow}>
                  {MEAL_TYPES.map((mt) => (
                    <TouchableOpacity
                      key={mt}
                      style={[
                        styles.mealTypePill,
                        editingMeal.meal_type === mt && styles.mealTypePillActive,
                      ]}
                      onPress={() =>
                        setEditingMeal({ ...editingMeal, meal_type: mt })
                      }
                    >
                      <Text
                        style={[
                          styles.mealTypeText,
                          editingMeal.meal_type === mt && styles.mealTypeTextActive,
                        ]}
                      >
                        {mt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.input}
                  value={editingMeal.name}
                  onChangeText={(v) => setEditingMeal({ ...editingMeal, name: v })}
                  placeholder="Meal name"
                />
                <TextInput
                  style={styles.input}
                  value={editingMeal.quantity}
                  onChangeText={(v) =>
                    setEditingMeal({ ...editingMeal, quantity: v })
                  }
                  placeholder="Quantity"
                />
                <View style={styles.draftMacroRow}>
                  <MiniNumInput
                    label="kcal"
                    value={String(editingMeal.calories)}
                    onChange={(v) =>
                      setEditingMeal({ ...editingMeal, calories: Number(v) || 0 })
                    }
                  />
                  <MiniNumInput
                    label="P (g)"
                    value={String(editingMeal.protein)}
                    onChange={(v) =>
                      setEditingMeal({ ...editingMeal, protein: Number(v) || 0 })
                    }
                  />
                  <MiniNumInput
                    label="C (g)"
                    value={String(editingMeal.carbs)}
                    onChange={(v) =>
                      setEditingMeal({ ...editingMeal, carbs: Number(v) || 0 })
                    }
                  />
                  <MiniNumInput
                    label="F (g)"
                    value={String(editingMeal.fat)}
                    onChange={(v) =>
                      setEditingMeal({ ...editingMeal, fat: Number(v) || 0 })
                    }
                  />
                </View>
              </View>
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setEditingMeal(null)}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.coralBtn, { flex: 1 }]}
                  onPress={handleSaveEditedMeal}
                >
                  <Text style={styles.coralBtnText}>Save Changes</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* ADD CUSTOM FOOD MODAL */}
      <Modal
        visible={showCustomModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowCustomModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Personal Veg Food</Text>
            <Text style={styles.modalSub}>Saved locally for 1-tap offline logging</Text>
            <View style={{ gap: 10, marginVertical: 12 }}>
              <TextInput
                style={styles.input}
                placeholder="Food name (e.g. Mess Special Khichdi)"
                placeholderTextColor={colors.textMuted}
                value={customName}
                onChangeText={setCustomName}
              />
              <TextInput
                style={styles.input}
                placeholder="Serving (e.g. 1 bowl)"
                placeholderTextColor={colors.textMuted}
                value={customServing}
                onChangeText={setCustomServing}
              />
              <View style={styles.draftMacroRow}>
                <MiniNumInput label="kcal" value={customCal} onChange={setCustomCal} />
                <MiniNumInput label="P (g)" value={customP} onChange={setCustomP} />
                <MiniNumInput label="C (g)" value={customC} onChange={setCustomC} />
                <MiniNumInput label="F (g)" value={customF} onChange={setCustomF} />
              </View>
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowCustomModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.coralBtn, { flex: 1 }]}
                onPress={handleSaveCustomFood}
              >
                <Text style={styles.coralBtnText}>Save Food</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const MacroRingCard: React.FC<{
  label: string;
  grams: string;
  pct: number;
  color: string;
  track: string;
}> = ({ label, grams, pct, color, track }) => (
  <View style={[styles.macroCard, cardShadow]}>
    <Text style={styles.macroCardLbl}>{label}</Text>
    <Text style={styles.macroCardVal}>{grams}</Text>
    <ProgressRing
      size={48}
      strokeWidth={5}
      progress={pct / 100}
      color={color}
      trackColor={track}
    >
      <Text style={styles.macroCardPct}>{Math.min(999, pct)}%</Text>
    </ProgressRing>
  </View>
);

const VitPill: React.FC<{ label: string; val: string; low: boolean }> = ({
  label,
  val,
  low,
}) => (
  <View
    style={[
      styles.vitPill,
      { backgroundColor: low ? colors.coralSoft : colors.tealSoft },
    ]}
  >
    <Text style={styles.vitPillLbl}>{label}</Text>
    <Text
      style={[
        styles.vitPillVal,
        { color: low ? colors.coral : colors.teal },
      ]}
    >
      {val}
    </Text>
  </View>
);

const MiniNumInput: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
}> = ({ label, value, onChange }) => (
  <View style={{ flex: 1 }}>
    <Text style={styles.miniLbl}>{label}</Text>
    <TextInput
      style={styles.miniInput}
      value={value}
      onChangeText={onChange}
      keyboardType="decimal-pad"
    />
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.md, paddingBottom: 36, gap: 14 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { color: colors.text, fontSize: 24, fontWeight: '800' },
  headerSub: { color: colors.textSecondary, fontSize: 11, marginTop: 1 },
  keyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.tealSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  keyPillText: { color: colors.teal, fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 12,
  },
  goalTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  goalBig: { color: colors.text, fontSize: 26, fontWeight: '800', marginTop: 2 },
  goalProgressText: { color: colors.textMuted, fontSize: 13 },
  goalTrack: {
    height: 10,
    backgroundColor: colors.coralSoft,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  goalFill: { height: '100%', borderRadius: radius.full },
  macroGrid: { flexDirection: 'row', gap: 10 },
  macroCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
  },
  macroCardLbl: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  macroCardVal: { color: colors.text, fontSize: 17, fontWeight: '800' },
  macroCardPct: { color: colors.text, fontSize: 10, fontWeight: '800' },
  vitSub: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  vitChipsRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  vitPill: {
    flex: 1,
    minWidth: 56,
    borderRadius: radius.sm,
    paddingVertical: 7,
    alignItems: 'center',
  },
  vitPillLbl: { color: colors.textSecondary, fontSize: 10, fontWeight: '600' },
  vitPillVal: { fontSize: 12, fontWeight: '800', marginTop: 1 },
  miniAlert: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.coralSoft,
    borderRadius: radius.sm,
    padding: 9,
    alignItems: 'flex-start',
  },
  miniAlertText: { flex: 1, color: colors.text, fontSize: 11, lineHeight: 16 },
  mealTypeRow: { flexDirection: 'row', gap: 6 },
  mealTypePill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceSoft,
    alignItems: 'center',
  },
  mealTypePillActive: { backgroundColor: colors.ink },
  mealTypeText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  mealTypeTextActive: { color: '#FFFFFF', fontWeight: '700' },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.full,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.full,
  },
  modeTabActive: { backgroundColor: colors.teal },
  modeTabText: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  modeTabTextActive: { color: '#FFFFFF' },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  newFoodBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceSoft,
  },
  catChipActive: { backgroundColor: colors.ink },
  catChipText: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  catChipTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  multilineInput: { minHeight: 82, textAlignVertical: 'top' },
  helperHint: { color: colors.textSecondary, fontSize: 11, lineHeight: 16 },
  photoBtnRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.md,
    paddingVertical: 13,
  },
  photoBtnText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  previewImg: { width: '100%', height: 180, borderRadius: radius.md },
  coralBtn: {
    backgroundColor: colors.coral,
    borderRadius: radius.full,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coralBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.md,
    padding: 12,
    gap: 8,
  },
  foodName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  foodMeta: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  plusCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: 13 },
  loggedMealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.md,
    padding: 12,
    gap: 10,
  },
  mealEmojiCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loggedType: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  loggedName: { color: colors.text, fontSize: 14, fontWeight: '800' },
  loggedMeta: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  editPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.roseSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(22,26,29,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
  },
  modalTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
  modalSub: { color: colors.textSecondary, fontSize: 12, marginTop: 3 },
  reasoningBox: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: colors.tealSoft,
    borderRadius: radius.sm,
    padding: 10,
    marginTop: 8,
  },
  reasoningText: {
    flex: 1,
    color: colors.text,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
  },
  draftBox: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 10,
    gap: 8,
  },
  draftTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  draftInputName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 4,
  },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  draftInputQty: { color: colors.textSecondary, fontSize: 12 },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stepBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { color: colors.teal, fontSize: 16, fontWeight: '800' },
  stepCount: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
    minWidth: 26,
    textAlign: 'center',
  },
  draftMacroRow: { flexDirection: 'row', gap: 8 },
  miniLbl: {
    color: colors.textMuted,
    fontSize: 10,
    marginBottom: 3,
    fontWeight: '600',
  },
  miniInput: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 7,
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  cancelBtn: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceSoft,
    alignItems: 'center',
  },
  cancelBtnText: { color: colors.textSecondary, fontWeight: '700' },
});

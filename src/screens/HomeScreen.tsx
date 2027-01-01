import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { AppLogo } from '../components/AppLogo';
import { ProgressRing } from '../components/ProgressRing';
import { BarChart } from '../components/BarChart';
import { calculateBMI, formatShortDay } from '../utils/nutritionMath';
import { cardShadow, colors, radius, spacing } from '../theme';

interface HomeScreenProps {
  navigation: any;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ navigation }) => {
  const { loading, profile, plan, stepRecord, totals, alerts, weeklyData, today } =
    useHealth();

  if (loading || !profile || !plan) {
    return (
      <SafeAreaView style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.teal} />
      </SafeAreaView>
    );
  }

  const calRatio = Math.min(
    1,
    totals.calories / Math.max(1, plan.adjustedCalorieTarget)
  );
  const stepRatio = Math.min(
    1,
    stepRecord.steps / Math.max(1, profile.step_goal)
  );
  const overallPct = Math.round(((calRatio + stepRatio) / 2) * 100);
  const remainingKcal = Math.max(
    0,
    plan.adjustedCalorieTarget - totals.calories
  );
  const { bmi } = calculateBMI(profile.weight_kg, profile.height_cm);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Logo + Personalized Greeting Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <AppLogo size={42} />
            <View>
              <Text style={styles.greeting}>Hi, {profile.name} 👋</Text>
              <Text style={styles.subGreeting}>
                Pure Veg • Ready to crush your goals?
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={[styles.iconBtn, cardShadow]}
            onPress={() => navigation.navigate('Settings')}
            accessibilityLabel="Profile and AI Settings"
          >
            <Ionicons name="settings-outline" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* FRONT-PAGE GOAL BANNER (Weight Goal + BMI) */}
        <TouchableOpacity
          style={[styles.goalBanner, cardShadow]}
          activeOpacity={0.9}
          onPress={() => navigation.navigate('Monitor')}
        >
          <View style={styles.goalLeft}>
            <View style={styles.limePill}>
              <Text style={styles.limePillText}>YOUR GOAL</Text>
            </View>
            <Text style={styles.goalMain}>
              {profile.weight_kg} kg → {profile.target_weight_kg} kg
            </Text>
            <Text style={styles.goalSub}>
              BMI {bmi} • {plan.adjustedCalorieTarget} kcal/day target
            </Text>
          </View>
          <View style={styles.goalArrow}>
            <Ionicons name="calendar-outline" size={18} color={colors.ink} />
          </View>
        </TouchableOpacity>

        {/* TODAY'S PROGRESS HERO CARD */}
        <TouchableOpacity
          style={[styles.card, cardShadow]}
          activeOpacity={0.9}
          onPress={() => navigation.navigate('Activity')}
        >
          <Text style={styles.cardHeading}>Today's Progress</Text>
          <View style={styles.progressRow}>
            <ProgressRing
              size={104}
              strokeWidth={11}
              progress={overallPct / 100}
              color={colors.teal}
              trackColor={colors.tealSoft}
            >
              <Text style={styles.ringPct}>{overallPct}%</Text>
              <Text style={styles.ringCaption}>daily score</Text>
            </ProgressRing>

            <View style={styles.metricsList}>
              <MetricBullet
                color={colors.coral}
                label="Calories"
                value={`${totals.calories} kcal`}
              />
              <MetricBullet
                color={colors.teal}
                label="Steps"
                value={stepRecord.steps.toLocaleString()}
              />
              <MetricBullet
                color={colors.violet}
                label="Protein"
                value={`${Math.round(totals.protein)} / ${plan.proteinGrams}g`}
              />
              <MetricBullet
                color={colors.amber}
                label="Left today"
                value={`${remainingKcal} kcal`}
              />
            </View>
          </View>

          {alerts.length > 0 && (
            <View style={styles.alertStrip}>
              <Ionicons name="warning" size={14} color={colors.coral} />
              <Text style={styles.alertStripText} numberOfLines={1}>
                {alerts[0].message} — tap Activity for vitamin report
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {/* QUICK LOG FOOD (Image / Text / Select) */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.cardHeading}>Log a Meal</Text>
            <TouchableOpacity
              onPress={() =>
                navigation.navigate('Calories', { initialMode: 'select' })
              }
            >
              <Text style={styles.seeAll}>Open Nutrition →</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.logRow}>
            <TouchableOpacity
              style={[styles.logTile, { backgroundColor: colors.violetSoft }]}
              onPress={() =>
                navigation.navigate('Calories', { initialMode: 'image' })
              }
            >
              <View style={styles.logIconCircle}>
                <Ionicons name="camera" size={20} color={colors.violet} />
              </View>
              <Text style={styles.logTileTitle}>Photo AI</Text>
              <Text style={styles.logTileSub}>Snap meal</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.logTile, { backgroundColor: colors.coralSoft }]}
              onPress={() =>
                navigation.navigate('Calories', { initialMode: 'text' })
              }
            >
              <View style={styles.logIconCircle}>
                <Ionicons
                  name="chatbubble-ellipses"
                  size={20}
                  color={colors.coral}
                />
              </View>
              <Text style={styles.logTileTitle}>Type Meal</Text>
              <Text style={styles.logTileSub}>AI + Web</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.logTile, { backgroundColor: colors.tealSoft }]}
              onPress={() =>
                navigation.navigate('Calories', { initialMode: 'select' })
              }
            >
              <View style={styles.logIconCircle}>
                <Ionicons name="list" size={20} color={colors.teal} />
              </View>
              <Text style={styles.logTileTitle}>Veg List</Text>
              <Text style={styles.logTileSub}>140+ foods</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* WEEKLY ACTIVITY BAR CHART */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.cardHeading}>Weekly Activity</Text>
            <Text style={styles.mutedSmall}>
              Goal: {(profile.step_goal / 1000).toFixed(0)}k steps
            </Text>
          </View>
          <View style={{ marginTop: 14 }}>
            <BarChart
              data={weeklyData.map((d) => ({
                label: formatShortDay(d.date),
                value: d.steps,
                highlight: d.date === today,
              }))}
              goal={profile.step_goal}
              color={colors.teal}
              height={96}
            />
          </View>
        </View>

        {/* QUICK ACTIONS 2x2 GRID */}
        <Text style={styles.gridTitle}>Quick Actions</Text>
        <View style={styles.actionGrid}>
          <QuickActionCard
            title="Activity & Steps"
            subtitle={`${stepRecord.steps.toLocaleString()} steps`}
            icon="footsteps"
            iconColor={colors.teal}
            badgeBg={colors.tealSoft}
            onPress={() => navigation.navigate('Activity')}
          />
          <QuickActionCard
            title="Body Monitor"
            subtitle="Weight & calendar"
            icon="calendar"
            iconColor={colors.blue}
            badgeBg={colors.blueSoft}
            onPress={() => navigation.navigate('Monitor')}
          />
          <QuickActionCard
            title="Fitness Plan"
            subtitle={`${plan.baseCalorieTarget} kcal base`}
            icon="flag"
            iconColor={colors.coral}
            badgeBg={colors.coralSoft}
            onPress={() => navigation.navigate('Plan')}
          />
          <QuickActionCard
            title="AI Coach"
            subtitle="Full veg advisor"
            icon="sparkles"
            iconColor={colors.violet}
            badgeBg={colors.violetSoft}
            onPress={() => navigation.navigate('Coach')}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const MetricBullet: React.FC<{
  color: string;
  label: string;
  value: string;
}> = ({ color, label, value }) => (
  <View style={styles.metricItem}>
    <View style={styles.metricLeft}>
      <View style={[styles.bulletDot, { backgroundColor: color }]} />
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
    <Text style={styles.metricValue}>{value}</Text>
  </View>
);

const QuickActionCard: React.FC<{
  title: string;
  subtitle: string;
  icon: any;
  iconColor: string;
  badgeBg: string;
  onPress: () => void;
}> = ({ title, subtitle, icon, iconColor, badgeBg, onPress }) => (
  <TouchableOpacity
    style={[styles.actionCard, cardShadow]}
    activeOpacity={0.85}
    onPress={onPress}
  >
    <View style={[styles.actionIconWrap, { backgroundColor: badgeBg }]}>
      <Ionicons name={icon} size={20} color={iconColor} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={styles.actionTitle}>{title}</Text>
      <Text style={styles.actionSub} numberOfLines={1}>
        {subtitle}
      </Text>
    </View>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  loadingWrap: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    padding: spacing.md,
    paddingBottom: 32,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  greeting: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subGreeting: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 1,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  goalLeft: { gap: 3 },
  limePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.lime,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    marginBottom: 2,
  },
  limePillText: { color: colors.ink, fontSize: 10, fontWeight: '800' },
  goalMain: { color: '#FFFFFF', fontSize: 19, fontWeight: '800' },
  goalSub: { color: '#9CA3AF', fontSize: 12 },
  goalArrow: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  cardHeading: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seeAll: {
    color: colors.teal,
    fontSize: 12,
    fontWeight: '700',
  },
  mutedSmall: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    marginTop: 14,
  },
  ringPct: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
  },
  ringCaption: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  metricsList: {
    flex: 1,
    gap: 9,
  },
  metricItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  bulletDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  metricLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  metricValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  alertStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.coralSoft,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 14,
  },
  alertStripText: {
    flex: 1,
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  logRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  logTile: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 5,
  },
  logIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  logTileTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  logTileSub: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  gridTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
    marginBottom: -4,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  actionCard: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
    gap: 11,
  },
  actionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  actionSub: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
});

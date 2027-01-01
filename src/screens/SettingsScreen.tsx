import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { AppLogo } from '../components/AppLogo';
import {
  DEFAULT_PRIORITY,
  DiagnosticKey,
  getProviderDiagnostics,
  loadAIConfig,
  ProviderDiagnostic,
  saveAIConfig,
} from '../services/aiConfig';
import {
  PROVIDER_META,
  testProviderConnection,
} from '../services/aiOrchestrator';
import { AIProviderId } from '../types';
import { cardShadow, colors, radius, spacing } from '../theme';

export const SettingsScreen: React.FC = () => {
  const { profile, saveProfile } = useHealth();

  const [displayName, setDisplayName] = useState('');
  const [groqKey, setGroqKey] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [openrouterKey, setOpenrouterKey] = useState('');
  const [serperKey, setSerperKey] = useState('');
  const [priority, setPriority] = useState<AIProviderId[]>(DEFAULT_PRIORITY);
  const [testing, setTesting] = useState<AIProviderId | 'serper' | null>(null);
  const [verifyingAll, setVerifyingAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const [diagnostics, setDiagnostics] = useState<
    Record<DiagnosticKey, ProviderDiagnostic>
  >(() => getProviderDiagnostics());

  const refreshDiagnostics = () => setDiagnostics(getProviderDiagnostics());

  useEffect(() => {
    if (profile) setDisplayName(profile.name);
  }, [profile]);

  useEffect(() => {
    loadAIConfig().then((cfg) => {
      setGroqKey(cfg.groqKey);
      setGeminiKey(cfg.geminiKey);
      setOpenrouterKey(cfg.openrouterKey);
      setSerperKey(cfg.serperKey);
      setPriority(cfg.priority);
    });
  }, []);

  const getKey = (id: AIProviderId) => {
    if (id === 'groq') return groqKey;
    if (id === 'gemini') return geminiKey;
    return openrouterKey;
  };

  const setKey = (id: AIProviderId, val: string) => {
    if (id === 'groq') setGroqKey(val);
    else if (id === 'gemini') setGeminiKey(val);
    else setOpenrouterKey(val);
  };

  const movePriority = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= priority.length) return;
    const next = [...priority];
    [next[index], next[target]] = [next[target], next[index]];
    setPriority(next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveAIConfig({
        groqKey,
        geminiKey,
        openrouterKey,
        serperKey,
        priority,
      });
      if (profile) {
        const { id: _id, ...rest } = profile;
        await saveProfile({
          ...rest,
          name: displayName.trim() || 'Friend',
        });
      }
      Alert.alert(
        'Saved Securely',
        'Your name and multi-model AI + Serper keys are saved locally.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (id: AIProviderId | 'serper') => {
    setTesting(id);
    try {
      const key = id === 'serper' ? serperKey : getKey(id);
      const msg = await testProviderConnection(id, key);
      refreshDiagnostics();
      Alert.alert('API Key Verified', msg);
    } catch (err: any) {
      refreshDiagnostics();
      Alert.alert('Verification Failed', err?.message || 'Check your API key.');
    } finally {
      setTesting(null);
    }
  };

  const handleVerifyAll = async () => {
    setVerifyingAll(true);
    const targets: (AIProviderId | 'serper')[] = [
      'groq',
      'gemini',
      'openrouter',
      'serper',
    ];
    let okCount = 0;
    let totalChecked = 0;
    for (const id of targets) {
      const key = id === 'serper' ? serperKey : getKey(id);
      if (!key.trim()) continue;
      totalChecked++;
      try {
        await testProviderConnection(id, key);
        okCount++;
      } catch {
        // recorded in diagnostics
      }
      refreshDiagnostics();
    }
    setVerifyingAll(false);
    Alert.alert(
      'Verification Complete',
      `${okCount} of ${totalChecked} configured API keys verified live. Check each provider badge below for exact details.`
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Personal Profile Card */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.profileRow}>
            <AppLogo size={46} />
            <View style={{ flex: 1 }}>
              <Text style={styles.priorityTag}>Personal Profile</Text>
              <Text style={styles.subText}>
                Pure Vegetarian • Shown on your Home dashboard
              </Text>
            </View>
          </View>
          <TextInput
            style={styles.input}
            placeholder="Your Name (e.g. Parth)"
            placeholderTextColor={colors.textMuted}
            value={displayName}
            onChangeText={setDisplayName}
          />
        </View>

        <View style={styles.infoBanner}>
          <Ionicons name="shield-checkmark" size={20} color={colors.teal} />
          <Text style={styles.infoText}>
            Agentic Multi-Model Waterfall: Silently cascades across Groq, Gemini, OpenRouter, and your offline pure-veg dictionary. Tap "Verify All Keys" to confirm live connectivity anytime.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.verifyAllBtn}
          onPress={handleVerifyAll}
          disabled={verifyingAll || testing !== null}
        >
          {verifyingAll ? (
            <ActivityIndicator size="small" color={colors.ink} />
          ) : (
            <Ionicons name="checkmark-done-circle" size={18} color={colors.ink} />
          )}
          <Text style={styles.verifyAllText}>
            {verifyingAll ? 'Verifying All API Keys...' : 'Verify All API Keys Now'}
          </Text>
        </TouchableOpacity>

        {/* Multi-Model LLM Providers */}
        {priority.map((id, idx) => {
          const meta = PROVIDER_META[id];
          const val = getKey(id);
          return (
            <View key={id} style={[styles.card, cardShadow]}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.priorityTag}>
                    #{idx + 1} • {meta.label}
                  </Text>
                  <Text style={styles.subText}>{meta.subtitle}</Text>
                  <Text style={styles.urlText}>Free key: {meta.signupUrl}</Text>
                </View>

                <View style={styles.orderBtns}>
                  <TouchableOpacity
                    style={[styles.orderBtn, idx === 0 && { opacity: 0.3 }]}
                    onPress={() => movePriority(idx, -1)}
                    disabled={idx === 0}
                  >
                    <Ionicons name="arrow-up" size={16} color={colors.text} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.orderBtn,
                      idx === priority.length - 1 && { opacity: 0.3 },
                    ]}
                    onPress={() => movePriority(idx, 1)}
                    disabled={idx === priority.length - 1}
                  >
                    <Ionicons name="arrow-down" size={16} color={colors.text} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  placeholder={`Paste ${meta.label} API key`}
                  placeholderTextColor={colors.textMuted}
                  value={val}
                  onChangeText={(v) => setKey(id, v)}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                />
                <TouchableOpacity
                  style={styles.testBtn}
                  onPress={() => handleTest(id)}
                  disabled={testing !== null}
                >
                  {testing === id ? (
                    <ActivityIndicator size="small" color={colors.teal} />
                  ) : (
                    <Text style={styles.testBtnText}>Test</Text>
                  )}
                </TouchableOpacity>
              </View>
              <StatusBadge diag={diagnostics[id]} hasKey={val.trim().length > 0} />
            </View>
          );
        })}

        {/* Serper.dev Web Search API Key */}
        <View style={[styles.card, cardShadow]}>
          <View>
            <Text style={styles.priorityTag}>Serper.dev Web Search (Optional)</Text>
            <Text style={styles.subText}>
              Enables live Google search for unfamiliar/branded foods & AI Coach grounding
            </Text>
            <Text style={styles.urlText}>Free 2,500 searches: serper.dev</Text>
          </View>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              placeholder="Paste Serper API key"
              placeholderTextColor={colors.textMuted}
              value={serperKey}
              onChangeText={setSerperKey}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <TouchableOpacity
              style={styles.testBtn}
              onPress={() => handleTest('serper')}
              disabled={testing !== null}
            >
              {testing === 'serper' ? (
                <ActivityIndicator size="small" color={colors.teal} />
              ) : (
                <Text style={styles.testBtnText}>Test</Text>
              )}
            </TouchableOpacity>
          </View>
          <StatusBadge
            diag={diagnostics.serper}
            hasKey={serperKey.trim().length > 0}
          />
        </View>

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSave}
          disabled={saving}
        >
          <Text style={styles.saveBtnText}>
            {saving ? 'Saving...' : 'Save Profile & AI Keys'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const StatusBadge: React.FC<{
  diag: ProviderDiagnostic;
  hasKey: boolean;
}> = ({ diag, hasKey }) => {
  const bg =
    diag.status === 'ok'
      ? colors.tealSoft
      : diag.status === 'warn'
      ? colors.amberSoft
      : diag.status === 'error'
      ? colors.roseSoft
      : colors.surfaceSoft;
  const fg =
    diag.status === 'ok'
      ? colors.teal
      : diag.status === 'warn'
      ? colors.amber
      : diag.status === 'error'
      ? colors.rose
      : colors.textSecondary;
  const label = !hasKey
    ? 'No key configured'
    : diag.status === 'idle'
    ? 'Key loaded (ready — tap Test to verify)'
    : `${diag.message}${diag.updatedAt ? ` (${diag.updatedAt})` : ''}`;
  return (
    <View style={[styles.statusBar, { backgroundColor: bg }]}>
      <View style={[styles.statusDot, { backgroundColor: fg }]} />
      <Text style={[styles.statusText, { color: fg }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.md, paddingBottom: 40, gap: 14 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoBanner: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: colors.tealSoft,
    borderRadius: radius.md,
    padding: 14,
    alignItems: 'flex-start',
  },
  infoText: { flex: 1, color: colors.text, fontSize: 12, lineHeight: 18 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  priorityTag: { color: colors.text, fontSize: 15, fontWeight: '800' },
  subText: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  urlText: { color: colors.teal, fontSize: 11, fontWeight: '700', marginTop: 3 },
  orderBtns: { flexDirection: 'row', gap: 6 },
  orderBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 13,
  },
  testBtn: {
    backgroundColor: colors.tealSoft,
    borderRadius: radius.sm,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  testBtnText: { color: colors.teal, fontWeight: '800', fontSize: 13 },
  saveBtn: {
    backgroundColor: colors.ink,
    borderRadius: radius.full,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  verifyAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.lime,
    borderRadius: radius.full,
    paddingVertical: 12,
  },
  verifyAllText: { color: colors.ink, fontWeight: '800', fontSize: 14 },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { flex: 1, fontSize: 11, fontWeight: '700' },
});

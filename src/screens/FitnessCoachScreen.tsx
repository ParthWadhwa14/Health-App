import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import {
  addCoachMessage,
  clearCoachMessages,
  getCoachMessages,
} from '../db/database';
import { askFitnessCoach } from '../services/aiOrchestrator';
import { CoachMessage } from '../types';
import { cardShadow, colors, radius, spacing } from '../theme';

const QUICK_PROMPTS = [
  'Am I on track today with my calories, steps & protein?',
  'Suggest a high-protein pure-veg mess dinner for tonight',
  'Check my vitamin & mineral deficiencies today',
  'Review my weekly steps & weight progress',
];

export const FitnessCoachScreen: React.FC<{ navigation: any }> = ({
  navigation,
}) => {
  const { getDailyContext } = useHealth();
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList>(null);

  useEffect(() => {
    getCoachMessages().then(setMessages);
  }, []);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;

    const context = getDailyContext();
    if (!context) return;

    setInput('');
    setSending(true);
    try {
      const userMsg = await addCoachMessage('user', text);
      setMessages((prev) => [...prev, userMsg]);

      const res = await askFitnessCoach(text, context, messages);
      const botMsg = await addCoachMessage(
        'assistant',
        res.reply,
        res.providerLabel
      );
      setMessages((prev) => [...prev, botMsg]);
    } catch (err: any) {
      Alert.alert(
        'Fitness Coach Needs an API Key',
        'Add at least one free Groq, Gemini, or OpenRouter key in Settings to activate the multi-model AI Coach.',
        [
          {
            text: 'Configure Free Keys',
            onPress: () => navigation.navigate('Settings'),
          },
          { text: 'OK' },
        ]
      );
    } finally {
      setSending(false);
    }
  };

  const handleClear = () => {
    Alert.alert('Clear chat?', 'Remove all previous coach messages?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          await clearCoachMessages();
          setMessages([]);
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={10}
      >
        <View style={styles.header}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.headerTitle}>Fitness Coach</Text>
            <Text style={styles.headerSub} numberOfLines={2}>
              Pure-veg advisor • Meals, vitamins, weekly steps & weight
            </Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.iconBtn, cardShadow]}
              onPress={() => navigation.navigate('Settings')}
            >
              <Ionicons name="key-outline" size={18} color={colors.teal} />
            </TouchableOpacity>
            {messages.length > 0 && (
              <TouchableOpacity
                style={[styles.iconBtn, cardShadow]}
                onPress={handleClear}
              >
                <Ionicons name="trash-outline" size={18} color={colors.rose} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.chatList}
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: true })
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <View style={styles.coachIcon}>
                <Ionicons name="sparkles" size={28} color={colors.violet} />
              </View>
              <Text style={styles.emptyTitle}>Agentic Veg Fitness Coach</Text>
              <Text style={styles.emptySub}>
                Powered by multi-model AI cascade + Serper web search. Reads your live diet, vitamins, 7-day steps, and weight history.
              </Text>
              <View style={styles.promptGrid}>
                {QUICK_PROMPTS.map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.promptChip, cardShadow]}
                    onPress={() => handleSend(p)}
                  >
                    <Text style={styles.promptChipText}>{p}</Text>
                    <Ionicons
                      name="arrow-forward"
                      size={15}
                      color={colors.teal}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          }
          renderItem={({ item }) => {
            const isUser = item.role === 'user';
            return (
              <View
                style={[
                  styles.bubble,
                  isUser ? styles.userBubble : [styles.botBubble, cardShadow],
                ]}
              >
                <Text
                  style={[
                    styles.bubbleText,
                    isUser && { color: '#FFFFFF', fontWeight: '600' },
                  ]}
                >
                  {item.content}
                </Text>
                {!isUser && item.provider && (
                  <Text style={styles.providerTag}>via {item.provider}</Text>
                )}
              </View>
            );
          }}
        />

        {sending && (
          <View style={styles.typingRow}>
            <ActivityIndicator size="small" color={colors.teal} />
            <Text style={styles.typingText}>
              Analyzing your meals, vitamins & steps...
            </Text>
          </View>
        )}

        <View style={styles.inputBar}>
          <TextInput
            style={styles.textInput}
            placeholder="Ask your Fitness Coach..."
            placeholderTextColor={colors.textMuted}
            value={input}
            onChangeText={setInput}
            multiline
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              (!input.trim() || sending) && { opacity: 0.45 },
            ]}
            onPress={() => handleSend()}
            disabled={!input.trim() || sending}
          >
            <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: 12,
  },
  headerTitle: { color: colors.text, fontSize: 24, fontWeight: '800' },
  headerSub: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatList: { padding: spacing.md, gap: 10, flexGrow: 1 },
  emptyWrap: {
    alignItems: 'center',
    paddingTop: 24,
    paddingHorizontal: 8,
    gap: 10,
  },
  coachIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.violetSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
  emptySub: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  promptGrid: { width: '100%', gap: 10, marginTop: 10 },
  promptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  promptChipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
    paddingRight: 8,
  },
  bubble: {
    maxWidth: '85%',
    borderRadius: radius.lg,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  userBubble: { alignSelf: 'flex-end', backgroundColor: colors.ink },
  botBubble: { alignSelf: 'flex-start', backgroundColor: colors.surface },
  bubbleText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  providerTag: {
    color: colors.teal,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 6,
  },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingBottom: 6,
  },
  typingText: { color: colors.textSecondary, fontSize: 12 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  textInput: {
    flex: 1,
    maxHeight: 100,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.full,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

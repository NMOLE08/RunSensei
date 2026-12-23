import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState, type PropsWithChildren } from 'react';
import {
  ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useAuth } from '@/features/auth/AuthProvider';
import type { CoachId } from '@/domain/coachSelection';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { colors, fontFamily } from '@/features/auth/AuthBrand';
import { useCoachChat } from './useCoachChat';
import { confirmCoachReplyReport } from './reportCoachReply';
import { ChatEvidenceCards, EvidenceLinks, FactCards } from './ChatEvidenceCards';

const portraits = {
  moss: {
    name: 'Moss',
    hello: require('../../../assets/coaches/moss-hi-still.webp'),
    thinking: require('../../../assets/coaches/moss-taking-notes-still.webp'),
  },
  jett: {
    name: 'Jett',
    hello: require('../../../assets/coaches/jett-hi-still.webp'),
    thinking: require('../../../assets/coaches/jett-taking-notes-still.webp'),
  },
};

const prompts = [
  { label: 'Review my last run', question: 'Review my last run' },
  { label: 'Weekly trends', question: 'Compare my last two weeks' },
  { label: 'Next workout', question: "What's my next workout?" },
  { label: 'Consistency', question: 'How consistent have I been?' },
];

function ChatButton({ label, onPress, disabled, primary }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.textButton, primary && styles.primaryButton, disabled && styles.disabled, pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.actionLabel, primary && styles.onAccent]}>{label}</Text>
    </Pressable>
  );
}

function ChatCard({ children }: PropsWithChildren) {
  return <View style={styles.card}>{children}</View>;
}

export default function ChatScreen() {
  const ownerId = useAuth().user?.id ?? null;
  const selectedCoach = useSelectedCoach();
  return <TextConversation key={JSON.stringify([ownerId, selectedCoach])} ownerId={ownerId} selectedCoach={selectedCoach} />;
}

function TextConversation({ ownerId, selectedCoach }: { ownerId: string | null; selectedCoach: CoachId | null }) {
  const chat = useCoachChat(ownerId, selectedCoach);
  const coach = portraits[selectedCoach ?? chat.evidence?.context.coach ?? 'moss'];
  const [showHistory, setShowHistory] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [openedAt] = useState(Date.now);
  const scroll = useRef<ScrollViewInstance>(null);
  const nearBottom = useRef(false);
  const draft = chat.active?.draft ?? '';
  const canAsk = Boolean(chat.active && chat.consent.enabled && !chat.busy);
  const sendDisabled = !chat.busy && (!canAsk || !draft.trim());
  const runCount = chat.evidence?.activities.filter(activity => activity.mode === 'run').length ?? 0;

  function scrollToTop() {
    nearBottom.current = false;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function openConversation(id?: string) {
    setShowHistory(false);
    setExportError(null);
    scrollToTop();
    void chat.select(id);
  }

  function send(text?: string) {
    nearBottom.current = true;
    void chat.send(text);
  }

  function remove() {
    Alert.alert(
      'Delete this conversation?',
      'Removes it from this phone and queues deletion of its cloud message content. Your runs and plans are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => { void chat.remove(); } },
      ],
    );
  }

  async function exportConversation() {
    if (!chat.active || !ownerId) return;
    let file: File | null = null;
    try {
      setExportError(null);
      file = new File(Paths.cache, `torto-chat-${chat.active.id}.json`);
      file.write(JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), conversation: chat.active }, null, 2));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Export Torto conversation' });
      } else {
        setExportError('File sharing is unavailable on this device.');
      }
    } catch {
      setExportError('This conversation could not be exported.');
    } finally {
      if (file?.exists) file.delete();
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to Home"
            onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/'); }}
            style={({ pressed }) => [styles.circleButton, pressed && styles.pressed]}
          >
            <Text style={styles.icon}>‹</Text>
          </Pressable>
          <View style={styles.toolbarTitle}>
            <Text accessibilityRole="header" style={styles.coachName}>Text chat</Text>
            <Text style={styles.caption}>With {coach.name}</Text>
          </View>
          {chat.phase === 'ready' && (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Saved conversations"
                accessibilityState={{ expanded: showHistory }}
                onPress={() => { setShowHistory(!showHistory); scrollToTop(); }}
                style={({ pressed }) => [styles.historyButton, showHistory && styles.historySelected, pressed && styles.pressed]}
              >
                <Text style={styles.actionLabel}>Chats</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="New conversation"
                onPress={() => openConversation()}
                style={({ pressed }) => [styles.circleButton, styles.newButton, pressed && styles.pressed]}
              >
                <Text style={styles.actionIcon}>+</Text>
              </Pressable>
            </>
          )}
        </View>

        <ScrollView
          ref={scroll}
          style={styles.fill}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          onScroll={({ nativeEvent: event }) => {
            nearBottom.current = event.contentOffset.y + event.layoutMeasurement.height >= event.contentSize.height - 100;
          }}
          scrollEventThrottle={100}
          onContentSizeChange={() => { if (nearBottom.current) scroll.current?.scrollToEnd({ animated: false }); }}
        >
          {chat.phase !== 'ready' ? (
            <ChatCard>
              <Text style={styles.sectionTitle}>{chat.phase === 'loading' ? 'Opening chat…' : 'Chat needs attention'}</Text>
              {chat.phase === 'loading' && <ActivityIndicator color={inkOrange} />}
              {chat.error && <Text accessibilityRole="alert" style={styles.body}>{chat.error}</Text>}
              {chat.phase === 'unavailable' && <ChatButton label="Try again" primary onPress={() => { void chat.reload(); }} />}
            </ChatCard>
          ) : (
            <>
              {showHistory && (
                <ChatCard>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>Your conversations</Text>
                  {chat.conversations.map(conversation => {
                    const selected = conversation.id === chat.active?.id;
                    return (
                      <Pressable
                        key={conversation.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => openConversation(conversation.id)}
                        style={styles.historyRow}
                      >
                        <Text numberOfLines={2} style={[styles.body, selected && styles.actionLabel]}>{conversation.title}</Text>
                        <Text style={styles.caption}>{new Date(conversation.updatedAt).toLocaleDateString()}</Text>
                      </Pressable>
                    );
                  })}
                  {chat.hasMoreConversations && (
                    <ChatButton label="Load older conversations" onPress={() => { void chat.loadMoreConversations(); }} />
                  )}
                  {chat.active && <View style={styles.actions}>
                    <ChatButton label="Export" onPress={() => { void exportConversation(); }} />
                    <ChatButton label="Delete" onPress={remove} />
                  </View>}
                  {chat.consent.enabled && (
                    <ChatButton label="Turn cloud coaching off" onPress={() => { scrollToTop(); void chat.setConsent(false); }} />
                  )}
                </ChatCard>
              )}

              {chat.active?.messages.length === 0 ? (
                <View style={styles.hero}>
                  <View style={styles.heroCopy}>
                    <Text accessibilityRole="header" style={styles.heroTitle}>Ask {coach.name}</Text>
                    <Text style={styles.body}>Talk through your runs or plan your next workout.</Text>
                  </View>
                  <View style={styles.portrait} accessible={false}>
                    <View style={styles.portraitBackdrop} />
                    <Image source={coach.hello} style={styles.portraitImage} resizeMode="contain" />
                  </View>
                </View>
              ) : (
                <View style={styles.coachLine}>
                  <Image accessible={false} source={coach.hello} style={styles.smallPortrait} resizeMode="contain" />
                  <Text style={styles.sectionTitle}>{coach.name}</Text>
                </View>
              )}

              {!chat.consent.enabled && (
                <ChatCard>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>Cloud coaching</Text>
                  <Text style={styles.body}>
                    Torto sends your message, recent chat, and training context to Google Cloud to generate a reply.
                    Context may include workouts, feedback, and health concerns you shared.
                  </Text>
                  <ChatButton label="Allow and enable chat" primary onPress={() => { void chat.setConsent(true); }} />
                </ChatCard>
              )}

              {chat.evidence && (
                <View style={styles.card}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showContext }}
                    onPress={() => setShowContext(!showContext)}
                    style={styles.contextRow}
                  >
                    <Text style={styles.contextTitle}>Running context</Text>
                    <Text style={styles.caption}>{runCount} {runCount === 1 ? 'run' : 'runs'}</Text>
                    <Text style={styles.actionIcon}>{showContext ? '−' : '+'}</Text>
                  </Pressable>
                  {showContext && (
                    <>
                      <ChatEvidenceCards evidence={chat.evidence} />
                      <ChatButton label="Refresh running data" disabled={chat.busy} onPress={() => { void chat.refreshEvidence(); }} />
                    </>
                  )}
                </View>
              )}

              {chat.consent.enabled && chat.active?.messages.length === 0 && (
                <View style={styles.actions}>
                  {prompts.map(prompt => (
                    <ChatButton key={prompt.label} label={prompt.label} disabled={!canAsk} onPress={() => send(prompt.question)} />
                  ))}
                </View>
              )}

              {chat.active?.messages.map(message => (
                <View key={message.id} style={[styles.bubble, message.role === 'user' ? styles.userBubble : styles.assistantBubble]}>
                  <Text selectable style={styles.messageText}>{message.text}</Text>
                  {ownerId && message.role === 'assistant' && message.state === 'complete' && !!message.text.trim() && (
                    <ChatButton label="Report reply" onPress={() => confirmCoachReplyReport(ownerId, 'text', message.id, message.text)} />
                  )}
                  {message.answer && message.evidence && (
                    <>
                      <FactCards evidence={message.evidence} ids={message.answer.factIds} />
                      <EvidenceLinks evidence={message.evidence} ids={message.answer.sourceIds} routes={message.sourceRoutes} />
                      {message.answer.suggestedQuestions.map(question => (
                        <ChatButton key={question} label={question} disabled={!canAsk} onPress={() => send(question)} />
                      ))}
                    </>
                  )}
                  {message.state === 'cancelled' && <Text style={styles.caption}>Cancelled on this phone. A reply won’t be added.</Text>}
                  {message.state === 'failed' && (
                    <>
                      <Text style={styles.error}>{message.error}</Text>
                      <ChatButton
                        label={message.freshAttemptRequired || (message.evidence && openedAt - message.evidence.capturedAtMs > 86400000)
                          ? 'Try as a new request' : 'Check saved reply'}
                        disabled={!canAsk}
                        onPress={() => {
                          nearBottom.current = true;
                          if (message.freshAttemptRequired || (message.evidence && Date.now() - message.evidence.capturedAtMs > 86400000)) send(message.text);
                          else void chat.send(undefined, message);
                        }}
                      />
                    </>
                  )}
                </View>
              ))}

              {chat.busy && (chat.streamingText ? (
                <View style={[styles.bubble, styles.assistantBubble]}>
                  <Text style={styles.messageText}>{chat.streamingText}</Text>
                </View>
              ) : (
                <View style={styles.thinking}>
                  <Image accessible={false} source={coach.thinking} style={styles.thinkingPortrait} resizeMode="contain" />
                  <Text accessibilityLiveRegion="polite" style={styles.caption}>{coach.name} is reviewing your context…</Text>
                </View>
              ))}
              {chat.error && !chat.active?.messages.some(message => message.error === chat.error) && (
                <Text accessibilityRole="alert" style={styles.error}>{chat.error}</Text>
              )}
              {chat.cleanupPending && (
                <ChatCard>
                  <Text style={styles.body}>Cloud deletion is pending. Reconnect to finish removing message content.</Text>
                  <ChatButton label="Retry cloud deletion" onPress={() => { void chat.retryCleanup(); }} />
                </ChatCard>
              )}
              {exportError && <Text accessibilityRole="alert" style={styles.error}>{exportError}</Text>}
            </>
          )}
        </ScrollView>

        {chat.phase === 'ready' && chat.consent.enabled && (
          <View style={styles.composerFooter}>
            <View style={styles.composer}>
              <TextInput
                accessibilityLabel="Message your coach"
                placeholder={`Message ${coach.name}…`}
                placeholderTextColor={colors.muted}
                value={draft}
                onChangeText={chat.setDraft}
                multiline
                maxLength={3000}
                style={styles.input}
                editable={!!chat.active}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={chat.busy ? 'Cancel reply' : 'Send message'}
                accessibilityState={{ disabled: sendDisabled }}
                disabled={sendDisabled}
                onPress={() => { if (chat.busy) chat.cancel(); else send(); }}
                style={({ pressed }) => [styles.send, sendDisabled && styles.sendDisabled, pressed && styles.pressed]}
              >
                {chat.busy
                  ? <View style={styles.stopIcon} />
                  : <Text style={[styles.sendArrow, sendDisabled && styles.actionLabel]}>↑</Text>}
              </Pressable>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const inkOrange = '#AC3B13';
const peach = '#FCE7DA';
const hairline = '#EAE2D9';

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.porcelain },
  fill: { flex: 1 },
  toolbar: {
    width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  circleButton: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.white, borderWidth: 1, borderColor: hairline,
  },
  newButton: { backgroundColor: peach, borderColor: peach },
  icon: { color: colors.ink, fontFamily, fontSize: 32, lineHeight: 35, marginTop: -3 },
  actionIcon: { color: inkOrange, fontFamily, fontSize: 23, lineHeight: 27 },
  toolbarTitle: { flex: 1, gap: 1 },
  coachName: { color: colors.ink, fontFamily, fontSize: 22, fontWeight: '700', letterSpacing: -0.6 },
  historyButton: { minHeight: 44, justifyContent: 'center', borderRadius: 22, paddingHorizontal: 14 },
  historySelected: { backgroundColor: peach },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, paddingTop: 10, gap: 12 },
  hero: {
    borderRadius: 28, minHeight: 152, backgroundColor: peach,
    flexDirection: 'row', alignItems: 'center', paddingLeft: 20, overflow: 'hidden',
  },
  heroCopy: { flex: 1, paddingVertical: 16, gap: 6 },
  heroTitle: { color: colors.ink, fontFamily, fontSize: 28, fontWeight: '700', letterSpacing: -0.8 },
  portrait: { width: '38%', maxWidth: 172, height: 148, alignItems: 'center', justifyContent: 'center' },
  portraitBackdrop: { position: 'absolute', width: 104, height: 104, borderRadius: 52, backgroundColor: '#F9D2B9' },
  portraitImage: { width: '100%', height: 140 },
  smallPortrait: { width: 38, height: 48 },
  coachLine: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  card: { backgroundColor: colors.white, borderRadius: 22, borderWidth: 1, borderColor: hairline, padding: 16, gap: 10 },
  sectionTitle: { color: colors.ink, fontFamily, fontSize: 17, lineHeight: 22, fontWeight: '700' },
  body: { color: colors.muted, fontFamily, fontSize: 15, lineHeight: 21 },
  caption: { flexShrink: 1, color: colors.muted, fontFamily, fontSize: 13, lineHeight: 18 },
  error: { color: colors.error, fontFamily, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  textButton: {
    alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center', minHeight: 44,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 22, backgroundColor: colors.warmWhite,
    borderColor: hairline, borderWidth: 1,
  },
  primaryButton: { alignSelf: 'stretch', backgroundColor: inkOrange, borderColor: inkOrange },
  actionLabel: { color: inkOrange, fontFamily, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  onAccent: { color: colors.white },
  contextRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  contextTitle: { flex: 1, color: colors.ink, fontFamily, fontSize: 15, fontWeight: '600' },
  historyRow: { minHeight: 44, justifyContent: 'center', gap: 4, borderBottomWidth: 1, borderBottomColor: hairline },
  bubble: { padding: 14, gap: 8, borderRadius: 22, maxWidth: '94%' },
  userBubble: { alignSelf: 'flex-end', backgroundColor: peach, borderBottomRightRadius: 6 },
  assistantBubble: { alignSelf: 'flex-start', backgroundColor: colors.white, borderWidth: 1, borderColor: hairline, borderBottomLeftRadius: 6 },
  messageText: { color: colors.ink, fontFamily, fontSize: 16, lineHeight: 24 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  thinkingPortrait: { width: 35, height: 46 },
  composerFooter: {
    width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16,
    paddingTop: 8, paddingBottom: 8, backgroundColor: colors.porcelain,
  },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 4, padding: 4,
    borderRadius: 28, borderWidth: 1, borderColor: hairline, backgroundColor: colors.white,
  },
  input: { flex: 1, minHeight: 44, maxHeight: 132, paddingVertical: 11, paddingHorizontal: 12, color: colors.ink, fontFamily, fontSize: 16, lineHeight: 22 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: inkOrange, alignItems: 'center', justifyContent: 'center' },
  sendDisabled: { backgroundColor: peach },
  sendArrow: { color: colors.white, fontFamily, fontSize: 22, lineHeight: 26, fontWeight: '600' },
  stopIcon: { width: 13, height: 13, borderRadius: 3, backgroundColor: colors.white },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.72 },
});

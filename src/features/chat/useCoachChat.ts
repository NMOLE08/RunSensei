import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { ChatEvidence } from '../../../supabase/functions/_shared/coachChat';
import { openChatRepository, loadChatEvidence, type ChatEvidenceBundle } from './chatEvidence';
import { ChatRepository, newChatId, type ChatConversation, type ChatMessage } from './chatRepository';
import { canPublishChatReply, type ChatTicket } from './chatLifecycle';
import { ChatRequestError, deleteCloudConversation, sendCoachChat } from './chatClient';
import { posthog } from '@/config/posthog';

type State = { ownerId: string | null; phase: 'loading' | 'ready' | 'unavailable'; conversations: ChatConversation[]; hasMoreConversations: boolean; active: ChatConversation | null; evidence: ChatEvidence | null; consent: { enabled: boolean; revision: number }; busy: boolean; error: string | null; cleanupPending: boolean; streamingText: string };
const initial = (ownerId: string | null): State => ({ ownerId, phase: 'loading', conversations: [], hasMoreConversations: false, active: null, evidence: null, consent: { enabled: false, revision: 0 }, busy: false, streamingText: '', error: null, cleanupPending: false });
const interrupted = (c: ChatConversation): ChatConversation => ({ ...c, messages: c.messages.map(m => m.state === 'sending' ? { ...m, state: 'failed', error: 'This request was interrupted. Retry it to check for a saved reply.' } : m) });

export function useCoachChat(ownerId: string | null) {
  const [state, setState] = useState<State>(() => initial(ownerId));
  const current = useRef(state); const owner = useRef(ownerId);
  const epoch = useRef(0); const repository = useRef<ChatRepository | null>(null);
  const pending = useRef<{ ticket: ChatTicket; controller: AbortController; messageId: string } | null>(null);
  const cachedEvidence = useRef<{ ownerId: string; bundle: ChatEvidenceBundle } | null>(null);
  const focusGeneration = useRef(0);
  const update = (patch: Partial<State>) => { current.current = { ...current.current, ...patch }; setState(current.current); };
  const matches = (ticket: ChatTicket) => canPublishChatReply(ticket, { ownerId: owner.current ?? '', conversationId: current.current.active?.id ?? '', consentRevision: current.current.consent.revision, epoch: epoch.current }, current.current.consent.enabled);
  const clearEvidenceCache = () => { cachedEvidence.current = null; ++focusGeneration.current; };

  const flushDeletes = async (repo: ChatRepository) => {
    let failed = false;
    for (const id of await repo.pendingDeletes()) {
      if (owner.current !== repo.ownerId) return;
      try { await deleteCloudConversation(repo.ownerId, id); await repo.acknowledgeDelete(id); } catch { failed = true; }
    }
    if (owner.current === repo.ownerId) update({ cleanupPending: failed });
  };

  const reload = async () => {
    const generation = ++epoch.current; const focus = focusGeneration.current; pending.current?.controller.abort(); pending.current = null;
    repository.current = null; update(initial(owner.current)); const id = owner.current; if (!id) return;
    try {
      const repo = await openChatRepository(id); const [list, consent, bundle] = await Promise.all([repo.list(), repo.readConsent(), loadChatEvidence(id).catch(() => null)]);
      if (owner.current !== id || epoch.current !== generation) return;
      const conversations = list; const active = (list[0] ? await repo.load(list[0].id) : null) ?? await repo.create();
      if (owner.current !== id || epoch.current !== generation) return;
      repository.current = repo; if (bundle && focusGeneration.current === focus) cachedEvidence.current = { ownerId: id, bundle };
      update({ phase: 'ready', conversations: conversations.length ? conversations : [active], hasMoreConversations: list.length === 30, active: interrupted(active), consent, evidence: bundle?.evidence ?? null, error: bundle ? null : 'Running context is unavailable. Your saved conversations remain readable; refresh data before sending.' });
      void flushDeletes(repo).catch(() => { if (owner.current === id) update({ cleanupPending: true }); });
    } catch { if (owner.current === id && epoch.current === generation) update({ phase: 'unavailable', error: 'Chat storage or running data could not be opened. Your runs have not been changed.' }); }
  };
  useLayoutEffect(() => { owner.current = ownerId; ++epoch.current; clearEvidenceCache(); pending.current?.controller.abort(); pending.current = null; }, [ownerId]);
  useEffect(() => { void reload(); return () => { ++epoch.current; pending.current?.controller.abort(); pending.current = null; }; }, [ownerId]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => () => { clearEvidenceCache(); }, []));
  useEffect(() => { const subscription = AppState.addEventListener('change', next => { if (next !== 'active') clearEvidenceCache(); }); return () => subscription.remove(); }, []);

  const setDraft = (draft: string) => {
    const repo = repository.current, active = current.current.active;
    if (!repo || repo.ownerId !== owner.current || !active) return;
    update({ active: { ...active, draft: draft.slice(0, 3000) } });
    void repo.saveDraft(active.id, draft).catch(() => { if (owner.current === repo.ownerId) update({ error: 'This draft could not be saved on your phone.' }); });
  };
  const cancel = () => {
    ++epoch.current; const p = pending.current; pending.current = null; p?.controller.abort();
    const active = current.current.active, repo = repository.current;
    if (p && active && repo && repo.ownerId === owner.current) {
      const messages = active.messages.map(m => m.id === p.messageId ? { ...m, state: 'cancelled' as const, error: undefined } : m);
      update({ active: { ...active, messages }, busy: false, streamingText: '', error: null });
      void repo.saveMessages(active.id, messages, current.current.consent.revision).catch(() => undefined);
    } else update({ busy: false, streamingText: '' });
  };
  const setConsent = async (enabled: boolean) => {
    cancel(); const repo = repository.current; if (!repo || repo.ownerId !== owner.current) return;
    if (!enabled) clearEvidenceCache();
    const generation = epoch.current; update({ consent: { ...current.current.consent, enabled: false }, error: null });
    try { const consent = await repo.setConsent(enabled); if (owner.current === repo.ownerId && epoch.current === generation) update({ consent }); }
    catch { if (owner.current === repo.ownerId) update({ error: 'Cloud coaching preference could not be saved. Sending stays disabled.' }); }
  };
  const select = async (id?: string) => {
    cancel(); const repo = repository.current; if (!repo || repo.ownerId !== owner.current) return;
    const generation = epoch.current;
    try { const active = id ? await repo.load(id) : await repo.create(); const conversations = await repo.list(); if (owner.current === repo.ownerId && epoch.current === generation) update({ active: active ? interrupted(active) : null, conversations, hasMoreConversations: conversations.length === 30, error: null }); }
    catch { if (owner.current === repo.ownerId) update({ error: 'This conversation could not be opened.' }); }
  };
  const remove = async () => {
    cancel(); const repo = repository.current, active = current.current.active; if (!repo || !active || repo.ownerId !== owner.current) return;
    const generation = epoch.current;
    try { await repo.remove(active.id); if (owner.current !== repo.ownerId) return; if (epoch.current === generation) await select(); await flushDeletes(repo); }
    catch { if (owner.current === repo.ownerId) update({ error: 'Conversation removal could not finish. Reopen Chat to retry.' }); }
  };
  const refreshEvidence = async () => {
    const id = owner.current; if (!id || current.current.busy) return;
    const focus = focusGeneration.current;
    try { const bundle = await loadChatEvidence(id); if (owner.current === id) { if (focusGeneration.current === focus) cachedEvidence.current = { ownerId: id, bundle }; update({ evidence: bundle.evidence, error: null }); } }
    catch { if (owner.current === id) update({ error: 'Running data could not be refreshed.' }); }
  };

  const send = async (text?: string, retry?: ChatMessage) => {
    const s = current.current, repo = repository.current, active = s.active;
    if (!repo || repo.ownerId !== owner.current || !active || !s.consent.enabled || s.busy) return;
    const message = (retry?.text ?? text ?? active.draft).trim(); if (!message || message.length > 3000) return;
    if (active.messages.length >= 98 && !retry) { update({ error: 'This conversation is full. Start a new conversation.' }); return; }
    const controller = new AbortController(); const ticket: ChatTicket = { ownerId: repo.ownerId, conversationId: active.id, consentRevision: s.consent.revision, epoch: ++epoch.current };
    const focusAt = focusGeneration.current;
    const userMessage: ChatMessage = retry ? { ...retry, state: 'sending', error: undefined } : { id: newChatId(), requestId: newChatId(), role: 'user', text: message, createdAt: new Date().toISOString(), state: 'sending' };
    let messages: ChatMessage[] = retry ? active.messages.map(m => m.id === retry.id ? userMessage : m) : [...active.messages, userMessage];
    pending.current = { ticket, controller, messageId: userMessage.id }; update({ busy: true, streamingText: '', error: null, active: { ...active, messages, draft: !text && !retry ? '' : active.draft } });
    if (!text && !retry) void repo.saveDraft(active.id, '').catch(() => undefined);
    try {
      const cached = cachedEvidence.current;
      const reusable = !retry?.evidence && cached && cached.ownerId === repo.ownerId && Date.now() - cached.bundle.evidence.capturedAtMs < 60000 ? cached.bundle : null;
      const bundle = retry?.evidence ? { evidence: retry.evidence, sourceRoutes: retry.sourceRoutes ?? {} } : reusable ?? await loadChatEvidence(repo.ownerId);
      if (!retry?.evidence && !reusable && focusGeneration.current === focusAt && matches(ticket)) cachedEvidence.current = { ownerId: repo.ownerId, bundle };
      const { evidence, sourceRoutes } = bundle;
      if (!matches(ticket)) return;
      userMessage.evidence = evidence; userMessage.sourceRoutes = sourceRoutes;
      messages = retry ? active.messages.map(m => m.id === retry.id ? userMessage : m) : [...active.messages, userMessage];
      if (!await repo.saveMessages(active.id, messages, ticket.consentRevision) || !matches(ticket)) return;
      update({ active: { ...current.current.active!, messages, title: messages[0]?.text.slice(0, 70) || active.title }, evidence });
      const answer = await sendCoachChat(repo.ownerId, { conversationId: active.id, requestId: userMessage.requestId!, message, evidence }, controller.signal, text => { if (matches(ticket)) update({ streamingText: text }); });
      if (!matches(ticket)) return;
      posthog?.capture('coach_chat_message_sent', { is_retry: Boolean(retry), message_length: message.length });
      const complete: ChatMessage[] = [...messages.map(m => m.id === userMessage.id ? { ...m, state: 'complete' as const } : m), { id: newChatId(), requestId: userMessage.requestId, role: 'assistant', text: answer.paragraphs.join('\n\n'), createdAt: new Date().toISOString(), state: 'complete', answer, evidence, sourceRoutes }];
      if (!await repo.saveMessages(active.id, complete, ticket.consentRevision) || !matches(ticket)) return;
      const conversations = await repo.list(); if (!matches(ticket)) return;
      update({ streamingText: '', active: { ...current.current.active!, messages: complete }, conversations, hasMoreConversations: conversations.length === 30 });
    } catch (caught) {
      if (!matches(ticket)) return;
      const error = caught instanceof Error ? caught.message : 'Chat could not finish. Check your connection.';
      const freshAttemptRequired = caught instanceof ChatRequestError && ['request_failed', 'invalid_evidence', 'coach_unavailable', 'request_conflict', 'coach_not_deployed'].includes(caught.code);
      const failed = messages.map(m => m.id === userMessage.id ? { ...m, state: 'failed' as const, error, freshAttemptRequired } : m);
      if (failed.length) { await repo.saveMessages(active.id, failed, ticket.consentRevision).catch(() => false); if (matches(ticket)) update({ active: { ...current.current.active!, messages: failed } }); }
      if (matches(ticket)) update({ error, ...(!failed.length ? { active: { ...current.current.active!, draft: message } } : {}) });
    } finally { if (matches(ticket)) { pending.current = null; update({ busy: false, streamingText: '' }); } }
  };
  const loadMoreConversations = async () => {
    const repo = repository.current; if (!repo || owner.current !== repo.ownerId) return;
    try { const more = await repo.list(30, current.current.conversations.length);
      if (owner.current === repo.ownerId) update({ conversations: [...current.current.conversations, ...more.filter(m => !current.current.conversations.some(c => c.id === m.id))], hasMoreConversations: more.length === 30 });
    } catch { if (owner.current === repo.ownerId) update({ error: 'Older conversations could not be loaded. Try again.' }); }
  };
  return { ...(state.ownerId === ownerId ? state : initial(ownerId)), reload, setDraft, cancel, setConsent, select, remove, refreshEvidence, send, loadMoreConversations, retryCleanup: async () => { if (repository.current) await flushDeletes(repository.current); } };
}

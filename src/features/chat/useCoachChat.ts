import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatEvidence } from '../../../supabase/functions/_shared/coachChat';
import { openChatRepository, loadChatEvidence } from './chatEvidence';
import { ChatRepository, newChatId, type ChatConversation, type ChatMessage } from './chatRepository';
import { canPublishChatReply, type ChatTicket } from './chatLifecycle';
import { deleteCloudConversation, sendCoachChat } from './chatClient';

type State = { ownerId: string | null; phase: 'loading' | 'ready' | 'unavailable'; conversations: ChatConversation[]; active: ChatConversation | null; evidence: ChatEvidence | null; consent: { enabled: boolean; revision: number }; busy: boolean; error: string | null; cleanupPending: boolean };
const initial = (ownerId: string | null): State => ({ ownerId, phase: 'loading', conversations: [], active: null, evidence: null, consent: { enabled: false, revision: 0 }, busy: false, error: null, cleanupPending: false });
const interrupted = (c: ChatConversation): ChatConversation => ({ ...c, messages: c.messages.map(m => m.state === 'sending' ? { ...m, state: 'failed', error: 'This request was interrupted. Retry it to check for a saved reply.' } : m) });

export function useCoachChat(ownerId: string | null) {
  const [state, setState] = useState<State>(() => initial(ownerId));
  const current = useRef(state); const owner = useRef(ownerId);
  const epoch = useRef(0); const repository = useRef<ChatRepository | null>(null);
  const pending = useRef<{ ticket: ChatTicket; controller: AbortController; messageId: string } | null>(null);
  const update = (patch: Partial<State>) => { current.current = { ...current.current, ...patch }; setState(current.current); };
  const matches = (ticket: ChatTicket) => canPublishChatReply(ticket, { ownerId: owner.current ?? '', conversationId: current.current.active?.id ?? '', consentRevision: current.current.consent.revision, epoch: epoch.current }, current.current.consent.enabled);

  const flushDeletes = async (repo: ChatRepository) => {
    let failed = false;
    for (const id of await repo.pendingDeletes()) {
      if (owner.current !== repo.ownerId) return;
      try { await deleteCloudConversation(repo.ownerId, id); await repo.acknowledgeDelete(id); } catch { failed = true; }
    }
    if (owner.current === repo.ownerId) update({ cleanupPending: failed });
  };

  const reload = async () => {
    const generation = ++epoch.current; pending.current?.controller.abort(); pending.current = null;
    repository.current = null; update(initial(owner.current)); const id = owner.current; if (!id) return;
    try {
      const repo = await openChatRepository(id); const [list, consent, evidence] = await Promise.all([repo.list(), repo.readConsent(), loadChatEvidence(id)]);
      if (owner.current !== id || epoch.current !== generation) return;
      const conversations = list.map(interrupted); const active = conversations[0] ?? await repo.create();
      if (owner.current !== id || epoch.current !== generation) return;
      repository.current = repo; update({ phase: 'ready', conversations: conversations.length ? conversations : [active], active, consent, evidence });
      void flushDeletes(repo).catch(() => { if (owner.current === id) update({ cleanupPending: true }); });
    } catch { if (owner.current === id && epoch.current === generation) update({ phase: 'unavailable', error: 'Chat storage or running data could not be opened. Your runs have not been changed.' }); }
  };
  useLayoutEffect(() => { owner.current = ownerId; ++epoch.current; pending.current?.controller.abort(); pending.current = null; }, [ownerId]);
  useEffect(() => { void reload(); return () => { ++epoch.current; pending.current?.controller.abort(); pending.current = null; }; }, [ownerId]); // eslint-disable-line react-hooks/exhaustive-deps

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
      update({ active: { ...active, messages }, busy: false, error: null });
      void repo.saveMessages(active.id, messages, current.current.consent.revision).catch(() => undefined);
    } else update({ busy: false });
  };
  const setConsent = async (enabled: boolean) => {
    cancel(); const repo = repository.current; if (!repo || repo.ownerId !== owner.current) return;
    const generation = epoch.current; update({ consent: { ...current.current.consent, enabled: false }, error: null });
    try { const consent = await repo.setConsent(enabled); if (owner.current === repo.ownerId && epoch.current === generation) update({ consent }); }
    catch { if (owner.current === repo.ownerId) update({ error: 'Cloud coaching preference could not be saved. Sending stays disabled.' }); }
  };
  const select = async (id?: string) => {
    cancel(); const repo = repository.current; if (!repo || repo.ownerId !== owner.current) return;
    const generation = epoch.current;
    try { const active = id ? await repo.load(id) : await repo.create(); const conversations = await repo.list(); if (owner.current === repo.ownerId && epoch.current === generation) update({ active: active ? interrupted(active) : null, conversations: conversations.map(interrupted), error: null }); }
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
    try { const evidence = await loadChatEvidence(id); if (owner.current === id) update({ evidence, error: null }); }
    catch { if (owner.current === id) update({ error: 'Running data could not be refreshed.' }); }
  };

  const send = async (text?: string, retry?: ChatMessage) => {
    const s = current.current, repo = repository.current, active = s.active;
    if (!repo || repo.ownerId !== owner.current || !active || !s.consent.enabled || s.busy) return;
    const message = (retry?.text ?? text ?? active.draft).trim(); if (!message || message.length > 3000) return;
    if (active.messages.length >= 98 && !retry) { update({ error: 'This conversation is full. Start a new conversation.' }); return; }
    const controller = new AbortController(); const ticket: ChatTicket = { ownerId: repo.ownerId, conversationId: active.id, consentRevision: s.consent.revision, epoch: ++epoch.current };
    const userMessage: ChatMessage = retry ? { ...retry, state: 'sending', error: undefined } : { id: newChatId(), requestId: newChatId(), role: 'user', text: message, createdAt: new Date().toISOString(), state: 'sending' };
    pending.current = { ticket, controller, messageId: userMessage.id }; update({ busy: true, error: null });
    let messages: ChatMessage[] = [];
    try {
      const evidence = retry?.evidence ?? await loadChatEvidence(repo.ownerId);
      if (!matches(ticket)) return;
      userMessage.evidence = evidence;
      messages = retry ? active.messages.map(m => m.id === retry.id ? userMessage : m) : [...active.messages, userMessage];
      if (!await repo.saveMessages(active.id, messages, ticket.consentRevision) || !matches(ticket)) return;
      await repo.saveDraft(active.id, ''); if (!matches(ticket)) return;
      update({ active: { ...active, messages, draft: '', title: messages[0]?.text.slice(0, 70) || active.title }, evidence });
      const answer = await sendCoachChat(repo.ownerId, { conversationId: active.id, requestId: userMessage.requestId!, message, evidence }, controller.signal);
      if (!matches(ticket)) return;
      const complete: ChatMessage[] = [...messages.map(m => m.id === userMessage.id ? { ...m, state: 'complete' as const } : m), { id: newChatId(), role: 'assistant', text: answer.paragraphs.join('\n\n'), createdAt: new Date().toISOString(), state: 'complete', answer, evidence }];
      if (!await repo.saveMessages(active.id, complete, ticket.consentRevision) || !matches(ticket)) return;
      const conversations = await repo.list(); if (!matches(ticket)) return;
      update({ active: { ...current.current.active!, messages: complete }, conversations });
    } catch (caught) {
      if (!matches(ticket)) return;
      const error = caught instanceof Error ? caught.message : 'Chat could not finish. Check your connection.';
      const failed = messages.map(m => m.id === userMessage.id ? { ...m, state: 'failed' as const, error } : m);
      if (failed.length) { await repo.saveMessages(active.id, failed, ticket.consentRevision).catch(() => false); if (matches(ticket)) update({ active: { ...current.current.active!, messages: failed } }); }
      if (matches(ticket)) update({ error, ...(!failed.length ? { active: { ...current.current.active!, draft: message } } : {}) });
    } finally { if (matches(ticket)) { pending.current = null; update({ busy: false }); } }
  };
  return { ...(state.ownerId === ownerId ? state : initial(ownerId)), reload, setDraft, cancel, setConsent, select, remove, refreshEvidence, send, retryCleanup: async () => { if (repository.current) await flushDeletes(repository.current); } };
}

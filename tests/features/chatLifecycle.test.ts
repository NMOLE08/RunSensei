import { canPublishChatReply } from '@/features/chat/chatLifecycle';
const ticket = { ownerId: 'one', conversationId: 'chat-a', consentRevision: 2, epoch: 7 };
test('accepts only the same account, conversation, consent and request generation', () => {
  expect(canPublishChatReply(ticket, ticket, true)).toBe(true);
  expect(canPublishChatReply(ticket, { ...ticket, ownerId: 'two' }, true)).toBe(false);
  expect(canPublishChatReply(ticket, { ...ticket, conversationId: 'chat-b' }, true)).toBe(false);
  expect(canPublishChatReply(ticket, { ...ticket, consentRevision: 3 }, true)).toBe(false);
  expect(canPublishChatReply(ticket, { ...ticket, epoch: 8 }, true)).toBe(false);
  expect(canPublishChatReply(ticket, ticket, false)).toBe(false);
});

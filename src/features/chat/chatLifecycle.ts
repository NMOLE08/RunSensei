export type ChatTicket = { ownerId: string; conversationId: string; consentRevision: number; epoch: number };
export function canPublishChatReply(ticket: ChatTicket, current: ChatTicket, enabled: boolean): boolean {
  return enabled && ticket.ownerId === current.ownerId && ticket.conversationId === current.conversationId && ticket.consentRevision === current.consentRevision && ticket.epoch === current.epoch;
}

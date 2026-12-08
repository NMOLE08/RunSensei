import { reconcileReminders, type LocalNotifications } from '@/services/reminders/reconcile';
import type { SessionAssignment } from '@/domain/training/entities';

const session: SessionAssignment = { id: 'assignment-1', logicalSessionId: 'session-1', revisionId: 'revision-1', plannedDate: '2026-10-25', phase: 'base', role: 'easy', prescriptionJson: '{}' };
const fake = (granted = true) => { const scheduled: string[] = []; const cancelled: string[] = []; const api: LocalNotifications = { requestPermissionsAsync: async () => ({ granted }), schedule: async () => { const id = `native-${scheduled.length}`; scheduled.push(id); return id; }, cancel: async (id) => { cancelled.push(id); } }; return { api, scheduled, cancelled }; };

describe('local reminder reconciliation', () => {
  it('is idempotent and cancels reminders when recommendations become incompatible', async () => { const first = fake(); const scheduled = await reconcileReminders(first.api, { remindersEnabled: true, recommendationState: 'active', sessions: [session], existing: [], timezone: 'Asia/Calcutta', today: '2026-10-24' }); expect(scheduled.scheduled).toHaveLength(1); const second = fake(); const repeated = await reconcileReminders(second.api, { remindersEnabled: true, recommendationState: 'active', sessions: [session], existing: scheduled.records, timezone: 'Asia/Calcutta', today: '2026-10-24' }); expect(repeated.scheduled).toHaveLength(0); const suppressed = await reconcileReminders(second.api, { remindersEnabled: true, recommendationState: 'needs_review', sessions: [session], existing: repeated.records, timezone: 'Asia/Calcutta', today: '2026-10-24' }); expect(suppressed.cancelled).toHaveLength(1); expect(second.cancelled).toEqual(['native-0']); });
  it('does not block planning or create records when permission is denied', async () => { const denied = fake(false); const result = await reconcileReminders(denied.api, { remindersEnabled: true, recommendationState: 'active', sessions: [session], existing: [], timezone: 'Asia/Calcutta', today: '2026-10-24' }); expect(result.permissionDenied).toBe(true); expect(result.records).toEqual([]); });
});

test('changing reminder time replaces the native schedule without duplicate record IDs', async () => {
  const api=fake(); const first=await reconcileReminders(api.api,{remindersEnabled:true,recommendationState:'active',sessions:[session],existing:[],timezone:'Asia/Kolkata',today:'2026-10-24'});
  const next=fake();const changed=await reconcileReminders(next.api,{remindersEnabled:true,recommendationState:'active',sessions:[session],existing:first.records,timezone:'Asia/Kolkata',today:'2026-10-24',localTime:'06:30'});
  expect(next.cancelled).toHaveLength(1);expect(changed.records).toHaveLength(1);expect(changed.records[0].localTime).toBe('06:30');
});
test('does not schedule past times or completed sessions', async () => {
  const api=fake(); const result=await reconcileReminders(api.api,{remindersEnabled:true,recommendationState:'active',sessions:[session],existing:[],timezone:'UTC',today:'2026-10-25',nowMs:Date.parse('2026-10-25T10:00:00Z')});
  expect(result.scheduled).toHaveLength(0);
  const resolved=await reconcileReminders(api.api,{remindersEnabled:true,recommendationState:'active',sessions:[session],existing:[],timezone:'UTC',today:'2026-10-24',resolvedSessionIds:['session-1']});
  expect(resolved.scheduled).toHaveLength(0);
});
test('permission revocation cancels existing app-owned alerts', async () => {
  const first=await reconcileReminders(fake().api,{remindersEnabled:true,recommendationState:'active',sessions:[session],existing:[],timezone:'UTC',today:'2026-10-24'});
  const denied=fake(false);const next=await reconcileReminders(denied.api,{remindersEnabled:true,recommendationState:'active',sessions:[session],existing:first.records,timezone:'UTC',today:'2026-10-24'});
  expect(next.permissionDenied).toBe(true);expect(denied.cancelled).toEqual(['native-0']);expect(next.records[0].currentState).toBe('cancelled');
});

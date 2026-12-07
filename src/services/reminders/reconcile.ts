import type { ReminderRecord, SessionAssignment } from '@/domain/training/entities';
import { reminderInstant, validReminderClock } from '@/domain/reminderClock';

export interface LocalNotifications {
  requestPermissionsAsync(): Promise<{ granted: boolean }>;
  schedule(session: SessionAssignment, timezone: string, localTime?: string): Promise<string>;
  cancel(nativeId: string): Promise<void>;
  isCurrent?(nativeId: string): boolean;
  deliveryState?(nativeId: string): Promise<string>;
}
export interface ReminderReconcileInput { remindersEnabled: boolean; recommendationState: 'active' | 'needs_review' | 'health_hold'; sessions: SessionAssignment[]; existing: ReminderRecord[]; timezone: string; today: string; horizonDays?: number; localTime?: string; nowMs?: number; resolvedSessionIds?: readonly string[]; }
export interface ReminderReconcileResult { records: ReminderRecord[]; scheduled: string[]; cancelled: string[]; permissionDenied: boolean; }

export async function reconcileReminders(api: LocalNotifications, input: ReminderReconcileInput): Promise<ReminderReconcileResult> {
  const localTime=input.localTime??'09:00'; if(!validReminderClock(localTime))throw new Error('Choose a valid reminder time.');
  const horizon=input.horizonDays??14, latest=new Date(`${input.today}T00:00:00Z`); latest.setUTCDate(latest.getUTCDate()+horizon);
  const resolved=new Set(input.resolvedSessionIds??[]), now=input.nowMs??Date.parse(`${input.today}T00:00:00Z`);
  let desired=input.remindersEnabled&&input.recommendationState==='active'?input.sessions.filter(s=>{
    const date=new Date(`${s.plannedDate}T00:00:00Z`);
    return date>=new Date(`${input.today}T00:00:00Z`)&&date<=latest&&!resolved.has(s.logicalSessionId)&&!/^rest(?:[ _-]day)?$|^recovery(?:[ _-]day)?$/i.test(s.role);
  }):[];
  let permissionDenied=false;
  if(desired.length){const permission=await api.requestPermissionsAsync();permissionDenied=!permission.granted;if(permissionDenied)desired=[];}
  const key=(s:{sessionId:string;revisionId:string})=>JSON.stringify([s.sessionId,s.revisionId]);
  const desiredKeys=new Set(desired.map(s=>key({sessionId:s.logicalSessionId,revisionId:s.revisionId})));
  const scheduled:string[]=[],cancelled:string[]=[],records=new Map<string,ReminderRecord>();
  for(const record of input.existing){
    const native=record.nativeNotificationId;
    const unknown=native&&api.deliveryState?await api.deliveryState(native)==='unknown':false;
    if(!desiredKeys.has(key(record))||record.timezone!==input.timezone||record.localTime!==localTime||record.currentState!=='scheduled'||native&&api.isCurrent&&!api.isCurrent(native)||unknown){
      if(native)await api.cancel(native);cancelled.push(record.id);records.set(record.id,{...record,desiredState:'cancelled',currentState:'cancelled',nativeNotificationId:null});
    }else records.set(record.id,record);
  }
  const existingKeys=new Set([...records.values()].filter(r=>r.currentState==='scheduled').map(key));
  for(const session of desired){
    if(existingKeys.has(key({sessionId:session.logicalSessionId,revisionId:session.revisionId})))continue;
    const at=reminderInstant(session.plannedDate,localTime,input.timezone);if(at===null||at<=now)continue;
    const nativeNotificationId=await api.schedule(session,input.timezone,localTime),id=`reminder:${session.logicalSessionId}:${session.revisionId}`;
    records.set(id,{id,sessionId:session.logicalSessionId,revisionId:session.revisionId,localTime,timezone:input.timezone,nativeNotificationId,desiredState:'scheduled',currentState:'scheduled'});scheduled.push(id);
  }
  return {records:[...records.values()],scheduled,cancelled,permissionDenied};
}

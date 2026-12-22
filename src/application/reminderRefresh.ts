import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import { TrainingRepository } from '@/data/repositories';
import { FitnessAssessmentRepository } from '@/data/fitnessAssessmentRepository';
import { createReminderNotifications, expoLocalNotifications } from '@/services/reminders/expoNotifications';
import { nativeReminders, type ReminderCapabilities, type NativeReminderPayload } from '@/services/reminders/nativeBridge';
import { reconcileReminders } from '@/services/reminders/reconcile';
import { reminderLocalDate, validReminderClock } from '@/domain/reminderClock';
import { requireActiveAccountId, getAuthenticatedAccountId } from './localAccount';

let reminderQueue:Promise<unknown>=Promise.resolve();
function serialized<T>(action:()=>Promise<T>):Promise<T>{const next=reminderQueue.catch(()=>undefined).then(action);reminderQueue=next;return next;}
async function assertOwner(owner:string){if(await getAuthenticatedAccountId()!==owner)throw new Error('Your account changed. Reopen reminders.');}
async function ownedRepository(){const ownerId=await requireActiveAccountId();const db=await openAppDatabase();await migrate(db,new Date().toISOString());return{ownerId,db,repository:new TrainingRepository(db,ownerId)};}
const key=(owner:string,part:string)=>`reminders_${part}:${owner}`;
export function refreshActivePlanReminders(repository?:TrainingRepository):Promise<{permissionDenied:boolean}>{return serialized(()=>refresh(repository));}
async function refresh(repository?:TrainingRepository):Promise<{permissionDenied:boolean}>{
 const ownerId=await requireActiveAccountId(),db=repository?null:await openAppDatabase();if(db)await migrate(db,new Date().toISOString());
 const repo=repository??new TrainingRepository(db!,ownerId),native=nativeReminders();
 if(!repo.isOwnedBy(ownerId))throw new Error('Reminder repository belongs to another account.');
 await assertOwner(ownerId);
 const existing=await repo.listReminders(),execution=await repo.getActiveExecution();
 if(!execution){for(const r of existing)if(r.nativeNotificationId)await expoLocalNotifications.cancel(r.nativeNotificationId);await repo.replaceReminders(existing.map(r=>({...r,currentState:'cancelled',desiredState:'cancelled',nativeNotificationId:null})));return{permissionDenied:false};}
 const inputs=await repo.getReviewInputs(execution.snapshot),preference=await repo.getAppSetting(key(ownerId,'enabled'));
 const enabled=preference==='true'||preference===null&&existing.some(r=>r.desiredState==='scheduled');
 const time=await repo.getAppSetting(key(ownerId,'time'))??'09:00',style=await repo.getAppSetting(key(ownerId,'alarm_style'))==='true';
 await assertOwner(ownerId);await native?.setAlarmStyle(style,ownerId);
 const localDb=db??await openAppDatabase();const draft=await new FitnessAssessmentRepository(localDb,ownerId).loadDraft();
 const coach=draft?.coachId==='jett'?'jett':'moss',variant=await repo.getAppSetting(key(ownerId,'moss_timer'))==='wrist'?'wrist':'redrawn';
 await assertOwner(ownerId);await native?.updatePresentation?.(ownerId,coach,variant);
 const timezone=inputs.profile?.trainingTimezone??'UTC',now=Date.now();
 const api=createReminderNotifications({ownerId,coach,mossTimerVariant:variant});
 const guarded={...api,requestPermissionsAsync:async()=>{await assertOwner(ownerId);return api.requestPermissionsAsync();},schedule:async(...args:Parameters<typeof api.schedule>)=>{await assertOwner(ownerId);return api.schedule(...args);},cancel:async(id:string)=>{await assertOwner(ownerId);return api.cancel(id);}};
 const result=await reconcileReminders(guarded,{remindersEnabled:enabled,recommendationState:execution.snapshot.plan.recommendationState,sessions:execution.snapshot.assignments,existing,timezone,today:reminderLocalDate(now,timezone),nowMs:now,localTime:time,resolvedSessionIds:inputs.resolutions.map(r=>r.sessionId)});
 if(await getAuthenticatedAccountId()!==ownerId){await native?.cancelOwner(ownerId);throw new Error('Your account changed. Reopen reminders.');}
 await repo.replaceReminders(result.records);return{permissionDenied:result.permissionDenied};
}
export async function getRemindersEnabled(){const {ownerId,repository}=await ownedRepository();return await repository.getAppSetting(key(ownerId,'enabled'))==='true';}
export function setRemindersEnabled(enabled:boolean){return serialized(()=>setEnabled(enabled));}
async function setEnabled(enabled:boolean){const {ownerId,repository}=await ownedRepository();await repository.setAppSetting(key(ownerId,'enabled'),String(enabled));if(!enabled)await nativeReminders()?.cancelOwner(ownerId);return refresh(repository);}
export async function getReminderSettings(){const {ownerId,repository}=await ownedRepository();return{enabled:await repository.getAppSetting(key(ownerId,'enabled'))==='true',localTime:await repository.getAppSetting(key(ownerId,'time'))??'09:00',alarmStyle:await repository.getAppSetting(key(ownerId,'alarm_style'))==='true',mossTimerVariant:await repository.getAppSetting(key(ownerId,'moss_timer'))==='wrist'?'wrist' as const:'redrawn' as const};}
type ReminderSettingsPatch={localTime?:string;alarmStyle?:boolean;mossTimerVariant?:'redrawn'|'wrist'};
export function saveReminderSettings(patch:ReminderSettingsPatch){return serialized(()=>saveSettings(patch));}
async function saveSettings(patch:ReminderSettingsPatch){
 if(patch.localTime!==undefined&&!validReminderClock(patch.localTime))throw new Error('Enter a time such as 06:30.');
 const {ownerId,repository}=await ownedRepository();
 if(patch.localTime!==undefined)await repository.setAppSetting(key(ownerId,'time'),patch.localTime);
 if(patch.alarmStyle!==undefined)await repository.setAppSetting(key(ownerId,'alarm_style'),String(patch.alarmStyle));
 if(patch.mossTimerVariant!==undefined)await repository.setAppSetting(key(ownerId,'moss_timer'),patch.mossTimerVariant);
 return refresh(repository);
}
export async function reminderCapabilities():Promise<ReminderCapabilities>{return nativeReminders()?.getCapabilities()??{available:false,notifications:false,exactAlarms:false,fullScreen:false};}
export async function previewCoachReminder(coach:'moss'|'jett',scheduled=false){
 const {ownerId}=await ownedRepository(),native=nativeReminders();if(!native)throw new Error('Rebuild the Android app to preview reminders.');
 await assertOwner(ownerId);const settings=await getReminderSettings();
 const p:NativeReminderPayload={id:`preview:${ownerId}:${Date.now()}`,ownerId,sessionId:'preview',revisionId:'preview',coach,scheduledAtMs:Date.now()+60000,title:'Easy run',durationSeconds:1800,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,preview:true,mossTimerVariant:settings.mossTimerVariant};
 if (scheduled) {
   const permission = await expoLocalNotifications.requestPermissionsAsync();
   if (!permission.granted || !(await native.getCapabilities()).notifications) {
     throw new Error('Enable Torto notifications and the workout reminder channel in Android settings to test delivery.');
   }
   await assertOwner(ownerId);
   await native.setAlarmStyle(settings.alarmStyle, ownerId);
   return native.schedule(p);
 }
 await native.preview(p);
 return null;
}

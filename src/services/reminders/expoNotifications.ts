import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import type { SessionAssignment } from '@/domain/training/entities';
import type { LocalNotifications } from './reconcile';
import { TORTO_NAME } from '@/config/productIdentity';
import { reminderInstant } from '@/domain/reminderClock';
import { nativeReminders } from './nativeBridge';

export const REMINDER_CHANNEL='torto-workout-reminders';
export function createReminderNotifications(context:{ownerId:string;coach:'moss'|'jett';mossTimerVariant?:'redrawn'|'wrist'}):LocalNotifications{
 const native=nativeReminders();
 return {
  requestPermissionsAsync:expoLocalNotifications.requestPermissionsAsync,
  schedule:async(session,timezone,localTime='09:00')=>{
   const at=reminderInstant(session.plannedDate,localTime,timezone);if(at===null||at<=Date.now())throw new Error('The reminder time has already passed.');
   if(!native)return Notifications.scheduleNotificationAsync({content:reminderNotificationContent(session,timezone,context.ownerId),trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:new Date(at),channelId:REMINDER_CHANNEL}});
   let durationSeconds:number|undefined;try{const p=JSON.parse(session.prescriptionJson);if(typeof p?.target?.durationSeconds==='number'&&p.target.durationSeconds>0)durationSeconds=p.target.durationSeconds;}catch{/* Unknown authored target stays unknown. */}
   return native.schedule({id:JSON.stringify([context.ownerId,session.logicalSessionId,session.revisionId]),ownerId:context.ownerId,sessionId:session.id,revisionId:session.revisionId,coach:context.coach,scheduledAtMs:at,title:session.role.slice(0,120),durationSeconds,timezone,mossTimerVariant:context.mossTimerVariant});
  },
  cancel:expoLocalNotifications.cancel,
  isCurrent:id=>!native||id.startsWith('torto-reminder:'),
  deliveryState:native?id=>id.startsWith('torto-reminder:')?native.getDeliveryState(id):Promise.resolve('unknown'):undefined,
 };
}
export const expoLocalNotifications:LocalNotifications={
 requestPermissionsAsync:async()=>{
  if(Notifications.setNotificationChannelAsync)await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL,{name:'Workout reminders',importance:AndroidImportance.HIGH,lockscreenVisibility:AndroidNotificationVisibility.PRIVATE,sound:'default',vibrationPattern:[0,200,150,200]});
  const current=await Notifications.getPermissionsAsync();return current.granted?current:Notifications.requestPermissionsAsync();
 },
 schedule:async(session,timezone,localTime='09:00')=>{
  const at=reminderInstant(session.plannedDate,localTime,timezone);if(at===null||at<=Date.now())throw new Error('The reminder time has already passed.');
  return Notifications.scheduleNotificationAsync({content:reminderNotificationContent(session,timezone),trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:new Date(at),channelId:REMINDER_CHANNEL}});
 },
 cancel:async id=>{if(id.startsWith('torto-reminder:')){const native=nativeReminders();if(!native)throw new Error('Rebuild the app to cancel this native reminder.');await native.cancel(id);}else await Notifications.cancelScheduledNotificationAsync(id);},
};
export function reminderNotificationContent(session:SessionAssignment,timezone:string,ownerId?:string){
 return {title:TORTO_NAME,body:'A planned session is coming up.',data:{sessionId:session.id,revisionId:session.revisionId,timezone,...(ownerId?{ownerId}:{})}};
}

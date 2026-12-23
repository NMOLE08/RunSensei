import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export type ReminderCapabilities = { available: boolean; notifications: boolean; exactAlarms: boolean; fullScreen: boolean; overlays?: boolean; notificationOnly?: boolean };
export type NativeReminderPayload = { id:string; ownerId:string; sessionId:string; revisionId:string; coach:'moss'|'jett'; scheduledAtMs:number; title:string; durationSeconds?:number; timezone:string; preview?:boolean; mossTimerVariant?:'redrawn'|'wrist' };
export interface ReminderNativeAPI {
 getCapabilities():Promise<ReminderCapabilities>;setOwner(ownerId:string|null):Promise<void>;setForeground(active:boolean):Promise<void>;
 schedule(payload:NativeReminderPayload):Promise<string>;cancel(id:string):Promise<void>;cancelOwner(ownerId:string):Promise<void>;
 getDeliveryState(id:string):Promise<string>;updatePresentation(ownerId:string,coach:'moss'|'jett',variant:'redrawn'|'wrist'):Promise<void>;setAlarmStyle(enabled:boolean,ownerId?:string|null):Promise<void>;openFullScreenSettings():Promise<void>;openExactAlarmSettings():Promise<void>;openOverlaySettings?():Promise<void>;preview(payload:NativeReminderPayload):Promise<void>;
}
export function nativeReminders(): ReminderNativeAPI | null {
 if(Platform.OS!=='android')return null;
 try{return requireOptionalNativeModule<ReminderNativeAPI>('TortoReminders');}catch{return null;}
}

let ownerGeneration=0;
let identityQueue:Promise<void>=Promise.resolve();
/** Ordered Auth lifecycle writes prevent late account A initialization overwriting B. */
export function syncNativeReminderOwner(ownerId:string|null):Promise<void>{
 const generation=++ownerGeneration;
 const next=identityQueue.catch(()=>undefined).then(async()=>{if(generation===ownerGeneration)await nativeReminders()?.setOwner(ownerId);});
 identityQueue=next;return next;
}

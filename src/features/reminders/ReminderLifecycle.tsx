import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useAuth } from '@/features/auth/AuthProvider';
import { nativeReminders, syncNativeReminderOwner } from '@/services/reminders/nativeBridge';
import { refreshActivePlanReminders } from '@/application/reminderRefresh';
import { getAuthenticatedAccountId } from '@/application/localAccount';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { TrainingRepository } from '@/data/repositories';

/** Auth is the sole authority allowed to select the native reminder owner. */
export function ReminderLifecycle(){
 const {user,status}=useAuth();const owner=user?.id??null;const consumed=useRef(new Set<string>());
 useEffect(()=>{
  let active=true;
  const foreground=()=>{void nativeReminders()?.setForeground(status==='ready'&&AppState.currentState==='active');};
  foreground();
  if(status==='signed_out'||status==='account_transition_blocked')void syncNativeReminderOwner(null).catch(()=>undefined);
  if(status==='ready'&&owner)void (async()=>{await syncNativeReminderOwner(owner);if(!active||await getAuthenticatedAccountId()!==owner)return;foreground();await refreshActivePlanReminders();})().catch(()=>undefined);
  const listener=AppState.addEventListener('change',next=>{foreground();if(next==='active'&&status==='ready'&&owner)void refreshActivePlanReminders().catch(()=>undefined);});
  return()=>{active=false;listener.remove();};
 },[owner,status]);
 useEffect(()=>{
  if(status!=='ready'||!owner)return;
  let active=true;
  const open=async(response:Notifications.NotificationResponse)=>{
   const responseKey=owner+':'+response.notification.request.identifier+':'+response.actionIdentifier;if(consumed.current.has(responseKey))return;
   const data=response.notification.request.content.data??{};
   if(data.ownerId!==owner||typeof data.sessionId!=='string'||typeof data.revisionId!=='string'||await getAuthenticatedAccountId()!==owner)return;
   const db=await openAppDatabase(),execution=await new TrainingRepository(db,owner).getActiveExecution();
   if(execution?.snapshot.plan.recommendationState!=='active'||execution.snapshot.revision.id!==data.revisionId)return;
   const assignment=execution.snapshot.assignments.find(a=>a.id===data.sessionId);
   if(!assignment||execution.resolutions.some(r=>r.sessionId===assignment.logicalSessionId)||await getAuthenticatedAccountId()!==owner)return;
   if(!active||consumed.current.has(responseKey))return;
   consumed.current.add(responseKey);await Notifications.clearLastNotificationResponseAsync?.();
   router.push({pathname:'/workout/[sessionId]',params:{sessionId:assignment.id}} as Href);
  };
  const listener=Notifications.addNotificationResponseReceivedListener(r=>{void open(r).catch(()=>undefined);});
  void Notifications.getLastNotificationResponseAsync().then(r=>{if(r)void open(r).catch(()=>undefined);}).catch(()=>undefined);
  return()=>{active=false;listener.remove();};
 },[owner,status]);
 return null;
}

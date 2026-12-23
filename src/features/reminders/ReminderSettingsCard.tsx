import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Group, Row, Rule, Toggle, Note } from '@/features/settings/SettingsKit';
import { ReminderTime } from '@/features/settings/ReminderTime';
import { getReminderSettings, setRemindersEnabled, saveReminderSettings, reminderCapabilities, previewCoachReminder } from '@/application/reminderRefresh';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { nativeReminders, type ReminderCapabilities } from '@/services/reminders/nativeBridge';

type Preferences=Awaited<ReturnType<typeof getReminderSettings>>;
export function ReminderSettingsCard(){
 const coach = useSelectedCoach();
 const [prefs,setPrefs]=useState<Preferences|null>(null),[caps,setCaps]=useState<ReminderCapabilities|null>(null),[expanded,setExpanded]=useState(false),[message,setMessage]=useState<string|null>(null),[busy,setBusy]=useState(false);
 const reload=useCallback(async()=>{const [p,c]=await Promise.all([getReminderSettings(),reminderCapabilities()]);setPrefs(p);setCaps(c);},[]);
 useFocusEffect(useCallback(()=>{void reload().catch(()=>setMessage('Reminder settings could not be read.'));},[reload]));
 useEffect(()=>{const l=AppState.addEventListener('change',s=>{if(s==='active')void reload().catch(()=>undefined);});return()=>l.remove();},[reload]);
 const perform=async(action:()=>Promise<unknown>,success?:string)=>{if(busy)return;setBusy(true);setMessage(null);try{await action();await reload();if(success)setMessage(success);}catch(e){setMessage(e instanceof Error?e.message:'The reminder setting could not be changed.');}finally{setBusy(false);}};
 const toggle=()=>perform(async()=>{const r=await setRemindersEnabled(!prefs?.enabled);if(r.permissionDenied){await setRemindersEnabled(false);throw new Error('Enable notifications in Android settings to receive reminders.');}},prefs?.enabled?'Reminders are off.':'Reminders are on.');
 return (
   <Group title="Reminders">
     <Row label="Training reminders" right={
       <Toggle label="Training reminders" value={!!prefs?.enabled} disabled={busy || !prefs}
         onChange={() => { void toggle(); }} />
     } />
     <Rule />
     <ReminderTime time={prefs?.localTime ?? '09:00'} disabled={busy || !prefs}
       onSave={localTime => { void perform(() => saveReminderSettings({ localTime }), 'Reminder time updated.'); }} />
     {Platform.OS === 'android' && <>
       <Rule />
       <Row label="Coach reminders" detail={caps?.notificationOnly ? 'Notifications and test reminder' : 'Display, timing and test reminder'} expanded={expanded}
         onPress={() => setExpanded(value => !value)} />
       {expanded && <>
         {!caps?.notificationOnly && <>
         <Rule />
         <Row label="Alarm-style display" detail="Show your coach on the lock screen and over other apps."
           right={<Toggle label="Alarm-style display" value={!!prefs?.alarmStyle} disabled={busy || !caps?.available || !prefs}
             onChange={() => { void perform(() => saveReminderSettings({ alarmStyle: !prefs?.alarmStyle })); }} />} />
         {prefs?.alarmStyle && !caps?.overlays && <Row label="Allow display over other apps" disabled={busy || !caps?.available}
           onPress={() => { void perform(async () => {
             const native = nativeReminders();
             if (!native?.openOverlaySettings) throw new Error('Update the app to enable direct reminders.');
             await native.openOverlaySettings();
           }); }} />}
         {prefs?.alarmStyle && !caps?.fullScreen && <Row label="Allow full-screen reminders" disabled={busy}
           onPress={() => { void perform(async () => { await nativeReminders()?.openFullScreenSettings(); }); }} />}
         {!caps?.exactAlarms && caps?.available && <Row label="Allow precise reminder timing" disabled={busy}
           onPress={() => { void perform(async () => { await nativeReminders()?.openExactAlarmSettings(); }); }} />}
         {caps?.available && <Note>
           {caps.exactAlarms ? 'Precise timing available.' : 'Android may delay reminders without precise timing access.'}
           {caps.overlays ? ' Display over other apps is allowed.' : ' Automatic coach reminders need permission to display over other apps.'}
         </Note>}
         </>}
         {caps?.available && !caps.notifications && <>
           <Rule />
           <Row label="Open notification settings" detail="Allow Torto to send workout reminders."
             disabled={busy} onPress={() => { void perform(() => Linking.openSettings()); }} />
         </>}
         <Rule />
         <Row label="Test reminder in 1 minute" disabled={busy || !caps?.available || !coach}
           onPress={() => { if (coach) void perform(() => previewCoachReminder(coach, true), 'Test reminder scheduled for one minute from now.'); }} />
         {caps && !caps.available && <Note>Update the Android app to use coach reminders.</Note>}
       </>}
     </>}
     {message && <Note>{message}</Note>}
   </Group>
 );
}

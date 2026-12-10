import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppText, Button, Card } from '@/design/components';
import { colors, spacing } from '@/design/tokens';
import { getReminderSettings, setRemindersEnabled, saveReminderSettings, reminderCapabilities, previewCoachReminder } from '@/application/reminderRefresh';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { nativeReminders, type ReminderCapabilities } from '@/services/reminders/nativeBridge';

type Preferences=Awaited<ReturnType<typeof getReminderSettings>>;
export function ReminderSettingsCard(){
 const coach = useSelectedCoach();
 const [prefs,setPrefs]=useState<Preferences|null>(null),[caps,setCaps]=useState<ReminderCapabilities|null>(null),[time,setTime]=useState('09:00'),[message,setMessage]=useState<string|null>(null),[busy,setBusy]=useState(false);
 const reload=useCallback(async()=>{const [p,c]=await Promise.all([getReminderSettings(),reminderCapabilities()]);setPrefs(p);setTime(p.localTime);setCaps(c);},[]);
 useFocusEffect(useCallback(()=>{void reload().catch(()=>setMessage('Reminder settings could not be read.'));},[reload]));
 useEffect(()=>{const l=AppState.addEventListener('change',s=>{if(s==='active')void reload().catch(()=>undefined);});return()=>l.remove();},[reload]);
 const perform=async(action:()=>Promise<unknown>,success?:string)=>{if(busy)return;setBusy(true);setMessage(null);try{await action();await reload();if(success)setMessage(success);}catch(e){setMessage(e instanceof Error?e.message:'The reminder setting could not be changed.');}finally{setBusy(false);}};
 const toggle=()=>perform(async()=>{const r=await setRemindersEnabled(!prefs?.enabled);if(r.permissionDenied){await setRemindersEnabled(false);throw new Error('Enable notifications in Android settings to receive reminders.');}},prefs?.enabled?'Reminders are off.':'Reminders are on.');
 return <Card><View style={styles.heading}><AppText variant="title">Reminders</AppText><AppText variant="meta">{prefs?.enabled?'ON':'OFF'}</AppText></View>
  <Button label={prefs?.enabled?'Turn reminders off':'Turn reminders on'} tone="secondary" disabled={busy||!prefs} onPress={()=>{void toggle();}} />
  <View style={styles.timeRow}><View style={{flex:1}}><AppText variant="meta">REMINDER TIME</AppText><TextInput accessibilityLabel="Reminder time, 24 hour" value={time} onChangeText={setTime} editable={!busy&&!!prefs} maxLength={5} placeholder="06:30" placeholderTextColor={colors.mutedInk} style={styles.time} autoCapitalize="none" /></View><View style={{flex:1}}><Button label="Save time" tone="secondary" disabled={busy||!prefs||time===prefs.localTime} onPress={()=>{void perform(()=>saveReminderSettings({localTime:time}),'Reminder time updated.');}} /></View></View><AppText style={styles.small}>24-hour time · Uses your saved training timezone.</AppText>
  {Platform.OS==='android'&&<><View style={styles.separator} /><AppText variant="section">Alarm-style display</AppText><AppText style={styles.small}>Show the coach on your lock screen and directly over other apps.</AppText>
  <Button label={prefs?.alarmStyle?'Turn alarm-style display off':'Turn alarm-style display on'} tone="secondary" disabled={busy||!caps?.available} onPress={()=>{void perform(()=>saveReminderSettings({alarmStyle:!prefs?.alarmStyle}));}} />
  {prefs?.alarmStyle&&!caps?.overlays&&<Button label="Allow display over other apps" tone="secondary" disabled={busy||!caps?.available} onPress={()=>{void perform(async()=>{const native=nativeReminders();if(!native?.openOverlaySettings)throw new Error('Update the app to enable direct reminders.');await native.openOverlaySettings();});}} />}
  {prefs?.alarmStyle&&!caps?.fullScreen&&<Button label="Allow full-screen reminders" tone="quiet" disabled={busy} onPress={()=>{void perform(async()=>{await nativeReminders()?.openFullScreenSettings();});}} />}
  {!caps?.exactAlarms&&caps?.available&&<Button label="Allow precise reminder timing" tone="quiet" disabled={busy} onPress={()=>{void perform(async()=>{await nativeReminders()?.openExactAlarmSettings();});}} />}
  <AppText style={styles.small}>{caps?.exactAlarms?'Precise timing available.':'Android may delay reminders without precise timing access.'} {caps?.overlays?'Direct display over other apps is allowed.':'Display-over-apps access is needed for automatic coach reminders.'}</AppText>
  <Button label="Test reminder in 1 minute" tone="quiet" disabled={busy||!caps?.available||!coach} onPress={()=>{if(coach)void perform(()=>previewCoachReminder(coach,true),'Test reminder scheduled for one minute from now.');}} />
  {!caps?.available&&<AppText style={styles.small}>Rebuild the Android app to use coach reminders.</AppText>}</>}
  {message&&<AppText accessibilityLiveRegion="polite" style={styles.small}>{message}</AppText>}
 </Card>;
}
const styles=StyleSheet.create({heading:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},timeRow:{flexDirection:'row',alignItems:'center',gap:spacing.md},time:{marginTop:8,padding:12,borderWidth:1,borderColor:colors.dividerStrong,borderRadius:14,color:colors.ink,fontSize:22,fontVariant:['tabular-nums']},small:{fontSize:12,lineHeight:18,color:colors.mutedInk},separator:{height:1,backgroundColor:colors.divider,marginVertical:4},previews:{flexDirection:'row',gap:spacing.sm}});

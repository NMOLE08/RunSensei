import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { AppText, Button, Card, PageHeader, Screen, SectionHeader } from '@/design/components';
import { deleteLocalData } from '@/application/dataControls';
import { expoLocalNotifications } from '@/services/reminders/expoNotifications';
import { ReminderSettingsCard } from '@/features/reminders/ReminderSettingsCard';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { channel, isEmbeddedLaunch, updateId } from 'expo-updates';
import { colors, spacing } from '@/design/tokens';
import { useAuth } from '@/features/auth/AuthProvider';
import { requestAccountDeletion } from '@/services/account/deleteAccount';
import { syncAccountData } from '@/services/account/accountCloudBackup';
import { archiveOldActivities } from '@/services/account/accountActivityRetention';
import { developerTrainingLabEnabled } from '@/config/developerTrainingLab';
import { internalGpsDiagnosticsEnabled } from '@/config/internalGpsDiagnostics';
import { exportGpsDiagnostics, gpsDiagnosticsEnabled, setGpsDiagnosticsEnabled } from '@/application/gpsDiagnostics';
import { loadLatestTrackerSnapshot } from '@/application/workoutTracker';
import { useTrackerUnits } from '@/features/tracker/useTrackerUnits';
import { TORTO_NAME } from '@/config/productIdentity';
import { useSoundEffectsPreference } from '@/services/audio/useAppAudioPlayer';

export default function SettingsScreen() {
  const [status, setStatus] = useState<string | null>(null);
  const [gpsDiagnosticsOn, setGpsDiagnosticsOn] = useState(false);
  const auth = useAuth();
  const trackerUnits = useTrackerUnits();
  const soundEffects = useSoundEffectsPreference();
  useEffect(() => { if (internalGpsDiagnosticsEnabled) void gpsDiagnosticsEnabled().then(setGpsDiagnosticsOn).catch(() => setStatus('GPS diagnostic setting could not be read.')); }, []);
  const toggleGpsDiagnostics = async () => { const next = !gpsDiagnosticsOn; try { await setGpsDiagnosticsEnabled(next); setGpsDiagnosticsOn(next); setStatus(next ? 'GPS diagnostics are enabled for future samples on this phone. Coordinates are excluded.' : 'GPS diagnostics are disabled. Existing local diagnostic exports remain unchanged.'); } catch { setStatus('GPS diagnostics could not be updated. Recording was not changed.'); } };
  const exportGps = async () => { try { if (!auth.user) { setStatus('Sign in before exporting GPS diagnostics.'); return; } const snapshot = await loadLatestTrackerSnapshot(auth.user.id); if (!snapshot) { setStatus('Record a workout before exporting GPS diagnostics.'); return; } const uri = await exportGpsDiagnostics(snapshot.session.ownerId, snapshot.session.id, snapshot.session.metricVersion); setStatus(`GPS diagnostics exported locally: ${uri}`); } catch { setStatus('GPS diagnostic export could not be prepared. Recording was not changed.'); } };
  const clearData = async () => { try { await deleteLocalData(expoLocalNotifications); setStatus('This account’s local records and app-owned reminders were deleted from this phone.'); } catch { setStatus('Deletion could not complete. Existing data was left in place where possible.'); } };
  const backUpNow = async () => { if (!auth.user) return; setStatus('Backing up training data…'); try { await syncAccountData(auth.user.id, true); setStatus('Cloud backup check completed for your account.'); } catch (caught) { setStatus(caught instanceof Error ? caught.message : 'Cloud backup could not finish. Your data is still on this phone.'); } };
  const freeSpace = async () => { if (!auth.user) return; setStatus('Checking older activities in the cloud…'); try { await syncAccountData(auth.user.id, true); const moved = await archiveOldActivities(auth.user.id, 20); if (moved > 0) await syncAccountData(auth.user.id, true); setStatus(moved > 0 ? `${moved} older ${moved === 1 ? 'activity' : 'activities'} verified in Supabase and removed from this phone.` : 'No older saved activities need to be moved.'); } catch (caught) { setStatus(caught instanceof Error ? caught.message : 'Older activities could not be moved. Their phone copies were kept.'); } };
  const confirmClear = () => Alert.alert('Delete local account data?', 'This removes this account’s local records and app-owned reminders from this phone. It does not delete the Google account.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void clearData(); } }]);
  const confirmDeleteAccount = () => Alert.alert(`Delete ${TORTO_NAME} account?`, `This permanently deletes your ${TORTO_NAME} account and its cloud data. Local data should be deleted separately. This cannot be undone.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete account', style: 'destructive', onPress: () => { void requestAccountDeletion().then(() => auth.signOut()).catch(() => setStatus('Account deletion could not be completed. Please try again.')); } }]);
  return (
    <Screen>
      <PageHeader eyebrow={TORTO_NAME.toUpperCase()} title="Settings" description="Your account, preferences, and local data." />
      <Card>
        <View style={styles.soundRow}>
          <View style={styles.soundCopy}>
            <AppText variant="title">Sound effects</AppText>
            <AppText style={styles.description}>Play mascot sounds and other in-app effects.</AppText>
          </View>
          <Switch
            accessibilityLabel="Sound effects"
            disabled={soundEffects.status !== 'ready'}
            value={soundEffects.enabled}
            onValueChange={soundEffects.setEnabled}
            trackColor={{ false: colors.dividerStrong, true: colors.butter }}
            thumbColor={soundEffects.enabled ? colors.onAccent : colors.ink}
          />
        </View>
        {soundEffects.error && <AppText accessibilityRole="alert">{soundEffects.error}</AppText>}
      </Card>
      <Card><AppText variant="title">Tracking units</AppText><AppText style={styles.description}>Distance and pace use your preference. Existing kilometre splits keep their original boundaries.</AppText><View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Button label="Kilometres" tone={trackerUnits.units === 'metric' ? 'primary' : 'secondary'} disabled={trackerUnits.status === 'loading' || trackerUnits.status === 'saving'} onPress={() => { void trackerUnits.setUnits('metric'); }} /></View><View style={{ flex: 1 }}><Button label="Miles" tone={trackerUnits.units === 'imperial' ? 'primary' : 'secondary'} disabled={trackerUnits.status === 'loading' || trackerUnits.status === 'saving'} onPress={() => { void trackerUnits.setUnits('imperial'); }} /></View></View>{trackerUnits.status === 'unavailable' && <AppText accessibilityRole="alert">Unit preference could not be read or saved. The current display uses {trackerUnits.units === 'metric' ? 'kilometres' : 'miles'}. Choose an option to try saving again.</AppText>}</Card>
      <SectionHeader title="Account" detail="GOOGLE" />
      <Card tone="soft"><AppText style={styles.description}>{auth.user?.email ?? 'Signed in'}</AppText><Button label="Profile" tone="secondary" onPress={() => router.push('/profile' as Href)} /><Button label="Sign out" tone="quiet" onPress={() => { void auth.signOut().catch(() => setStatus('Sign-out could not finish. Please try again.')); }} /><Button label={`Delete ${TORTO_NAME} account`} tone="quiet" onPress={confirmDeleteAccount} /></Card>
      {/* Strava is hidden in Settings until the connection is offered again.
      <Card>
        <View style={styles.cardHeading}>
          <AppText variant="title">Connected apps</AppText>
          <AppText variant="meta">OPTIONAL</AppText>
        </View>
        <AppText style={styles.description}>Connect services when available. Local tracking continues without them.</AppText>
        <Button label="Strava connection" tone="secondary" onPress={() => router.push('/integrations/strava' as Href)} />
      </Card>
      */}
      <ReminderSettingsCard />
      <Card><View style={styles.cardHeading}><AppText variant="title">Cloud backup</AppText><AppText variant="meta">YOUR ACCOUNT</AppText></View><AppText style={styles.description}>Your active plan and profile stay available offline. Saved activities from the past seven days stay on this phone; older GPS activities are kept in Supabase and load in History when you are online.</AppText>{auth.cloudBackupError && status !== 'Cloud backup check completed for your account.' && <AppText accessibilityRole="alert">Backup pending: {auth.cloudBackupError}</AppText>}<Button label="Back up now" tone="secondary" onPress={() => { void backUpNow(); }} /><Button label="Move older activities to cloud" tone="secondary" onPress={() => { void freeSpace(); }} /></Card>
      <Card><View style={styles.cardHeading}><AppText variant="title">Local data</AppText><AppText variant="meta">ON THIS PHONE</AppText></View><AppText style={styles.description}>Training records stored on this phone can be removed for this account.</AppText><Button label="Delete local account data" onPress={confirmClear} tone="secondary" accessibilityHint="Deletes only this signed-in account’s local data." /></Card>
      {developerTrainingLabEnabled && <Card><View style={styles.cardHeading}><AppText variant="title">Developer tools</AppText><AppText variant="meta">DEVELOPMENT ONLY</AppText></View><AppText style={styles.description}>Internal audio and research experiments. These tools do not write training plans or user records.</AppText><Button label="Open Talking Jett Lab" tone="secondary" onPress={() => router.push('/developer/talking-jett-lab' as Href)} /></Card>}
      {internalGpsDiagnosticsEnabled && <Card><View style={styles.cardHeading}><AppText variant="title">GPS diagnostics</AppText><AppText variant="meta">INTERNAL BUILD</AppText></View><AppText style={styles.description}>Opt-in, local diagnostic evidence for measured GPS field tests. Coordinates are excluded.</AppText><Button label={gpsDiagnosticsOn ? 'Turn GPS diagnostics off' : 'Turn GPS diagnostics on'} tone="secondary" onPress={() => { void toggleGpsDiagnostics(); }} /><Button label="Export current GPS diagnostics" tone="secondary" onPress={() => { void exportGps(); }} /></Card>}
      {status && <Card><AppText accessibilityLiveRegion="polite">{status}</AppText></Card>}
      <Card>
        <AppText variant="title">App version</AppText>
        <AppText>{Constants.expoConfig?.version ?? 'Unavailable'}</AppText>
        {channel && <AppText style={styles.description}>Update channel: {channel}</AppText>}
        <AppText variant="label">Running update</AppText>
        <AppText selectable variant="meta">{isEmbeddedLaunch ? 'Included with the app install' : updateId ?? 'Unavailable'}</AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  soundRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  soundCopy: { flex: 1, gap: spacing.xs },
  pageHeading: { gap: spacing.xs, paddingBottom: spacing.xs },
  subtitle: { color: colors.mutedInk },
  cardHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  description: { color: colors.mutedInk, fontSize: 14, lineHeight: 21 },
});

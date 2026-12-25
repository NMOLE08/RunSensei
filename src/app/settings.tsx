import { setHapticsEnabled, useHapticsPreference } from '@/services/haptics';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { getLocalAccount } from '@/application/localAccount';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { Group, Row, Rule, Toggle, Note } from '@/features/settings/SettingsKit';
import { SettingsTop, Units } from '@/features/settings/SettingsTop';
import { deleteLocalData } from '@/application/dataControls';
import { expoLocalNotifications } from '@/services/reminders/expoNotifications';
import { ReminderSettingsCard } from '@/features/reminders/ReminderSettingsCard';
import { router, useFocusEffect, type Href } from 'expo-router';
import { channel, isEmbeddedLaunch, updateId } from 'expo-updates';
import { useAuth } from '@/features/auth/AuthProvider';
import { accountDeletionUrl, openPolicyLink, privacyPolicyUrl } from '@/features/auth/PrivacyPolicyLink';
import { requestAccountDeletion } from '@/services/account/deleteAccount';
import { syncAccountData } from '@/services/account/accountCloudBackup';
import { archiveOldActivities } from '@/services/account/accountActivityRetention';
import { developerTrainingLabEnabled } from '@/config/developerTrainingLab';
import { internalGpsDiagnosticsEnabled } from '@/config/internalGpsDiagnostics';
import { exportGpsDiagnostics, gpsDiagnosticsEnabled, setGpsDiagnosticsEnabled } from '@/application/gpsDiagnostics';
import { loadLatestTrackerSnapshot } from '@/application/workoutTracker';
import { useTrackerUnits } from '@/features/tracker/useTrackerUnits';
import { TORTO_NAME, TORTO_VERSION } from '@/config/productIdentity';
import { useSoundEffectsPreference } from '@/services/audio/useAppAudioPlayer';

export default function SettingsScreen() {
  const [status, setStatus] = useState<string | null>(null);
  const [gpsDiagnosticsOn, setGpsDiagnosticsOn] = useState(false);
  const auth = useAuth();
  const coach = useSelectedCoach();
  const [profile, setProfile] = useState<{ id: string; name: string } | null>(null);
  const [showVersion, setShowVersion] = useState(false);
  const [notice, setNotice] = useState<'cloud' | 'account' | 'gps'>('cloud');
  const [working, setWorking] = useState(false);
  const id = auth.user?.id;
  useFocusEffect(useCallback(() => {
    let active = true;
    if (id) void getLocalAccount(id).then(account => {
      if (active) setProfile({ id, name: account?.displayName ?? '' });
    }).catch(() => { if (active) setProfile(null); });
    return () => { active = false; };
  }, [id]));
  const runCloudAction = async (action: () => Promise<void>) => {
    if (working) return;
    setNotice('cloud');
    setWorking(true);
    try { await action(); } finally { setWorking(false); }
  };
  const trackerUnits = useTrackerUnits();
  const haptics = useHapticsPreference();
  const soundEffects = useSoundEffectsPreference();
  useEffect(() => { if (internalGpsDiagnosticsEnabled) void gpsDiagnosticsEnabled().then(setGpsDiagnosticsOn).catch(() => { setNotice('gps'); setStatus('GPS diagnostic setting could not be read.'); }); }, []);
  const toggleGpsDiagnostics = async () => { setNotice('gps'); setStatus(null); const next = !gpsDiagnosticsOn; try { await setGpsDiagnosticsEnabled(next); setGpsDiagnosticsOn(next); setStatus(next ? 'GPS diagnostics are enabled for future samples on this phone. Coordinates are excluded.' : 'GPS diagnostics are disabled. Existing local diagnostic exports remain unchanged.'); } catch { setStatus('GPS diagnostics could not be updated. Recording was not changed.'); } };
  const exportGps = async () => { setNotice('gps'); setStatus(null); try { if (!auth.user) { setStatus('Sign in before exporting GPS diagnostics.'); return; } const snapshot = await loadLatestTrackerSnapshot(auth.user.id); if (!snapshot) { setStatus('Record a workout before exporting GPS diagnostics.'); return; } const uri = await exportGpsDiagnostics(snapshot.session.ownerId, snapshot.session.id, snapshot.session.metricVersion); setStatus(`GPS diagnostics exported locally: ${uri}`); } catch { setStatus('GPS diagnostic export could not be prepared. Recording was not changed.'); } };
  const clearData = async () => { setNotice('account'); setStatus(null); try { await deleteLocalData(expoLocalNotifications); setStatus('This account’s local records and app-owned reminders were deleted from this phone.'); } catch { setStatus('Deletion could not complete. Existing data was left in place where possible.'); } };
  const backUpNow = async () => { if (!auth.user) return; setStatus('Backing up training data…'); try { await syncAccountData(auth.user.id, true); setStatus('Cloud backup check completed for your account.'); } catch (caught) { setStatus(caught instanceof Error ? caught.message : 'Cloud backup could not finish. Your data is still on this phone.'); } };
  const freeSpace = async () => { if (!auth.user) return; setStatus('Checking older activities in the cloud…'); try { await syncAccountData(auth.user.id, true); const moved = await archiveOldActivities(auth.user.id, 20); if (moved > 0) await syncAccountData(auth.user.id, true); setStatus(moved > 0 ? `${moved} older ${moved === 1 ? 'activity' : 'activities'} verified in Supabase and removed from this phone.` : 'No older saved activities need to be moved.'); } catch (caught) { setStatus(caught instanceof Error ? caught.message : 'Older activities could not be moved. Their phone copies were kept.'); } };
  const confirmClear = () => Alert.alert('Delete local account data?', 'This removes this account’s local records and app-owned reminders from this phone. It does not delete the Google account.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void clearData(); } }]);
  const confirmDeleteAccount = () => Alert.alert(`Delete ${TORTO_NAME} account?`, `This permanently deletes your ${TORTO_NAME} account and its cloud data. Local data should be deleted separately. This cannot be undone.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete account', style: 'destructive', onPress: () => { setNotice('account'); setStatus(null); void requestAccountDeletion().then(() => auth.signOut()).catch(() => setStatus('Account deletion could not be completed. Please try again.')); } }]);
  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SettingsTop
          name={(profile && profile.id === id && profile.name) || 'Runner'}
          email={auth.user?.email ?? ''}
          coach={coach && <CoachRiveAnimation coach={coach} kind="opening" playOnce />}
          onProfile={() => router.push('/profile' as Href)}
        />

        <Group title="Preferences">
          <Row label="Replay welcome screen" detail="Meet Moss and Jett again. Your name won’t change."
            onPress={() => router.push('/replay-welcome' as Href)} />
          <Rule />
          <Row label="Replay onboarding" detail="Try every step without changing your profile or plan."
            onPress={() => router.push('/replay-onboarding' as Href)} />
          <Rule />
          <Row label="Sound effects" detail="Coach sounds and in-app effects" right={
            <Toggle label="Sound effects" value={soundEffects.enabled} disabled={soundEffects.status !== 'ready'}
              onChange={() => { void soundEffects.setEnabled(!soundEffects.enabled); }} />
          } />
          {soundEffects.error && <Note error>{soundEffects.error}</Note>}
          <Rule />
          <Row label="Haptic feedback" detail="Subtle taps for choices and workout controls" right={
            <Toggle label="Haptic feedback" value={haptics.enabled} disabled={haptics.status !== 'ready'}
              onChange={() => { void setHapticsEnabled(!haptics.enabled); }} />
          } />
          {haptics.error && <Note error>{haptics.error}</Note>}
          <Rule />
          <Row label="Tracking units" detail="Distance and pace change together. Splits stay at 1 km." />
          <Units units={trackerUnits.units} disabled={trackerUnits.status === 'loading' || trackerUnits.status === 'saving'}
            onSelect={value => { void trackerUnits.setUnits(value); }} />
          {trackerUnits.status === 'unavailable' && <Note error>Couldn’t load or save your units. Select an option to try again.</Note>}
        </Group>

        <ReminderSettingsCard />

        <Group title="Backup and storage">
          <Row label="Back up now" detail="Sync your training data to your account."
            disabled={working || !id} onPress={() => { void runCloudAction(backUpNow); }} />
          <Rule />
          <Row label="Move older activities to cloud"
            detail="Keep the last 7 days on this phone. Older GPS activities will need internet to open in History."
            disabled={working || !id} onPress={() => { void runCloudAction(freeSpace); }} />
          {auth.cloudBackupError && status !== 'Cloud backup check completed for your account.' && <Note error>Backup pending · {auth.cloudBackupError}</Note>}
          {notice === 'cloud' && status && <Note>{status}</Note>}
        </Group>

        {developerTrainingLabEnabled && <Group title="Developer tools">
          <Row label="Open Talking Jett Lab" detail="Internal audio and research experiments."
            onPress={() => router.push('/developer/talking-jett-lab' as Href)} />
        </Group>}
        {internalGpsDiagnosticsEnabled && <Group title="GPS diagnostics">
          <Row label="GPS diagnostics" detail="Local samples only. Coordinates are excluded."
            right={<Toggle label="GPS diagnostics" value={gpsDiagnosticsOn} onChange={() => { void toggleGpsDiagnostics(); }} />} />
          <Rule />
          <Row label="Export current GPS diagnostics" onPress={() => { void exportGps(); }} />
          {notice === 'gps' && status && <Note>{status}</Note>}
        </Group>}

        <Group title="Account">
          {auth.user?.email && <>
            <Row label="Reset password" onPress={() => router.push({ pathname: '/reset-password', params: { entry: 'settings' } })} />
            <Rule />
          </>}
          <Row label="Sign out" disabled={working} onPress={() => {
            setNotice('account');
            setStatus(null);
            void auth.signOut().catch(() => setStatus('Sign-out could not finish. Please try again.'));
          }} />
          <Rule />
          <Row danger label="Delete local account data" disabled={working}
            detail="Training records stored on this phone can be removed for this account." onPress={confirmClear} />
          <Rule />
          <Row danger label={`Delete ${TORTO_NAME} account`} disabled={working}
            detail="Permanently delete your account and cloud data." onPress={confirmDeleteAccount} />
          {notice === 'account' && status && <Note>{status}</Note>}
          <Rule />
          <Row label="Privacy policy" onPress={() => openPolicyLink(privacyPolicyUrl)} />
          <Rule />
          <Row label="Account deletion help" onPress={() => openPolicyLink(accountDeletionUrl)} />
          <Row label="Membership" detail="Manage your subscription" onPress={() => router.push('/membership' as Href)} />
        </Group>

        <View style={styles.version}>
          <Row label={`${TORTO_NAME} ${TORTO_VERSION}`} expanded={showVersion}
            onPress={() => setShowVersion(value => !value)} />
          {showVersion && <View style={styles.build}>
            {channel && <Text style={styles.meta}>Update channel · {channel}</Text>}
            <Text style={styles.meta}>Running update</Text>
            <Text selectable style={styles.meta}>{isEmbeddedLaunch ? 'Included with the app install' : updateId ?? 'Unavailable'}</Text>
          </View>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FCFAF6' },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 30, gap: 22 },
  version: { borderRadius: 22, backgroundColor: '#F4F0EA' },
  build: { gap: 5, paddingHorizontal: 16, paddingBottom: 16 },
  meta: { color: '#62584F', fontSize: 13, lineHeight: 18 },
});

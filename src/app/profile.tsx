import DateTimePicker from '@react-native-community/datetimepicker';
import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getLocalAccount, saveLocalAccount } from '@/application/localAccount';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import { useAuth } from '@/features/auth/AuthProvider';
import { localDateOnly } from '@/features/execution/viewModel';
import { trainingProfileEntryPath } from '@/features/onboarding/onboardingNavigation';
import { PersonalDetails, type Details } from '@/features/profile/PersonalDetails';
import { RunnerPass } from '@/features/profile/RunnerPass';
import { formatBirthInput, initialsFor, profileTotals } from '@/features/profile/profilePresentation';
import { distanceUnit, formatTrackerDistance } from '@/features/tracker/trackerFormatting';
import { useTrackerHistory } from '@/features/tracker/useTrackerHistory';
import { useTrackerUnits } from '@/features/tracker/useTrackerUnits';
import { updateRemoteDisplayName } from '@/services/account/onboardingProgress';

export default function ProfileScreen() {
  const { user } = useAuth();
  if (!user) return null;
  return <AccountProfile key={user.id} id={user.id} email={user.email} createdAt={user.created_at} />;
}

function AccountProfile({ id, email, createdAt }: { id: string; email?: string; createdAt: string }) {
  const [saved, setSaved] = useState<Details | null>(null);
  const [draft, setDraft] = useState<Details | null>(null);
  const [calendar, setCalendar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [message, setMessage] = useState('');
  const history = useTrackerHistory();
  const { units } = useTrackerUnits();
  const totals = useMemo(() => profileTotals(history.items), [history.items]);

  useEffect(() => {
    let active = true;
    setFailed(false);
    void getLocalAccount(id).then(account => {
      if (active) setSaved({
        name: account?.displayName ?? '', email: email ?? account?.email ?? '',
        phone: account?.phone ?? '', dob: account?.dateOfBirth ?? '',
      });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id, email, retry]);

  function change(key: keyof Details, value: string) {
    setMessage('');
    setDraft(current => current && { ...current, [key]: key === 'dob' ? formatBirthInput(value) : value });
  }

  async function save() {
    if (!draft || !saved || busy) return;
    Keyboard.dismiss();
    setCalendar(false);
    const details = { ...draft, name: draft.name.trim(), phone: draft.phone.trim() };
    if (details.dob && (!isDateOnly(details.dob) || details.dob > localDateOnly())) {
      setMessage('Enter a valid date of birth in YYYY-MM-DD format.');
      return;
    }
    setBusy(true);
    try {
      if (details.name !== saved.name) await updateRemoteDisplayName(details.name);
      await saveLocalAccount({
        id, email: details.email, displayName: details.name || null,
        phone: details.phone || null, dateOfBirth: details.dob || null,
      });
      setSaved(details);
      setDraft(null);
      setMessage('Changes saved.');
    } catch {
      setMessage('Couldn’t save all changes. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const since = new Date(createdAt);
  const memberSince = Number.isFinite(since.getTime())
    ? 'Member since ' + since.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '';
  const displayDetails = saved && isDateOnly(saved.dob)
    ? { ...saved, dob: new Date(saved.dob + 'T12:00:00').toLocaleDateString(undefined, { dateStyle: 'medium' }) }
    : saved;
  const stats = history.status === 'ready' ? [
    { value: formatTrackerDistance(totals.meters, units), label: distanceUnit(units) },
    { value: String(totals.runs), label: totals.runs === 1 ? 'Run' : 'Runs' },
    { value: String(totals.walks), label: totals.walks === 1 ? 'Walk' : 'Walks' },
  ] : [];

  return <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
    <StatusBar style="dark" />
    <ScrollView contentContainerStyle={styles.content} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      {failed ? <Pressable accessibilityRole="button" onPress={() => setRetry(n => n + 1)}>
        <Text style={styles.notice}>Couldn’t load your profile. Tap to retry.</Text>
      </Pressable> : !displayDetails || !saved ? <ActivityIndicator color="#B74108" accessibilityLabel="Loading profile" /> : <>
        <RunnerPass
          name={saved.name || 'Runner'} initials={initialsFor(saved.name)} memberSince={memberSince}
          stats={stats}
          onTraining={() => router.push(trainingProfileEntryPath() as Href)}
          onHistory={() => router.navigate('/history' as Href)}
          icon={<Image source={require('../design/icons/plan-selected.png')} style={styles.icon} />}
        />
        {history.cloudUnavailable && history.status === 'ready' && <Text style={styles.notice}>Totals include only activities on this device.</Text>}
        <PersonalDetails details={draft ?? displayDetails} editing={!!draft} busy={busy} error={!!draft}
          message={message} onChange={change} onCalendar={() => { Keyboard.dismiss(); setCalendar(true); }}
          onEdit={() => { setMessage(''); setDraft(saved); }}
          onCancel={() => { setCalendar(false); setMessage(''); setDraft(null); }}
          onSave={() => { void save(); }}
        />
        {calendar && draft && <DateTimePicker mode="date" maximumDate={new Date()}
          value={isDateOnly(draft.dob) && draft.dob <= localDateOnly() ? new Date(draft.dob + 'T12:00:00') : new Date()}
          onChange={(event, value) => {
            setCalendar(false);
            if (event.type === 'set' && value) change('dob', localDateOnly(value));
          }}
        />}
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FCFAF6' },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 32, gap: 20 },
  icon: { width: 26, height: 26, tintColor: '#B74108' },
  notice: { fontSize: 14, color: '#6C574A', padding: 10 },
});

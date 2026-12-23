import * as SecureStore from 'expo-secure-store';
import { Alert, Platform } from 'react-native';

const acknowledgementKey = 'torto.workoutLocationDisclosure.v1';
let acknowledged = false;

export async function confirmWorkoutLocationDisclosure(): Promise<void> {
  if (Platform.OS !== 'android' || acknowledged) return;
  if (await SecureStore.getItemAsync(acknowledgementKey).catch(() => null) === 'accepted') {
    acknowledged = true;
    return;
  }

  const accepted = await new Promise<boolean>(resolve => {
    Alert.alert(
      'Record your workout location',
      'Torto uses precise location to record your route, distance, and pace during a run or walk you start. Recording continues in the background, including while the screen is locked. You can pause or end it in Torto. Saved workout routes can be stored in your Torto account so you can access them later.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
  if (!accepted) throw new Error('Workout recording was cancelled.');
  acknowledged = true;
  await SecureStore.setItemAsync(acknowledgementKey, 'accepted').catch(() => undefined);
}

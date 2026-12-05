import type { ImageSourcePropType } from 'react-native';
import type { AudioSource } from 'expo-audio';
import type { JettMouthState } from '@/domain/jettLipSync';

/** Static requires ensure Metro bundles every frame and the local MP3. */
export const jettFrameAssets: Record<JettMouthState, ImageSourcePropType> = {
  X: require('../../../artifacts/jet/frames/mouth-X.png'),
  A: require('../../../artifacts/jet/frames/mouth-A.png'),
  B: require('../../../artifacts/jet/frames/mouth-B.png'),
  C: require('../../../artifacts/jet/frames/mouth-C.png'),
  D: require('../../../artifacts/jet/frames/mouth-D.png'),
  E: require('../../../artifacts/jet/frames/mouth-E.png'),
  F: require('../../../artifacts/jet/frames/mouth-F.png'),
  G: require('../../../artifacts/jet/frames/mouth-G.png'),
};

export const jettIntroAudio: AudioSource = require('../../../artifacts/jet/audio/jett-intro.mp3');

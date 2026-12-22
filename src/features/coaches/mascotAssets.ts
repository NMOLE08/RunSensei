import type { ImageSourcePropType } from 'react-native';
import type { CoachId } from '@/domain/coachSelection';
import { mentorPersonaFor } from '@/domain/mentorPersonas';

export type CoachDefinition = Readonly<{
  id: CoachId;
  name: string;
  title: string;
  poster: ImageSourcePropType;
  video: number;
}>;

export const coachDefinitions: Readonly<Record<CoachId, CoachDefinition>> = {
  moss: {
    id: 'moss',
    name: mentorPersonaFor('moss').displayName,
    title: mentorPersonaFor('moss').roleTitle,
    poster: require('../../../assets/coaches/moss-intro.jpg'),
    video: require('../../../assets/coaches/moss-intro.mp4'),
  },
  jett: {
    id: 'jett',
    name: mentorPersonaFor('jett').displayName,
    title: mentorPersonaFor('jett').roleTitle,
    poster: require('../../../assets/coaches/jett-intro.jpg'),
    video: require('../../../assets/coaches/jett-intro.mp4'),
  },
};

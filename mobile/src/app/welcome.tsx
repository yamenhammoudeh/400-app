import { useLocalSearchParams } from 'expo-router';

import { WelcomeScreen } from '@/screens/welcome';

export default function WelcomeRoute() {
  const { mode, next } = useLocalSearchParams<{ mode?: 'start' | 'save' | 'sign-in'; next?: string }>();
  return <WelcomeScreen initialMode={mode} next={next} />;
}

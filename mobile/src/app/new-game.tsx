import { Redirect } from 'expo-router';

import { useAuth } from '@/providers/auth';
import { NewGameScreen } from '@/screens/new-game';

export default function NewGameRoute() {
  const { ready, session } = useAuth();
  if (ready && !session) return <Redirect href={{ pathname: '/welcome', params: { next: '/new-game' } }} />;
  return <NewGameScreen />;
}

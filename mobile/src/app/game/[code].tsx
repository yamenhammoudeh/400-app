import { useLocalSearchParams } from 'expo-router';

import { normalizeGameCode } from '@/lib/rules';
import { GameScreen } from '@/screens/game';

export default function GameRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const normalized = normalizeGameCode(code ?? '');
  return <GameScreen key={normalized} code={normalized} />;
}

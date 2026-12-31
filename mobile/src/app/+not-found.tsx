import { router, Stack } from 'expo-router';

import { Screen } from '@/components/screen';
import { EmptyState } from '@/components/surfaces';

export default function NotFound() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not found' }} />
      <Screen safeTop={false}>
        <EmptyState icon="cards" title="This page doesn’t exist" body="The link may be wrong or the game was deleted."
          action={{ label: 'Go home', onPress: () => router.replace('/') }} />
      </Screen>
    </>
  );
}

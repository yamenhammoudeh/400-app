import { Stack, useLocalSearchParams } from 'expo-router';

import { UserProfileScreen } from '@/screens/profile';

export default function UserRoute() {
  const { username } = useLocalSearchParams<{ username: string }>();
  return (
    <>
      <Stack.Screen options={{ title: `@${username}` }} />
      <UserProfileScreen username={username ?? ''} />
    </>
  );
}

import { useState } from 'react';

import { Button } from '@/components/button';
import { setFollowing } from '@/lib/api';
import { errorMessage } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { useToast } from '@/providers/toast';

export function FollowButton({ userId: other, following, onChange, size = 'sm' }: {
  userId: string; following: boolean; onChange: (following: boolean) => void; size?: 'sm' | 'md';
}) {
  const { userId, requireIdentity } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (userId === other) return null;

  return (
    <Button
      size={size}
      kind={following ? 'secondary' : 'primary'}
      icon={following ? 'personCheck' : 'personAdd'}
      label={following ? 'Following' : 'Follow'}
      loading={busy}
      onPress={async () => {
        if (!requireIdentity() || !userId) return;
        setBusy(true);
        try {
          await setFollowing(userId, other, !following);
          onChange(!following);
        } catch (e) {
          toast(errorMessage(e), 'error');
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

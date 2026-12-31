import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { IconButton } from '@/components/button';
import { Card } from '@/components/surfaces';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { addComment, deleteComment, getComments } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Comment } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useToast } from '@/providers/toast';
import { space, useColors } from '@/theme';

export function Comments({ gameId }: { gameId: string }) {
  const c = useColors();
  const toast = useToast();
  const { userId, requireIdentity } = useAuth();
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const load = () => getComments(gameId).then(setComments).catch(() => {});
    load();
    const channel = supabase
      .channel(`comments:${gameId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_comments', filter: `game_id=eq.${gameId}` }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [gameId]);

  const send = async () => {
    if (!requireIdentity() || !draft.trim()) return;
    setSending(true);
    try {
      await addComment(gameId, draft);
      setDraft('');
      setComments(await getComments(gameId));
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <Card style={{ gap: space.md }}>
      {comments.length === 0 && (
        <Text variant="small" color="textMuted">No comments yet. Congratulate the winners or call for a rematch.</Text>
      )}
      {comments.map((cm) => {
        const name = cm.author?.display_name ?? 'Player';
        return (
          <View key={cm.id} style={styles.comment}>
            <Pressable onPress={() => cm.author?.username && router.push(`/u/${cm.author.username}`)}>
              <Avatar name={name} url={cm.author?.avatar_url} color={cm.author?.avatar_color} size={32} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="small">
                <Text variant="small" weight="800">{name}</Text>
                <Text variant="small" color="textMuted">  {timeAgo(cm.created_at)}</Text>
              </Text>
              <Text variant="body">{cm.body}</Text>
            </View>
            {cm.user_id === userId && (
              <IconButton
                icon="trash"
                label="Delete comment"
                size={32}
                color={c.textMuted}
                onPress={() => deleteComment(cm.id).then(() => setComments((list) => list.filter((x) => x.id !== cm.id))).catch((e) => toast(errorMessage(e), 'error'))}
              />
            )}
          </View>
        );
      })}
      <TextField
        placeholder="Write a comment…"
        value={draft}
        onChangeText={setDraft}
        maxLength={280}
        returnKeyType="send"
        onSubmitEditing={send}
        right={<IconButton icon="send" label="Send comment" color={draft.trim() ? c.accent : c.textMuted} onPress={send} size={36} />}
        editable={!sending}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  comment: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
});

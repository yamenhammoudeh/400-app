import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Loading } from '@/components/surfaces';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { updateProfile, uploadAvatar } from '@/lib/api';
import { errorMessage } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useToast } from '@/providers/toast';
import { space, useColors } from '@/theme';

const COLORS = ['#0F7A55', '#2F6FED', '#E0384F', '#E8A923', '#7B4FD6', '#0F8B8D', '#C2410C', '#BE185D'];

export function EditProfileScreen() {
  const { profile } = useAuth();
  // The form copies the profile into local state once, so wait until it's loaded
  if (!profile) return <Screen safeTop={false}><Loading /></Screen>;
  return <EditProfileForm profile={profile} />;
}

function EditProfileForm({ profile }: { profile: Profile }) {
  const c = useColors();
  const toast = useToast();
  const { refreshProfile, isGuest } = useAuth();
  const [name, setName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username ?? '');
  const [bio, setBio] = useState(profile.bio ?? '');
  const [city, setCity] = useState(profile.city ?? '');
  const [color, setColor] = useState(profile.avatar_color ?? COLORS[0]);
  const [avatar, setAvatar] = useState(profile.avatar_url ?? null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usernameValid = !username || /^[A-Za-z0-9_]{3,20}$/.test(username);

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (result.canceled) return;
    setUploading(true);
    try {
      const asset = result.assets[0];
      setAvatar(await uploadAvatar(profile.id, asset.uri, asset.mimeType ?? 'image/jpeg'));
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateProfile(profile.id, {
        display_name: name.trim(),
        username: username.trim() || null,
        bio: bio.trim() || null,
        city: city.trim() || null,
        avatar_color: color,
        avatar_url: avatar,
      });
      await refreshProfile();
      toast('Profile updated');
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen safeTop={false}>
      <View style={styles.avatarBlock}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change photo" onPress={pick}>
          <Avatar name={name || profile.display_name} url={avatar} color={color} size={104} />
          <View style={[styles.camera, { backgroundColor: c.text, borderColor: c.background }]}>
            <Icon name="camera" size={16} color={c.background} />
          </View>
        </Pressable>
        {uploading && <Text variant="small" color="textMuted">Uploading…</Text>}
        {avatar && <Button kind="ghost" size="sm" label="Remove photo" onPress={() => setAvatar(null)} />}
        <View style={styles.swatches}>
          {COLORS.map((col) => (
            <Pressable key={col} accessibilityRole="button" accessibilityLabel={`Color ${col}`} accessibilityState={{ selected: col === color }}
              onPress={() => setColor(col)} style={[styles.swatch, { backgroundColor: col, borderColor: col === color ? c.text : 'transparent' }]} />
          ))}
        </View>
      </View>

      <View style={{ gap: space.lg }}>
        <TextField label="Name" value={name} onChangeText={setName} maxLength={40} autoCapitalize="words" />
        <TextField
          label="Username"
          value={username}
          onChangeText={(t) => setUsername(t.replace(/[^A-Za-z0-9_]/g, ''))}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
          left={<Text variant="body" color="textMuted">@</Text>}
          hint={isGuest ? 'Save your profile to get found by friends.' : 'Friends find you and add you to games with this.'}
          error={usernameValid ? null : 'Use 3–20 letters, numbers or underscores.'}
        />
        <TextField label="City" value={city} onChangeText={setCity} maxLength={40} placeholder="Where do you play?" />
        <TextField label="About" value={bio} onChangeText={setBio} maxLength={160} multiline placeholder="Best partner? Favorite bid?" style={{ minHeight: 72, textAlignVertical: 'top' }} />
        {error && <Text variant="small" style={{ color: c.negative }}>{error}</Text>}
        <Button label="Save" size="lg" loading={saving} disabled={!name.trim() || !usernameValid || uploading} onPress={save} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatarBlock: { alignItems: 'center', gap: space.md, marginBottom: space.xl },
  camera: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 3 },
  swatches: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', justifyContent: 'center' },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 3 },
});

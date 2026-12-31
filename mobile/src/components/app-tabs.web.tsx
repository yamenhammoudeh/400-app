import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { radius, space, useColors } from '@/theme';

// On the web the app is mostly opened from a shared link on a phone, so it keeps a bottom bar
export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <Bar>
          <TabTrigger name="index" href="/" asChild><TabButton icon="cards" label="Games" /></TabTrigger>
          <TabTrigger name="feed" href="/feed" asChild><TabButton icon="feed" label="Feed" /></TabTrigger>
          <TabTrigger name="players" href="/players" asChild><TabButton icon="leaderboard" label="Players" /></TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild><TabButton icon="person" label="Profile" /></TabTrigger>
        </Bar>
      </TabList>
    </Tabs>
  );
}

function Bar({ children, ...props }: ComponentProps<typeof View>) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View {...props} style={[styles.bar, { backgroundColor: c.card, borderColor: c.border, paddingBottom: insets.bottom + space.sm }]}>
      <View style={styles.inner}>{children}</View>
    </View>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> & { icon: IconName; label: string };

function TabButton({ icon, label, isFocused, ...props }: TabButtonProps) {
  const c = useColors();
  const color = isFocused ? c.accent : c.textMuted;
  return (
    <Pressable {...props} accessibilityRole="tab" accessibilityState={{ selected: isFocused }} style={styles.tab}>
      <View style={[styles.pill, isFocused && { backgroundColor: c.cardAlt }]}>
        <Icon name={icon} size={22} color={color} />
      </View>
      <Text variant="small" weight="700" style={{ color, fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.sm, alignItems: 'center' },
  inner: { flexDirection: 'row', width: '100%', maxWidth: 640 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  pill: { width: 56, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});

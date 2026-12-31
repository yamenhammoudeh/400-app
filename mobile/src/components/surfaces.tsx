import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { radius, space, useColors } from '@/theme';

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const c = useColors();
  const body = [styles.card, { backgroundColor: c.card, borderColor: c.border }, style];
  if (!onPress) return <View style={body}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [body, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

/** The green playing surface used for scoreboards and calls to action. */
export function Felt({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <LinearGradient colors={[c.feltTop, c.feltBottom]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.felt, style]}>
      <Text style={styles.suits} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">♠ ♥ ♦ ♣</Text>
      {children}
    </LinearGradient>
  );
}

export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <Text variant="caption" color="textMuted">{children}</Text>
      {action}
    </View>
  );
}

export function EmptyState({ icon, title, body, action }: {
  icon: IconName; title: string; body: string; action?: { label: string; onPress: () => void };
}) {
  const c = useColors();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: c.cardAlt }]}>
        <Icon name={icon} size={28} color={c.accent} />
      </View>
      <Text variant="heading" align="center">{title}</Text>
      <Text variant="small" color="textMuted" align="center" style={{ maxWidth: 300 }}>{body}</Text>
      {action && <Button label={action.label} onPress={action.onPress} style={{ marginTop: space.sm }} />}
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={c.accent} />
    </View>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.error, { backgroundColor: c.team2Soft }]}>
      <Text variant="small" style={{ flex: 1, color: c.negative }}>{message}</Text>
      {onRetry && <Button kind="ghost" size="sm" label="Retry" onPress={onRetry} />}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress: () => void; icon?: IconName }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? c.text : c.cardAlt },
        pressed && { opacity: 0.8 },
      ]}>
      {icon && <Icon name={icon} size={16} color={selected ? c.background : c.text} />}
      <Text variant="small" weight="700" style={{ color: selected ? c.background : c.text }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg },
  felt: { borderRadius: radius.xl, padding: space.xl, overflow: 'hidden' },
  suits: {
    position: 'absolute', right: -6, top: -14, fontSize: 64, letterSpacing: -6,
    color: 'rgba(255,255,255,0.06)', fontWeight: '900',
  },
  sectionTitle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: space.xl, marginBottom: space.sm, minHeight: 32,
  },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xxl, paddingHorizontal: space.lg },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  loading: { paddingVertical: space.xxl, alignItems: 'center' },
  error: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, padding: space.md, gap: space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, height: 34, borderRadius: radius.pill },
});

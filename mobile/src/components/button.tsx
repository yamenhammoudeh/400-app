import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { radius, space, useColors } from '@/theme';

type Kind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ivory';

export type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  kind?: Kind;
  size?: 'md' | 'lg' | 'sm';
  icon?: IconName;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  haptic?: boolean;
};

export function tap(style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) {
  if (Platform.OS !== 'web') Haptics.impactAsync(style).catch(() => {});
}

export function Button({ label, kind = 'primary', size = 'md', icon, loading, disabled, style, haptic = true, onPress, ...rest }: ButtonProps) {
  const c = useColors();
  const palette: Record<Kind, { bg: string; fg: string; border?: string }> = {
    primary: { bg: c.accent, fg: c.accentText },
    secondary: { bg: c.cardAlt, fg: c.text },
    ghost: { bg: 'transparent', fg: c.accent },
    danger: { bg: 'transparent', fg: c.negative, border: c.border },
    ivory: { bg: c.ivory, fg: '#0B3A29' },
  };
  const { bg, fg, border } = palette[kind];
  const height = size === 'lg' ? 56 : size === 'sm' ? 36 : 48;
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={(e) => {
        if (haptic) tap();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        styles.base,
        { height, backgroundColor: bg, paddingHorizontal: size === 'sm' ? space.md : space.xl },
        border && { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: border },
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        inactive && { opacity: 0.45 },
        style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={size === 'sm' ? 16 : 20} color={fg} />}
          <Text variant={size === 'sm' ? 'small' : 'body'} weight="700" style={{ color: fg }}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color, badge, size = 40 }: {
  icon: IconName; label: string; onPress: () => void; color?: string; badge?: number; size?: number;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.icon, { width: size, height: size }, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} color={color ?? c.text} size={22} />
      {!!badge && (
        <View style={[styles.badge, { backgroundColor: c.negative, borderColor: c.background }]}>
          <Text variant="caption" style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  icon: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  badge: {
    position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
  },
  badgeText: { color: '#fff', fontSize: 10, lineHeight: 12, letterSpacing: 0 },
});

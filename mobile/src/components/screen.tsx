import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import { maxWidth, space, useColors } from '@/theme';

type ScreenProps = {
  children: ReactNode;
  /** Large title drawn by the screen itself (tab screens have no navigation header). */
  title?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Pad for the top safe area; off for screens under a navigation header. */
  safeTop?: boolean;
  footer?: ReactNode;
};

export function Screen({ children, title, subtitle, headerRight, refreshing, onRefresh, safeTop = true, footer }: ScreenProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, { paddingTop: (safeTop ? insets.top : 0) + space.lg, paddingBottom: insets.bottom + 120 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.accent} /> : undefined}>
        <View style={styles.inner}>
          {title && (
            <View style={styles.header}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="hero" accessibilityRole="header">{title}</Text>
                {subtitle && <Text variant="small" color="textMuted">{subtitle}</Text>}
              </View>
              {headerRight && <View style={styles.headerRight}>{headerRight}</View>}
            </View>
          )}
          {children}
        </View>
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, alignItems: 'center' },
  inner: { width: '100%', maxWidth },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});

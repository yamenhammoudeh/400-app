import type { ReactNode } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Text } from '@/components/text';
import { fonts, radius, space, useColors } from '@/theme';

export type TextFieldProps = TextInputProps & { label?: string; hint?: string; error?: string | null; left?: ReactNode; right?: ReactNode };

export function TextField({ label, hint, error, left, right, style, ...rest }: TextFieldProps) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      {label && <Text variant="small" weight="700">{label}</Text>}
      <View style={[styles.box, { backgroundColor: c.card, borderColor: error ? c.negative : c.border }]}>
        {left}
        <TextInput
          placeholderTextColor={c.textMuted}
          style={[styles.input, { color: c.text, fontFamily: fonts.body }, style]}
          {...rest}
        />
        {right}
      </View>
      {error ? (
        <Text variant="small" style={{ color: c.negative }}>{error}</Text>
      ) : hint ? (
        <Text variant="small" color="textMuted">{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 50,
    borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.md,
  },
  input: { flex: 1, fontSize: 17, paddingVertical: space.md, minWidth: 0 },
});

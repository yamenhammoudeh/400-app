import { Text as RNText, type TextProps } from 'react-native';

import { fonts, type, useColors, type Colors } from '@/theme';

type Variant = keyof typeof type | 'number';

export type AppTextProps = TextProps & {
  variant?: Variant;
  color?: keyof Colors;
  /** Size for the `number` variant. */
  size?: number;
  weight?: '500' | '600' | '700' | '800' | '900';
  align?: 'left' | 'center' | 'right';
};

export function Text({ variant = 'body', color = 'text', size, weight, align, style, ...rest }: AppTextProps) {
  const colors = useColors();
  const base = variant === 'number'
    ? { fontFamily: fonts.number, fontSize: size ?? 28, lineHeight: (size ?? 28) * 1.1, fontWeight: '800' as const, fontVariant: ['tabular-nums' as const] }
    : { fontFamily: fonts.body, ...type[variant] };
  return (
    <RNText
      style={[base, { color: colors[color] }, weight && { fontWeight: weight }, align && { textAlign: align }, style]}
      {...rest}
    />
  );
}

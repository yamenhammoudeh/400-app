import '@/global.css';

import { Platform, useColorScheme } from 'react-native';

// Card table: felt green for the playing surface, ivory score cards, blue vs red teams.
const palette = {
  light: {
    background: '#F1F4F0',
    card: '#FFFFFF',
    cardAlt: '#E7ECE6',
    border: '#D9E0D8',
    text: '#0F1A15',
    textMuted: '#5B6A62',
    accent: '#0F7A55',
    accentText: '#FFFFFF',
    feltTop: '#13704F',
    feltBottom: '#0B4632',
    ivory: '#FBF8EF',
    team1: '#2F6FED',
    team1Soft: '#E3ECFF',
    team2: '#E0384F',
    team2Soft: '#FDE4E8',
    gold: '#E8A923',
    positive: '#13865B',
    negative: '#D33A4C',
    overlay: 'rgba(8, 19, 14, 0.45)',
  },
  dark: {
    background: '#08130E',
    card: '#11211A',
    cardAlt: '#182C23',
    border: '#24392F',
    text: '#EDF3EE',
    textMuted: '#93A79C',
    accent: '#2BB47F',
    accentText: '#04140D',
    feltTop: '#115C42',
    feltBottom: '#082F21',
    ivory: '#FBF8EF',
    team1: '#6D9BFF',
    team1Soft: '#17264A',
    team2: '#FF6B7E',
    team2Soft: '#401A22',
    gold: '#F4BE45',
    positive: '#3CCB8F',
    negative: '#FF6B7E',
    overlay: 'rgba(0, 0, 0, 0.6)',
  },
} as const;

export type Colors = { [K in keyof typeof palette.light]: string };

export function useColors(): Colors {
  return palette[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export function teamColor(colors: Colors, team: number) {
  return team === 1 ? colors.team1 : colors.team2;
}

export function teamSoft(colors: Colors, team: number) {
  return team === 1 ? colors.team1Soft : colors.team2Soft;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const maxWidth = 640;

export const fonts = {
  // Rounded, heavy digits read best on a scoreboard across the table
  number: Platform.select({ ios: 'ui-rounded', web: 'var(--font-rounded)', default: undefined }),
  body: Platform.select({ web: 'var(--font-display)', default: undefined }),
};

export const type = {
  hero: { fontSize: 34, lineHeight: 40, fontWeight: '800' as const, letterSpacing: -0.5 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '800' as const, letterSpacing: -0.3 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '700' as const },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '500' as const },
  small: { fontSize: 14, lineHeight: 19, fontWeight: '500' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const, letterSpacing: 0.6, textTransform: 'uppercase' as const },
};

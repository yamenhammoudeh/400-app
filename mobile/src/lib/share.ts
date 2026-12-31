import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';

import { formatPoints } from '@/lib/rules';
import type { GameSummary } from '@/lib/types';

/** The public link for a game: the website when one is configured, otherwise an app link. */
export function gameUrl(code: string): string {
  const web = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, '');
  if (web) return `${web}/game/${code}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/game/${code}`;
  return Linking.createURL(`/game/${code}`);
}

export function teamLabel(game: GameSummary, team: 1 | 2): string {
  return game.players.filter((p) => p.team === team).map((p) => p.name).join(' & ') || `Team ${team}`;
}

export function shareText(game: GameSummary): string {
  const url = gameUrl(game.code);
  const s = game.scores;
  const line = (team: 1 | 2) => {
    const [a, b] = team === 1 ? [s[0], s[2]] : [s[1], s[3]];
    return `${teamLabel(game, team)}: ${formatPoints(a)} / ${formatPoints(b)}`;
  };
  if (game.status === 'finished' && game.winning_team) {
    return `🏆 ${teamLabel(game, game.winning_team)} won at 400 after ${game.round_count} rounds!\n${line(1)}\n${line(2)}\n${url}`;
  }
  return `Follow our game of 400 live (code ${game.code}):\n${line(1)}\n${line(2)}\n${url}`;
}

/** Opens the share sheet, or copies the text where sharing isn't available. */
export async function shareGame(game: GameSummary): Promise<'shared' | 'copied'> {
  const message = shareText(game);
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav?.share) {
      try {
        await nav.share({ text: message });
        return 'shared';
      } catch {
        // fall through to copy
      }
    }
    await Clipboard.setStringAsync(message);
    return 'copied';
  }
  await Share.share({ message });
  return 'shared';
}

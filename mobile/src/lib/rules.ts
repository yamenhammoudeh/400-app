// Rules of 400 as scored by this app. The database applies the same rules
// (supabase/migrations) and has the final say; these mirror it for instant previews.

export const ALLOWED_BIDS = [2, 3, 4, 5, 6, 7, 10, 12, 14, 16, 27, 41] as const;
export const DEFAULT_TARGET = 41;
export const TARGET_OPTIONS = [31, 41, 51, 61] as const;

export type Team = 1 | 2;
export type Round = { bids: number[]; made: boolean[] };

/** Seats 1 & 3 play together against seats 2 & 4. */
export function teamOfSeat(seat: number): Team {
  return seat % 2 === 1 ? 1 : 2;
}

export function seatsOfTeam(team: Team): [number, number] {
  return team === 1 ? [1, 3] : [2, 4];
}

export function roundPoints(bid: number, made: boolean): number {
  return made ? bid : -bid;
}

export function seatScores(rounds: Round[]): number[] {
  const scores = [0, 0, 0, 0];
  for (const round of rounds) {
    for (let i = 0; i < 4; i++) scores[i] += roundPoints(round.bids[i], round.made[i]);
  }
  return scores;
}

/** A team wins when one partner reaches the target while the other is not negative. */
export function winningTeam(scores: number[], target = DEFAULT_TARGET): Team | null {
  const won = (a: number, b: number) => (a >= target && b >= 0) || (b >= target && a >= 0);
  if (won(scores[0], scores[2])) return 1;
  if (won(scores[1], scores[3])) return 2;
  return null;
}

/** How close a team is to winning, from 0 to 1, for progress bars. */
export function teamProgress(scores: number[], team: Team, target = DEFAULT_TARGET): number {
  const [a, b] = seatsOfTeam(team).map((s) => scores[s - 1]);
  const best = Math.max(a, b);
  return Math.max(0, Math.min(1, best / target));
}

/** Rounds of running totals per seat, for the history table. */
export function runningTotals(rounds: Round[]): number[][] {
  const totals: number[][] = [];
  let current = [0, 0, 0, 0];
  for (const round of rounds) {
    current = current.map((v, i) => v + roundPoints(round.bids[i], round.made[i]));
    totals.push(current);
  }
  return totals;
}

export function formatPoints(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}

export function normalizeGameCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

/** Game codes leave out 0/O and 1/I so they can be read aloud without mix-ups. */

export function isGameCode(input: string): boolean {
  return /^[A-HJ-NP-Z2-9]{6}$/.test(input);
}

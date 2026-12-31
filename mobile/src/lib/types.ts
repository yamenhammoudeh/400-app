export type Profile = {
  id: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  avatar_color: string;
  bio: string | null;
  city: string | null;
  is_guest: boolean;
  created_at: string;
};

export type Seat = {
  seat: number;
  team: 1 | 2;
  user_id: string | null;
  name: string;
  guest_name: string | null;
  username: string | null;
  avatar_url: string | null;
  avatar_color: string | null;
};

export type GameStatus = 'active' | 'finished' | 'abandoned';

export type GameSummary = {
  id: string;
  code: string;
  created_by: string;
  title: string | null;
  status: GameStatus;
  visibility: 'public' | 'unlisted';
  target_score: number;
  winning_team: 1 | 2 | null;
  pending_bids: number[] | null;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
  players: Seat[];
  scores: number[];
  round_count: number;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
};

export type RoundRow = {
  id: number;
  game_id: string;
  round_no: number;
  bids: number[];
  made: boolean[];
  created_by: string | null;
  created_at: string;
};

export type Comment = {
  id: number;
  game_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author?: Pick<Profile, 'display_name' | 'username' | 'avatar_url' | 'avatar_color'>;
};

export type PlayerStats = {
  user_id: string;
  games_played: number;
  wins: number;
  rounds_played: number;
  rounds_made: number;
  best_bid: number;
};

export type LeaderboardRow = PlayerStats & Pick<Profile, 'username' | 'display_name' | 'avatar_url' | 'avatar_color'>;

export type NotificationType =
  | 'added_to_game' | 'round' | 'game_finished' | 'friend_won' | 'new_follower' | 'comment' | 'like' | 'seat_claimed';

export type AppNotification = {
  id: number;
  type: NotificationType;
  actor_id: string | null;
  game_id: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
  actor?: Pick<Profile, 'display_name' | 'username' | 'avatar_url' | 'avatar_color'> | null;
  game?: { code: string; title: string | null } | null;
};

/** What the new-game form collects for each seat. */
export type SeatDraft = { userId: string | null; name: string; username?: string | null };

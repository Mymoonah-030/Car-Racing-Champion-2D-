export interface User {
  username: string;
  totalScore: number;
}

export type GameMode = "guest" | "bot" | "player2";

export interface LeaderboardEntry {
  position: number;
  name: string;
  score: number;
  isGuest: boolean;
}

export interface GameStats {
  scoreP1: number;
  scoreP2?: number;
  scoreBot?: number;
  distance: number;
  distanceP1?: number;
  distanceP2?: number;
  crashedP1: boolean;
  crashedP2?: boolean;
  crashedBot?: boolean;

  livesP1?: number;
  livesP2?: number;
}

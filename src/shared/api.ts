import type { PublicPuzzle, Pt } from './glint';

export type Shot = { angle: number; lit: number[]; points: Pt[] };

export type Crowd = {
  players: number;
  perfect: number;
  firstShotPerfect: number;
  scores: Record<string, number>; // best score → players
  spectrum: Record<string, [number, number]>; // 1° bin → [players, sum of their best scores]
  windows: [number, number][]; // angle ranges that light every crystal (revealed once you finish)
};

export type Me = {
  username: string | null;
  shots: Shot[];
  done: boolean;
  best: number;
  streak: number;
  maxStreak: number;
  played: number;
  perfects: number;
};

export type InitResponse = {
  type: 'init';
  day: number;
  today: number;
  puzzle: PublicPuzzle;
  me: Me;
  crowd: Crowd | null; // only after you've finished, so it can't spoil the answer
  playersSoFar: number;
};

export type ShotRequest = { angle: number };
export type ShotResponse = { type: 'shot'; shot: Shot; me: Me; crowd: Crowd | null };
export type FlairResponse = { type: 'flair'; ok: boolean; text: string };
export type ErrorResponse = { status: 'error'; message: string };

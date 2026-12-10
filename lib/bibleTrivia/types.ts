/** Who Knows the Bible Better? — shared types (page, server and tests). */
export type TriviaCategory = 'Old Testament' | 'New Testament' | 'Psalms' | 'Parables';

export interface TriviaQuestion {
  id: string;
  category: TriviaCategory;
  question: string;
  options: [string, string, string, string];
  correctAnswer: string;
  kjvReference: string;
  verseText: string;
  difficulty: 1 | 2 | 3;
}

export type TriviaMode = 'solo' | 'daily' | 'challenge' | 'practice';
export type PowerUp = 'fiftyFifty' | 'hint' | 'double';

export interface TriviaAnswer {
  questionId: string;
  selected: string; // '' when time ran out
  timeMs: number;
  power?: PowerUp | null;
}

export interface ScoredAnswer extends TriviaAnswer {
  correct: boolean;
  points: number;
}

export interface TriviaRoundResult {
  score: number;
  correct: number;
  total: number;
  bestStreak: number;
  durationMs: number;
  answers: ScoredAnswer[];
}

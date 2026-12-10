export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  criteria: string;
  tier: 'bronze' | 'silver' | 'gold';
  iconKind: 'scroll' | 'flame' | 'tablets' | 'boat' | 'harp' | 'mustard' | 'lamp' | 'crown';
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'first_witness',
    title: 'First Witness',
    description: 'Complete your first KJV trivia round.',
    criteria: '1 round completed',
    tier: 'bronze',
    iconKind: 'scroll',
  },
  {
    id: 'fivefold_streak',
    title: 'Fivefold Streak',
    description: 'Answer 5 consecutive questions accurately without a miss.',
    criteria: 'Best streak of 5+',
    tier: 'silver',
    iconKind: 'flame',
  },
  {
    id: 'ot_sage',
    title: 'Old Testament Sage',
    description: 'Master a round in the Old Testament with at least 80% accuracy.',
    criteria: '80%+ in Old Testament',
    tier: 'silver',
    iconKind: 'tablets',
  },
  {
    id: 'gospel_chronicler',
    title: 'Gospel Chronicler',
    description: 'Score 80% or higher in a New Testament round.',
    criteria: '80%+ in New Testament',
    tier: 'silver',
    iconKind: 'boat',
  },
  {
    id: 'psalmist_harp',
    title: "Psalmist's Harp",
    description: 'Score 80% or higher in a Psalms round.',
    criteria: '80%+ in Psalms',
    tier: 'silver',
    iconKind: 'harp',
  },
  {
    id: 'parable_keeper',
    title: 'Parable Keeper',
    description: 'Score 80% or higher in a Parables round.',
    criteria: '80%+ in Parables',
    tier: 'silver',
    iconKind: 'mustard',
  },
  {
    id: 'daily_lamp',
    title: 'Daily Lamp',
    description: 'Complete a Daily Verse Challenge.',
    criteria: '1+ Daily Verse challenge',
    tier: 'bronze',
    iconKind: 'lamp',
  },
  {
    id: 'berean_scholar',
    title: 'Berean Scholar',
    description: 'Reach 2,500 lifetime points across KJV trivia rounds.',
    criteria: '2,500+ total points',
    tier: 'gold',
    iconKind: 'crown',
  },
];

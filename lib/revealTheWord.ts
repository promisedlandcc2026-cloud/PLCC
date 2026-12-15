const puzzles = [
  { word:'LIGHT', verse:'Thy word is a lamp unto my feet, and a LIGHT unto my path.', reference:'Psalm 119:105', clue:'It helps you see in the dark.', choices:['SOUND','LIGHT','CLOUD'], letters:'TGHIL' },
  { word:'LOVE', verse:'He that loveth not knoweth not God; for God is LOVE.', reference:'1 John 4:8', clue:'We show this when we care for others.', choices:['LOVE','FEAR','GOLD'], letters:'VELO' },
  { word:'JOY', verse:'The JOY of the LORD is your strength.', reference:'Nehemiah 8:10', clue:'It means deep gladness.', choices:['RAIN','JOY','REST'], letters:'YJO' },
  { word:'FAITH', verse:'For we walk by FAITH, not by sight.', reference:'2 Corinthians 5:7', clue:'It means trusting God even when we cannot see what comes next.', choices:['SIGHT','SLEEP','FAITH'], letters:'HTAIF' },
  { word:'PEACE', verse:'PEACE I leave with you, my peace I give unto you.', reference:'John 14:27', clue:'A calm heart instead of worry.', choices:['PEACE','DUST','THUNDER'], letters:'CEAPE' },
  { word:'PRAY', verse:'PRAY without ceasing.', reference:'1 Thessalonians 5:17', clue:'To talk to God.', choices:['RUN','PRAY','JUMP'], letters:'YRAP' },
  { word:'KIND', verse:'And be ye KIND one to another, tenderhearted, forgiving one another.', reference:'Ephesians 4:32', clue:'Being gentle and helpful to someone.', choices:['LOUD','FAST','KIND'], letters:'DNKI' },
  { word:'HOPE', verse:'Now the God of HOPE fill you with all joy and peace in believing.', reference:'Romans 15:13', clue:'It helps you look forward with trust.', choices:['HOPE','GRAIN','STONE'], letters:'PEHO' },
  { word:'TRUST', verse:'TRUST in the LORD with all thine heart; and lean not unto thine own understanding.', reference:'Proverbs 3:5', clue:'To rely on someone.', choices:['LISTEN','TRUST','BUILD'], letters:'SURTT' },
  { word:'THANKS', verse:'In every thing give THANKS.', reference:'1 Thessalonians 5:18', clue:'We give this when we are grateful.', choices:['THANKS','WATER','GOLD'], letters:'KSNAHT' },
  { word:'GOOD', verse:'O taste and see that the LORD is GOOD: blessed is the man that trusteth in him.', reference:'Psalm 34:8', clue:'The opposite of bad.', choices:['TALL','FAST','GOOD'], letters:'OGDO' },
  { word:'WISE', verse:'He that walketh with WISE men shall be wise.', reference:'Proverbs 13:20', clue:'A person who makes thoughtful choices.', choices:['WISE','QUIET','QUICK'], letters:'ESWI' },
  { word:'SHEPHERD', verse:'The LORD is my SHEPHERD; I shall not want.', reference:'Psalm 23:1', clue:'This person takes care of sheep.', choices:['FARMER','SHEPHERD','FISHER'], letters:'HERPSEHD' },
  { word:'FRUIT', verse:'But the FRUIT of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith.', reference:'Galatians 5:22', clue:'An apple or a mango is one of these.', choices:['ROOT','LEAF','FRUIT'], letters:'TUFRI' },
];

export const REVEAL_REWARD = 5;

export function revealDay(date = new Date()): string {
  return new Date(date.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
}

export function revealPuzzle(day: string) {
  const dayIndex = (Date.parse(day) - Date.UTC(2026, 11, 15)) / 86400_000;
  return puzzles[((dayIndex % puzzles.length) + puzzles.length) % puzzles.length];
}

export function isRevealAnswer(value: unknown, word: string): boolean {
  return typeof value === 'string' && value.length <= 40 && value.trim().toUpperCase() === word;
}

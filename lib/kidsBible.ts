/* My Bible (Kids View) — content and progress.
   Stories, quizzes and memory verses come from the "Bible Adventures for Kids"
   prototype. Scripture quotations are KJV (public domain); story pages are
   retellings for children. */

export type BibleStory = {
  id: string;
  title: string;
  emoji: string;
  age: string;
  pages: Array<{ text: string; illustration: string }>;
};

export type BibleQuiz = {
  id: string;
  title: string;
  emoji: string;
  questions: Array<{ q: string; options: string[]; answer: number }>;
};

export type MemoryVerse = { id: string; ref: string; text: string; wordsToHide: string[] };

export type BibleProgress = {
  storiesCompleted: string[];
  quizzesCompleted: string[];
  versesMemorized: string[];
  stars: number;
};

export const STORIES: BibleStory[] = [
  {
    id: 'creation',
    title: 'God Creates the World',
    emoji: '🌍',
    age: '3–8',
    pages: [
      { text: 'In the beginning, there was nothing. No earth, no sky, no animals, no people. But God was there!', illustration: '🌌' },
      { text: 'God said, “Let there be light!” And there was light. He called the light Day and the darkness Night.', illustration: '☀️' },
      { text: 'God made the sky, the dry land, and the seas. He filled the earth with plants and trees of every kind.', illustration: '🌳' },
      { text: 'Then God made the sun, moon, and stars to shine in the sky. He created fish for the sea and birds for the air.', illustration: '🐦' },
      { text: 'God made all the animals that walk and crawl. Then He made people, Adam and Eve, in His own image.', illustration: '👨‍👩‍👧‍👦' },
      { text: 'God looked at everything He had made, and it was very good! On the seventh day, God rested.', illustration: '✨' },
    ],
  },
  {
    id: 'noah',
    title: "Noah's Big Boat",
    emoji: '🚢',
    age: '3–8',
    pages: [
      { text: 'Long ago, people had forgotten God and were doing many wrong things. But Noah loved God and listened to Him.', illustration: '👨‍🦳' },
      { text: 'God told Noah to build a huge boat called an ark. Noah obeyed, even when others laughed at him.', illustration: '🔨' },
      { text: 'God sent two of every kind of animal into the ark. Lions, elephants, birds, and tiny insects all came!', illustration: '🦁🐘' },
      { text: 'Then the rain began to fall. It rained for forty days and forty nights. The whole earth was covered with water.', illustration: '🌧️' },
      { text: 'But Noah, his family, and the animals were safe inside the ark. God was taking care of them.', illustration: '🛶' },
      { text: 'When the water went down, God put a beautiful rainbow in the sky as a promise that He would never flood the whole earth again.', illustration: '🌈' },
    ],
  },
  {
    id: 'david',
    title: 'David and Goliath',
    emoji: '🪨',
    age: '5–10',
    pages: [
      { text: 'David was a young shepherd boy who loved God and took care of his father’s sheep.', illustration: '🐑' },
      { text: 'One day a giant named Goliath challenged God’s people. He was tall and strong, and everyone was afraid.', illustration: '😨' },
      { text: 'David said he would fight him. The Lord who saved him from the lion and the bear would save him from this giant too!', illustration: '💪' },
      { text: 'David took only his sling and five smooth stones. He trusted God completely.', illustration: '🪨' },
      { text: 'With one stone and God’s help, David knocked Goliath down. The giant fell, and God’s people cheered!', illustration: '🎉' },
      { text: 'David showed that even a small person who trusts God can do big things!', illustration: '👑' },
    ],
  },
  {
    id: 'jesus-storm',
    title: 'Jesus Calms the Storm',
    emoji: '🌊',
    age: '4–9',
    pages: [
      { text: 'One evening Jesus and His friends got into a boat to cross the lake.', illustration: '⛵' },
      { text: 'Jesus was tired and fell asleep. Suddenly a huge storm came! Waves crashed over the boat.', illustration: '⛈️' },
      { text: 'The disciples were scared. They woke Jesus up and cried out, “Master, don’t you care that we are sinking?”', illustration: '😱' },
      { text: 'Jesus stood up and said to the wind and the sea, “Peace, be still.”', illustration: '✋' },
      { text: 'At once the wind stopped and the water became completely calm. The disciples were amazed!', illustration: '😌' },
      { text: 'They said, “Who is this? Even the wind and the sea obey Him!” Jesus is Lord over everything.', illustration: '🙏' },
    ],
  },
];

export const QUIZZES: BibleQuiz[] = [
  {
    id: 'creation-quiz',
    title: 'Creation Quiz',
    emoji: '🌍',
    questions: [
      { q: 'Who created the world?', options: ['A giant', 'God', 'People', 'Animals'], answer: 1 },
      { q: 'What did God say on the first day?', options: ['Let there be light', 'Let there be rain', 'Go to sleep', 'Build a boat'], answer: 0 },
      { q: 'What did God do on the seventh day?', options: ['Made more animals', 'He rested', 'Made the moon', 'Made people'], answer: 1 },
      { q: 'Who were the first people God made?', options: ['Noah & family', 'David & Goliath', 'Adam & Eve', 'Jesus’ friends'], answer: 2 },
      { q: 'How did God feel about His creation?', options: ['Sad', 'Angry', 'It was very good', 'Confused'], answer: 2 },
    ],
  },
  {
    id: 'noah-quiz',
    title: "Noah's Ark Quiz",
    emoji: '🚢',
    questions: [
      { q: 'What did God tell Noah to build?', options: ['A house', 'An ark (big boat)', 'A tower', 'A garden'], answer: 1 },
      { q: 'How many of each animal went into the ark?', options: ['One', 'Two', 'Ten', 'None'], answer: 1 },
      { q: 'How many days and nights did it rain?', options: ['7', '20', '40', '100'], answer: 2 },
      { q: 'What did God put in the sky as a promise?', options: ['A star', 'A cloud', 'A rainbow', 'The sun'], answer: 2 },
      { q: 'Why was Noah saved?', options: ['He was rich', 'He loved and obeyed God', 'He could swim', 'He was strong'], answer: 1 },
    ],
  },
  {
    id: 'david-quiz',
    title: 'David & Goliath Quiz',
    emoji: '🪨',
    questions: [
      { q: 'What job did David have as a boy?', options: ['King', 'Soldier', 'Shepherd', 'Fisherman'], answer: 2 },
      { q: 'Who was the giant David fought?', options: ['Noah', 'Goliath', 'Pharaoh', 'Saul'], answer: 1 },
      { q: 'What did David use?', options: ['A sword', 'A spear', 'A sling and stone', 'A bow'], answer: 2 },
      { q: 'Why was David not afraid?', options: ['He was bigger', 'He trusted God', 'He had armor', 'He ran away'], answer: 1 },
      { q: 'What did David’s victory show?', options: ['Size matters most', 'God helps those who trust Him', 'Giants always win', 'Only kings can fight'], answer: 1 },
    ],
  },
  {
    id: 'storm-quiz',
    title: 'Jesus Calms the Storm Quiz',
    emoji: '🌊',
    questions: [
      { q: 'Where were Jesus and His friends?', options: ['On a mountain', 'In a boat', 'In a house', 'In the desert'], answer: 1 },
      { q: 'What was Jesus doing when the storm came?', options: ['Fishing', 'Sleeping', 'Eating', 'Singing'], answer: 1 },
      { q: 'What did Jesus say to the wind and the sea?', options: ['Go away!', 'Peace, be still', 'Hurry up', 'Be louder'], answer: 1 },
      { q: 'What happened after Jesus spoke?', options: ['It rained more', 'Everything became calm', 'The boat sank', 'Nothing'], answer: 1 },
      { q: 'What does this story teach us?', options: ['Boats are scary', 'Jesus is Lord over everything', 'Never go sailing', 'Storms last forever'], answer: 1 },
    ],
  },
];

export const MEMORY_VERSES: MemoryVerse[] = [
  {
    id: 'john316',
    ref: 'John 3:16',
    text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
    wordsToHide: ['loved', 'world', 'gave', 'Son', 'believeth', 'everlasting'],
  },
  { id: 'psalm23', ref: 'Psalm 23:1', text: 'The Lord is my shepherd; I shall not want.', wordsToHide: ['Lord', 'shepherd', 'want'] },
  {
    id: 'philippians',
    ref: 'Philippians 4:13',
    text: 'I can do all things through Christ which strengtheneth me.',
    wordsToHide: ['can', 'things', 'Christ', 'strengtheneth'],
  },
  {
    id: 'proverbs',
    ref: 'Proverbs 3:5',
    text: 'Trust in the Lord with all thine heart; and lean not unto thine own understanding.',
    wordsToHide: ['Trust', 'Lord', 'heart', 'lean', 'understanding'],
  },
  {
    id: 'genesis',
    ref: 'Genesis 1:1',
    text: 'In the beginning God created the heaven and the earth.',
    wordsToHide: ['beginning', 'God', 'created', 'heaven', 'earth'],
  },
];

export const BIBLE_BADGES: Array<{ id: string; name: string; emoji: string; earned: (p: BibleProgress) => boolean }> = [
  { id: 'first-story', name: 'Story Starter', emoji: '📖', earned: (p) => p.storiesCompleted.length >= 1 },
  { id: 'story-master', name: 'Story Explorer', emoji: '🗺️', earned: (p) => p.storiesCompleted.length >= 3 },
  { id: 'quiz-whiz', name: 'Quiz Whiz', emoji: '🧠', earned: (p) => p.quizzesCompleted.length >= 2 },
  { id: 'verse-keeper', name: 'Verse Keeper', emoji: '💖', earned: (p) => p.versesMemorized.length >= 2 },
  { id: 'star-collector', name: 'Star Collector', emoji: '⭐', earned: (p) => p.stars >= 15 },
  {
    id: 'faithful',
    name: 'Faithful Friend',
    emoji: '🙌',
    earned: (p) => p.storiesCompleted.length + p.quizzesCompleted.length + p.versesMemorized.length >= 8,
  },
];

export const TOTAL_ACTIVITIES = STORIES.length + QUIZZES.length + MEMORY_VERSES.length;

const EMPTY: BibleProgress = { storiesCompleted: [], quizzesCompleted: [], versesMemorized: [], stars: 0 };
const key = (childId: string) => `plcc:kids-bible:${childId}`;

/** Progress is kept on this device, separately for each child. */
export function loadBibleProgress(childId: string): BibleProgress {
  try {
    const raw = localStorage.getItem(key(childId));
    if (!raw) return { ...EMPTY };
    const p = JSON.parse(raw);
    return {
      storiesCompleted: Array.isArray(p.storiesCompleted) ? p.storiesCompleted : [],
      quizzesCompleted: Array.isArray(p.quizzesCompleted) ? p.quizzesCompleted : [],
      versesMemorized: Array.isArray(p.versesMemorized) ? p.versesMemorized : [],
      stars: Number(p.stars) || 0,
    };
  } catch {
    return { ...EMPTY };
  }
}

export function saveBibleProgress(childId: string, p: BibleProgress) {
  try {
    localStorage.setItem(key(childId), JSON.stringify(p));
  } catch {
    /* storage is optional */
  }
}

export function resetBibleProgress(childId: string): BibleProgress {
  saveBibleProgress(childId, EMPTY);
  return { ...EMPTY };
}

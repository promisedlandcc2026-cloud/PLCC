/* My Bible (Kids View) — content and progress.
   Bible Favorites come from the "Bible Adventures for Kids" prototype; the
   Promised Land journey from the "Canaan Kids" prototype (reviewed against
   Numbers 13 and Joshua 1–24). Scripture quotations are KJV (public domain); story pages are
   retellings for children. */

export type BibleSection = 'promised' | 'favorites';

export const SECTION_LABEL: Record<BibleSection, string> = {
  promised: 'Journey to the Promised Land',
  favorites: 'Bible Favorites',
};

export type BibleStory = {
  id: string;
  section: BibleSection;
  title: string;
  emoji: string;
  age: string;
  pages: Array<{ text: string; illustration: string }>;
};

export type BibleQuiz = {
  id: string;
  section: BibleSection;
  storyId?: string;
  title: string;
  emoji: string;
  questions: Array<{ q: string; options: string[]; answer: number }>;
};

export type MemoryVerse = { id: string; section: BibleSection; ref: string; text: string; wordsToHide: string[] };

/** Stars earned per activity, e.g. { "story:jericho": 3, "quiz:jericho-quiz": 7 }.
    This is what gets saved to the child's PLCC account. Merging two copies keeps
    the best result for each activity, so nothing is lost between devices. */
export type BibleEarned = Record<string, number>;

export type BibleProgress = {
  earned: BibleEarned;
  storiesCompleted: string[];
  quizzesCompleted: string[];
  versesMemorized: string[];
  placesVisited: string[];
  stars: number;
};

export type BibleKind = 'story' | 'quiz' | 'verse' | 'place';

export const STORIES: BibleStory[] = [
  /* ---- Journey to the Promised Land (Numbers 13; Joshua 3–4, 6, 14) ---- */
  {
    id: 'spies',
    section: 'promised',
    title: 'The 12 Spies',
    emoji: '🍇',
    age: '5–10',
    pages: [
      { text: 'God told Moses to send men to explore the land of Canaan, the land He was giving to His people. Moses chose one leader from each of the twelve tribes.', illustration: '🏕️' },
      { text: 'The twelve spies explored the land for forty days. They saw strong cities with high walls and powerful people living there.', illustration: '🏰' },
      { text: 'They also found wonderful fruit! One bunch of grapes was so big that two men carried it on a pole between them.', illustration: '🍇' },
      { text: 'Ten of the spies came back afraid. “The land is good, but the people are too strong. We looked like grasshoppers next to them!”', illustration: '😨' },
      { text: 'But Joshua and Caleb trusted God. Caleb said, “Let us go up at once and take the land, for we are well able to do it!”', illustration: '💪' },
      { text: 'The people listened to the fearful spies instead. Because they did not trust God, Israel wandered in the wilderness for forty years. Only Joshua and Caleb from that generation would enter the Promised Land.', illustration: '🏜️' },
    ],
  },
  {
    id: 'jordan',
    section: 'promised',
    title: 'Crossing the Jordan',
    emoji: '🌊',
    age: '5–10',
    pages: [
      { text: 'After Moses died, God spoke to Joshua: “Be strong and of a good courage! Get ready to cross the Jordan River into the land I am giving you.”', illustration: '🗣️' },
      { text: 'The priests carried the Ark of the Covenant and stepped into the river. As soon as their feet touched the water, the river stopped flowing!', illustration: '🌊' },
      { text: 'The water piled up far upstream, and all the people walked across on dry ground, just like when God parted the Red Sea many years before.', illustration: '🚶' },
      { text: 'God told them to take twelve stones from the middle of the river and set them up, so that children in years to come would ask, “What do these stones mean?”', illustration: '🪨' },
      { text: 'When everyone had crossed, the priests came out and the Jordan began flowing again. God had brought His people into the Promised Land!', illustration: '🎉' },
    ],
  },
  {
    id: 'jericho',
    section: 'promised',
    title: 'The Walls of Jericho',
    emoji: '🏰',
    age: '4–10',
    pages: [
      { text: 'Jericho was a strong city with huge walls. God gave Joshua a surprising plan: march around the city once a day for six days.', illustration: '🚶‍♂️' },
      { text: 'Seven priests would blow trumpets made from rams’ horns, and the people would stay quiet. On the seventh day they would march around seven times.', illustration: '📯' },
      { text: 'Joshua and the people obeyed exactly. For six days they marched around the city without a word while the priests blew the trumpets.', illustration: '🤫' },
      { text: 'On the seventh day they marched around seven times. Then Joshua said, “Shout; for the Lord hath given you the city!”', illustration: '📢' },
      { text: 'The people shouted, the trumpets blasted, and the walls of Jericho fell down flat! God’s power, not their strength, brought the victory.', illustration: '💥' },
      { text: 'Rahab and her family were kept safe, because she had hidden the spies and believed in the God of Israel.', illustration: '❤️' },
    ],
  },
  {
    id: 'caleb',
    section: 'promised',
    title: 'Caleb’s Mountain',
    emoji: '⛰️',
    age: '6–12',
    pages: [
      { text: 'Caleb was 40 years old when he spied out Canaan and trusted God. Forty-five years later, at 85, he was still strong and full of faith.', illustration: '👴' },
      { text: 'He came to Joshua and said, “Give me this mountain!” He asked for the hill country where the giant sons of Anak still lived.', illustration: '🏔️' },
      { text: 'Caleb said that if the Lord was with him, he would be able to drive them out, just as God had said. He still believed God’s promise after all those years.', illustration: '💪' },
      { text: 'Joshua blessed Caleb and gave him Hebron. Caleb drove out the giants and took the land God had promised him.', illustration: '🏆' },
      { text: 'Caleb shows us that trusting God is not just for young people. We can follow the Lord fully our whole lives!', illustration: '✨' },
    ],
  },

  /* ---- Bible Favorites ---- */
  {
    id: 'creation',
    section: 'favorites',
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
    section: 'favorites',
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
    section: 'favorites',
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
    section: 'favorites',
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
    id: 'spies-quiz',
    section: 'promised',
    storyId: 'spies',
    title: '12 Spies Quiz',
    emoji: '🍇',
    questions: [
      { q: 'How many spies did Moses send into Canaan?', options: ['7', '10', '12', '40'], answer: 2 },
      { q: 'What special fruit did the spies bring back?', options: ['Apples', 'A huge bunch of grapes', 'Bananas', 'Olives'], answer: 1 },
      { q: 'Which two spies trusted God?', options: ['Joshua & Caleb', 'Moses & Aaron', 'David & Jonathan', 'Peter & John'], answer: 0 },
      { q: 'What did the fearful spies say they looked like?', options: ['Lions', 'Ants', 'Grasshoppers', 'Mice'], answer: 2 },
      { q: 'How many years did Israel wander in the wilderness?', options: ['7', '12', '40', '70'], answer: 2 },
    ],
  },
  {
    id: 'jordan-quiz',
    section: 'promised',
    storyId: 'jordan',
    title: 'Jordan River Quiz',
    emoji: '🌊',
    questions: [
      { q: 'Who led the people after Moses died?', options: ['Caleb', 'Aaron', 'Joshua', 'Samuel'], answer: 2 },
      { q: 'What happened when the priests stepped into the Jordan?', options: ['They got wet', 'The river stopped flowing', 'A bridge appeared', 'They turned back'], answer: 1 },
      { q: 'What did the people take from the river to remember?', options: ['Fish', 'Twelve stones', 'Sand', 'Water jugs'], answer: 1 },
      { q: 'Which earlier miracle was this like?', options: ['Feeding the 5,000', 'Parting the Red Sea', 'Walking on water', 'Water into wine'], answer: 1 },
      { q: 'God told Joshua to be strong and of a good…', options: ['speed', 'voice', 'courage', 'plan'], answer: 2 },
    ],
  },
  {
    id: 'jericho-quiz',
    section: 'promised',
    storyId: 'jericho',
    title: 'Jericho Quiz',
    emoji: '🏰',
    questions: [
      { q: 'For how many days did they march around Jericho once a day?', options: ['3', '6', '7', '12'], answer: 1 },
      { q: 'What did the priests blow?', options: ['Flutes', 'Harps', 'Trumpets of rams’ horns', 'Drums'], answer: 2 },
      { q: 'On the seventh day, how many times did they march around?', options: ['1', '3', '7', '12'], answer: 2 },
      { q: 'What happened when the people shouted?', options: ['Nothing', 'The gates opened', 'The walls fell down flat', 'Rain started'], answer: 2 },
      { q: 'Who was kept safe because she hid the spies?', options: ['Deborah', 'Rahab', 'Ruth', 'Esther'], answer: 1 },
    ],
  },
  {
    id: 'caleb-quiz',
    section: 'promised',
    storyId: 'caleb',
    title: 'Caleb’s Mountain Quiz',
    emoji: '⛰️',
    questions: [
      { q: 'How old was Caleb when he spied out the land?', options: ['12', '40', '65', '85'], answer: 1 },
      { q: 'How old was Caleb when he asked for his mountain?', options: ['40', '50', '70', '85'], answer: 3 },
      { q: 'What did Caleb say to Joshua?', options: ['Give me this mountain!', 'Let’s go home', 'I am too old', 'Send someone else'], answer: 0 },
      { q: 'Which city did Caleb receive?', options: ['Jericho', 'Hebron', 'Ai', 'Gilgal'], answer: 1 },
      { q: 'What does Caleb’s story teach us?', options: ['Only young people can trust God', 'We can follow the Lord fully our whole lives', 'Giants always win', 'Never ask for anything'], answer: 1 },
    ],
  },
  {
    id: 'creation-quiz',
    section: 'favorites',
    storyId: 'creation',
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
    section: 'favorites',
    storyId: 'noah',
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
    section: 'favorites',
    storyId: 'david',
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
    section: 'favorites',
    storyId: 'jesus-storm',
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
    id: 'josh1-9',
    section: 'promised',
    ref: 'Joshua 1:9',
    text: 'Be strong and of a good courage; be not afraid, neither be thou dismayed: for the Lord thy God is with thee whithersoever thou goest.',
    wordsToHide: ['strong', 'courage', 'afraid', 'dismayed', 'Lord', 'whithersoever'],
  },
  {
    id: 'num13-30',
    section: 'promised',
    ref: 'Numbers 13:30',
    text: 'Let us go up at once, and possess it; for we are well able to overcome it.',
    wordsToHide: ['go', 'possess', 'able', 'overcome'],
  },
  {
    id: 'josh24-15',
    section: 'promised',
    ref: 'Joshua 24:15',
    text: 'As for me and my house, we will serve the Lord.',
    wordsToHide: ['me', 'house', 'serve', 'Lord'],
  },
  {
    id: 'deut31-6',
    section: 'promised',
    ref: 'Deuteronomy 31:6',
    text: 'Be strong and of a good courage, fear not, nor be afraid of them: for the Lord thy God, he it is that doth go with thee; he will not fail thee, nor forsake thee.',
    wordsToHide: ['strong', 'courage', 'afraid', 'Lord', 'fail', 'forsake'],
  },
  {
    id: 'john316',
    section: 'favorites',
    ref: 'John 3:16',
    text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
    wordsToHide: ['loved', 'world', 'gave', 'Son', 'believeth', 'everlasting'],
  },
  { id: 'psalm23', section: 'favorites', ref: 'Psalm 23:1', text: 'The Lord is my shepherd; I shall not want.', wordsToHide: ['Lord', 'shepherd', 'want'] },
  {
    id: 'philippians',
    section: 'favorites',
    ref: 'Philippians 4:13',
    text: 'I can do all things through Christ which strengtheneth me.',
    wordsToHide: ['can', 'things', 'Christ', 'strengtheneth'],
  },
  {
    id: 'proverbs',
    section: 'favorites',
    ref: 'Proverbs 3:5',
    text: 'Trust in the Lord with all thine heart; and lean not unto thine own understanding.',
    wordsToHide: ['Trust', 'Lord', 'heart', 'lean', 'understanding'],
  },
  {
    id: 'genesis',
    section: 'favorites',
    ref: 'Genesis 1:1',
    text: 'In the beginning God created the heaven and the earth.',
    wordsToHide: ['beginning', 'God', 'created', 'heaven', 'earth'],
  },
];

/* Promised Land map. x/y are positions on the map drawing (viewBox 0 0 360 480),
   placed roughly where each site lies (spaced out a little so kids can tap them): Jericho and Gilgal just west of the
   Jordan near the Dead Sea, Ai and Shechem in the central hills, Hebron in the
   southern hills west of the Dead Sea. */
export const MAP_PLACES: Array<{ id: string; name: string; emoji: string; ref: string; storyId?: string; x: number; y: number; label: 'left' | 'right'; desc: string }> = [
  { id: 'jordan', name: 'Jordan River', emoji: '🌊', ref: 'Joshua 3–4', storyId: 'jordan', x: 281, y: 226, label: 'left', desc: 'God stopped the river so His people could cross on dry ground into the Promised Land. Twelve stones were taken from the riverbed to remember it.' },
  { id: 'gilgal', name: 'Gilgal', emoji: '⛺', ref: 'Joshua 4:19–20', storyId: 'jordan', x: 260, y: 264, label: 'right', desc: 'Israel’s first camp after crossing the Jordan. Here Joshua set up the twelve memorial stones.' },
  { id: 'jericho', name: 'Jericho', emoji: '🏰', ref: 'Joshua 6', storyId: 'jericho', x: 236, y: 308, label: 'left', desc: 'The first city taken in Canaan. Its strong walls fell down flat when God’s people obeyed and shouted on the seventh day.' },
  { id: 'ai', name: 'Ai', emoji: '🔥', ref: 'Joshua 7–8', x: 200, y: 256, label: 'left', desc: 'A small city Israel defeated after Jericho, once they had learned an important lesson about obeying God completely.' },
  { id: 'shechem', name: 'Shechem', emoji: '🏕️', ref: 'Genesis 12:6–7; Joshua 24', x: 196, y: 186, label: 'right', desc: 'Where God promised this land to Abraham, and where Joshua later said, “As for me and my house, we will serve the Lord.”' },
  { id: 'hebron', name: 'Hebron', emoji: '⛰️', ref: 'Joshua 14', storyId: 'caleb', x: 190, y: 378, label: 'right', desc: 'Caleb asked for this mountain when he was 85. He drove out the giants and received it as his inheritance.' },
];

export const BIBLE_BADGES: Array<{ id: string; name: string; emoji: string; earned: (p: BibleProgress) => boolean }> = [
  { id: 'first-story', name: 'Story Starter', emoji: '📖', earned: (p) => p.storiesCompleted.length >= 1 },
  { id: 'faithful-spy', name: 'Faithful Spy', emoji: '🍇', earned: (p) => p.storiesCompleted.includes('spies') },
  { id: 'wall-breaker', name: 'Wall Breaker', emoji: '🏰', earned: (p) => p.storiesCompleted.includes('jericho') },
  { id: 'land-explorer', name: 'Land Explorer', emoji: '🗺️', earned: (p) => MAP_PLACES.every((pl) => p.placesVisited.includes(pl.id)) },
  {
    id: 'promised-land',
    name: 'Promised Land',
    emoji: '🏜️',
    earned: (p) => ['spies', 'jordan', 'jericho', 'caleb'].every((id) => p.storiesCompleted.includes(id) && p.quizzesCompleted.includes(`${id}-quiz`)),
  },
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

const EARNED_KEY = /^(story|quiz|verse|place):[a-z0-9-]{1,40}$/;

/** Build the full progress view from the per-activity stars. */
export function progressFromEarned(input: unknown): BibleProgress {
  const earned: BibleEarned = {};
  if (input && typeof input === 'object') {
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      const n = Math.round(Number(v));
      if (EARNED_KEY.test(k) && Number.isFinite(n) && n >= 0 && n <= 20) earned[k] = n;
    }
  }
  const ids = (kind: BibleKind) =>
    Object.keys(earned)
      .filter((k) => k.startsWith(`${kind}:`))
      .map((k) => k.slice(kind.length + 1));
  return {
    earned,
    storiesCompleted: ids('story'),
    quizzesCompleted: ids('quiz'),
    versesMemorized: ids('verse'),
    placesVisited: ids('place'),
    stars: Object.values(earned).reduce((a, b) => a + b, 0),
  };
}

/** Keep the best result for each activity from both copies. */
export function mergeEarned(a: BibleEarned, b: BibleEarned): BibleEarned {
  const out: BibleEarned = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v);
  return out;
}

export function withEarned(p: BibleProgress, kind: BibleKind, id: string, stars: number): BibleProgress {
  return progressFromEarned(mergeEarned(p.earned, { [`${kind}:${id}`]: stars }));
}

const key = (childId: string) => `plcc:kids-bible:${childId}`;

/** This device's copy (works offline; synced to the PLCC account by the page). */
export function loadBibleProgress(childId: string): BibleProgress {
  try {
    const raw = localStorage.getItem(key(childId));
    if (!raw) return progressFromEarned({});
    const p = JSON.parse(raw);
    if (p && typeof p.earned === 'object') return progressFromEarned(p.earned);
    // First version kept lists and a star total; turn it into per-activity stars.
    const earned: BibleEarned = {};
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
    for (const id of list(p?.storiesCompleted)) earned[`story:${id}`] = 3;
    for (const id of list(p?.quizzesCompleted)) earned[`quiz:${id}`] = 5;
    for (const id of list(p?.versesMemorized)) earned[`verse:${id}`] = 5;
    for (const id of list(p?.placesVisited)) earned[`place:${id}`] = 1;
    return progressFromEarned(earned);
  } catch {
    return progressFromEarned({});
  }
}

export function saveBibleProgress(childId: string, p: BibleProgress) {
  try {
    localStorage.setItem(key(childId), JSON.stringify({ earned: p.earned }));
  } catch {
    /* storage is optional */
  }
}

export function resetBibleProgress(childId: string): BibleProgress {
  const empty = progressFromEarned({});
  saveBibleProgress(childId, empty);
  return empty;
}

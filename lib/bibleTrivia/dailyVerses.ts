export interface DailyVerseEntry {
  reference: string;
  verseText: string;
  bookGroup: string;
  reflection: string;
  category: 'Old Testament' | 'New Testament' | 'Psalms' | 'Parables';
}

export const DAILY_VERSES: DailyVerseEntry[] = [
  {
    reference: 'Psalm 119:105',
    verseText: 'Thy word is a lamp unto my feet, and a light unto my path.',
    bookGroup: 'Psalms · Wisdom & Devotion',
    reflection:
      'Scripture does not illuminate the whole horizon at once—it provides steady light for the immediate step before us.',
    category: 'Psalms',
  },
  {
    reference: 'Proverbs 3:5-6',
    verseText:
      'Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.',
    bookGroup: 'Old Testament · Wisdom Literature',
    reflection:
      'True discernment begins by placing humble confidence in God’s counsel rather than relying solely on human foresight.',
    category: 'Old Testament',
  },
  {
    reference: 'Joshua 1:9',
    verseText:
      'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.',
    bookGroup: 'Old Testament · Historical Books',
    reflection:
      'Spoken at the threshold of Canaan, this charge anchors courage not in human strength, but in God’s promised presence.',
    category: 'Old Testament',
  },
  {
    reference: 'Matthew 6:33',
    verseText:
      'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.',
    bookGroup: 'New Testament · Sermon on the Mount',
    reflection:
      'Ordering our priorities around God’s kingdom brings quiet clarity to daily provision and anxious cares.',
    category: 'New Testament',
  },
  {
    reference: 'Psalm 23:1-3',
    verseText:
      'The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters. He restoreth my soul.',
    bookGroup: 'Psalms · Songs of David',
    reflection:
      'David draws from a shepherd’s intimate watchfulness to describe a life sustained, guided, and restored.',
    category: 'Psalms',
  },
  {
    reference: 'Isaiah 40:31',
    verseText:
      'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.',
    bookGroup: 'Old Testament · Major Prophets',
    reflection:
      'Patient waiting in scripture is never idle; it is active expectation that exchanges weariness for enduring strength.',
    category: 'Old Testament',
  },
  {
    reference: 'John 8:12',
    verseText:
      'Then spake Jesus again unto them, saying, I am the light of the world: he that followeth me shall not walk in darkness, but shall have the light of life.',
    bookGroup: 'New Testament · Gospel of John',
    reflection:
      'Declared in the temple treasury during the Feast of Tabernacles, Christ reveals himself as the unfailing guide.',
    category: 'New Testament',
  },
  {
    reference: 'Luke 15:7',
    verseText:
      'I say unto you, that likewise joy shall be in heaven over one sinner that repenteth, more than over ninety and nine just persons, which need no repentance.',
    bookGroup: 'Parables · Lost Sheep',
    reflection:
      'In the parables of lost things, heaven’s measure of value is revealed by the shepherd’s relentless joy in restoration.',
    category: 'Parables',
  },
  {
    reference: 'Philippians 4:6-7',
    verseText:
      'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God. And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.',
    bookGroup: 'New Testament · Prison Epistles',
    reflection:
      'Written from confinement, Paul teaches that gratitude-filled prayer stands sentinel over an anxious mind.',
    category: 'New Testament',
  },
  {
    reference: 'Psalm 46:1-2',
    verseText:
      'God is our refuge and strength, a very present help in trouble. Therefore will not we fear, though the earth be removed, and though the mountains be carried into the midst of the sea.',
    bookGroup: 'Psalms · Sons of Korah',
    reflection:
      'Even when foundational certainties shake, the psalmist locates unshakeable steadiness in God’s nearness.',
    category: 'Psalms',
  },
  {
    reference: 'Matthew 13:45-46',
    verseText:
      'Again, the kingdom of heaven is like unto a merchant man, seeking goodly pearls: Who, when he had found one pearl of great price, went and sold all that he had, and bought it.',
    bookGroup: 'Parables · Pearl of Great Price',
    reflection:
      'Recognizing supreme worth makes every lesser surrender joyful rather than reluctant.',
    category: 'Parables',
  },
  {
    reference: 'Romans 8:28',
    verseText:
      'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.',
    bookGroup: 'New Testament · Epistle to the Romans',
    reflection:
      'Even tangled circumstances are woven into purposeful good for those anchored in God’s calling.',
    category: 'New Testament',
  },
];

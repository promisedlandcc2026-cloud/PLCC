/**
 * Word of Faith — PLCC's daily Bible word puzzle.
 *
 * One puzzle a day. Since Dec 10 2026 the day follows each player's own clock: a new word
 * at the player's own midnight, wherever they live (so members in different countries can be
 * on different words for a few hours). The server is told the player's time-zone offset.
 * Puzzle No. 1 is Thursday 10 December 2026; the calendar below repeats once it runs out.
 *
 * Scripture is King James Version (public domain), matching the church's mockups.
 * Shared by the page and the server (api/_utils/wordOfFaithHandler.ts), so keep it free
 * of browser/Node-only imports.
 */

export const WOF_LAUNCH_DATE = '2026-12-10';
export const WOF_MAX_ATTEMPTS = 6;
/** Offsets the server accepts, in minutes as Date.getTimezoneOffset() gives them (UTC−12 … UTC+14). */
export const MIN_TZ_OFFSET = -14 * 60;
export const MAX_TZ_OFFSET = 12 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface WofPuzzleSeed {
  word: string;
  theme: string;
  clue: string;
  reference: string;
  text: string;
  reflectionTitle: string;
  reflection: string;
  prayer: string;
}

export interface WofPuzzle extends WofPuzzleSeed {
  number: number;
  dateKey: string; // YYYY-MM-DD (the player's own calendar day)
  translation: 'KJV';
  level: WofLevel;
  group: WofGroup;
  length: number;
}

// ---- levels -----------------------------------------------------------------------

/**
 * Seed and Disciple share the daily 5-letter word (Seed adds help); Apostle and Prophet
 * are separate, longer words with hard rules. Points feed the church leaderboard.
 */
export type WofLevel = 'seed' | 'disciple' | 'apostle' | 'prophet';
export type WofGroup = 'daily' | 'apostle' | 'prophet';

export interface WofLevelInfo {
  id: WofLevel;
  name: string;
  difficulty: string;
  group: WofGroup;
  length: number;
  hardRules: boolean; // greens/golds must be reused
  clue: 'always' | 'late' | 'never'; // late = after the 4th guess
  revealLetter: boolean; // one free letter
  points: number;
  summary: string;
  /** Locked until this many words are solved on an easier level. */
  unlock?: { from: WofLevel; count: number };
}

export const WOF_LEVELS: WofLevelInfo[] = [
  { id: 'seed', name: 'Seed', difficulty: 'Easy', group: 'daily', length: 5, hardRules: false, clue: 'always', revealLetter: true, points: 1,
    summary: 'Today’s 5-letter word with the clue shown and one free letter. Great for children and new players.' },
  { id: 'disciple', name: 'Disciple', difficulty: 'Normal', group: 'daily', length: 5, hardRules: false, clue: 'late', revealLetter: false, points: 2,
    summary: 'Today’s 5-letter word. The clue appears after your 4th guess.' },
  { id: 'apostle', name: 'Apostle', difficulty: 'Hard', group: 'apostle', length: 6, hardRules: true, clue: 'late', revealLetter: false, points: 3,
    summary: 'A separate 6-letter word. Green and gold letters must be used again.', unlock: { from: 'disciple', count: 3 } },
  { id: 'prophet', name: 'Prophet', difficulty: 'Expert', group: 'prophet', length: 7, hardRules: true, clue: 'never', revealLetter: false, points: 4,
    summary: 'A separate 7-letter word, hard rules, and no clue. Only six tries.', unlock: { from: 'apostle', count: 3 } },
];

export function levelInfo(level: WofLevel | string | undefined | null): WofLevelInfo {
  return WOF_LEVELS.find((l) => l.id === level) || WOF_LEVELS[1];
}

export function groupOf(level: WofLevel): WofGroup {
  return levelInfo(level).group;
}

/** Saved-game key: the daily word keeps the plain date (older saves still work). */
export function gameKey(dateKey: string, group: WofGroup): string {
  return group === 'daily' ? dateKey : `${dateKey}:${group}`;
}

export function parseGameKey(key: string): { dateKey: string; group: WofGroup } {
  const [dateKey, g] = key.split(':');
  return { dateKey, group: g === 'apostle' || g === 'prophet' ? g : 'daily' };
}

const P = (
  word: string,
  theme: string,
  clue: string,
  reference: string,
  text: string,
  reflectionTitle: string,
  reflection: string,
  prayer: string,
): WofPuzzleSeed => ({ word, theme, clue, reference, text, reflectionTitle, reflection, prayer });

/** In play order: index 0 is puzzle No. 1 (10 Dec 2026). No. 16 falls on Christmas Day, No. 23 on New Year's Day. */
export const WOF_CALENDAR: WofPuzzleSeed[] = [
  P('LIGHT', 'God’s Word Guides Us', 'What a lamp gives to a dark path.', 'Psalm 119:105',
    'Thy word is a lamp unto my feet, and a light unto my path.',
    'One Step at a Time',
    'A lamp in the hand does not light the whole road, only the next step. God’s Word is enough for today’s step, even when tomorrow is still dark.',
    'Lord, let Your Word light my next step today. Help me walk where You lead, even when I cannot see far ahead. Amen.'),
  P('GRACE', 'Saved as a Gift', 'Favour we could never earn.', 'Ephesians 2:8',
    'For by grace are ye saved through faith; and that not of yourselves: it is the gift of God:',
    'Open Hands',
    'We spend our days earning and proving. Salvation is the one thing we cannot earn. It is received, like a gift, with open hands and a thankful heart.',
    'Father, thank You for grace I did not deserve. Teach me to rest in it and to show it to others today. Amen.'),
  P('FAITH', 'Trusting the Unseen', 'Being sure of what we hope for.', 'Hebrews 11:1',
    'Now faith is the substance of things hoped for, the evidence of things not seen.',
    'Sure of the Unseen',
    'Faith is not guessing. It is standing on God’s promise before the answer arrives, because the One who promised is faithful.',
    'Lord, strengthen my faith where my eyes see nothing yet. I choose to trust Your promise today. Amen.'),
  P('PEACE', 'Christ’s Gift of Calm', 'What Jesus left with His disciples.', 'John 14:27',
    'Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid.',
    'Not as the World Gives',
    'The world’s peace depends on everything going well. Christ’s peace holds even when it does not, because it rests on Him and not on our circumstances.',
    'Jesus, quiet my troubled heart with Your peace. Where I am afraid, let me remember that You are near. Amen.'),
  P('MERCY', 'New Every Morning', 'Compassion that does not fail.', 'Lamentations 3:22–23',
    'It is of the LORD’s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.',
    'Fresh Every Morning',
    'Yesterday’s failures do not use up today’s mercy. Each sunrise is God’s reminder that His compassion is renewed and His faithfulness is great.',
    'Lord, thank You that Your mercies are new this morning. Help me begin again with You today. Amen.'),
  P('TRUTH', 'Freedom in Christ', 'What sets us free, according to Jesus.', 'John 8:32',
    'And ye shall know the truth, and the truth shall make you free.',
    'The Truth That Frees',
    'Lies keep us bound to fear, shame and pride. Knowing the truth of who Jesus is, and who we are in Him, breaks those chains.',
    'Spirit of truth, show me any lie I am believing, and set me free with the truth of Your Word. Amen.'),
  P('ABIDE', 'Remaining in the Vine', 'Stay close and remain, as a branch on a vine.', 'John 15:4',
    'Abide in me, and I in you. As the branch cannot bear fruit of itself, except it abide in the vine; no more can ye, except ye abide in me.',
    'Stay Connected',
    'A branch does not strain to bear fruit; it simply stays joined to the vine. Our fruitfulness comes from staying close to Jesus every day.',
    'Jesus, keep me close to You today. Let my life bear fruit that comes from You, not from my own striving. Amen.'),
  P('GLORY', 'Creation Speaks', 'What the heavens declare.', 'Psalm 19:1',
    'The heavens declare the glory of God; and the firmament sheweth his handywork.',
    'The Sky Preaches',
    'Every sunrise over the hills and every starry night is a sermon without words, telling of a Creator who is great and good.',
    'Creator God, open my eyes to Your glory in the world around me, and let my life declare it too. Amen.'),
  P('SHEEP', 'Hearing the Shepherd', 'They know their shepherd’s voice.', 'John 10:27',
    'My sheep hear my voice, and I know them, and they follow me.',
    'Known by Name',
    'Sheep are not clever, but they know one voice. Jesus knows us fully, and as we listen for Him, we learn to follow where He leads.',
    'Good Shepherd, tune my ears to Your voice above all the noise of this day. Amen.'),
  P('BREAD', 'Jesus Satisfies', 'Jesus called Himself this “of life.”', 'John 6:35',
    'And Jesus said unto them, I am the bread of life: he that cometh to me shall never hunger; and he that believeth on me shall never thirst.',
    'True Food',
    'We try to fill our hunger with many things that never satisfy. Jesus offers Himself as the bread that truly feeds the soul.',
    'Lord Jesus, You are my bread of life. Satisfy the hunger in my heart that nothing else can fill. Amen.'),
  P('CROSS', 'Following Daily', 'Take it up daily and follow.', 'Luke 9:23',
    'And he said to them all, If any man will come after me, let him deny himself, and take up his cross daily, and follow me.',
    'Daily Surrender',
    'Following Jesus is not a single decision but a daily one: saying yes to Him and no to self, again and again.',
    'Jesus, I choose You again today. Give me grace to lay down my will and follow You. Amen.'),
  P('CROWN', 'Enduring Trials', 'The reward promised to those who endure, “of life.”', 'James 1:12',
    'Blessed is the man that endureth temptation: for when he is tried, he shall receive the crown of life, which the Lord hath promised to them that love him.',
    'Worth Enduring',
    'Trials can feel endless, but they are not pointless. God sees every faithful step and has promised a reward that will never fade.',
    'Lord, strengthen me to endure today’s testing. Keep my eyes on the crown You have promised. Amen.'),
  P('HEART', 'Trust Completely', 'Trust the LORD with all of this.', 'Proverbs 3:5',
    'Trust in the LORD with all thine heart; and lean not unto thine own understanding.',
    'All of It',
    'It is easy to trust God with part of our lives and keep the rest for ourselves. He asks for the whole heart, because He can carry it all.',
    'Father, I give You my whole heart today, including the parts I have held back. Amen.'),
  P('TRUST', 'When Afraid', 'What David chose to do when afraid.', 'Psalm 56:3',
    'What time I am afraid, I will trust in thee.',
    'Fear Meets Trust',
    'David did not say he would never be afraid. He said that when fear came, he would trust. Fear is a moment; trust is a choice.',
    'Lord, when fear rises in me today, let it turn me toward You. Amen.'),
  P('SHINE', 'Let Your Light', 'What our light should do before others.', 'Matthew 5:16',
    'Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.',
    'Pointing Upward',
    'Our good works are not for our own praise. When we live well, people should look past us and give glory to our Father.',
    'Father, let my words and actions today point people to You. Amen.'),
  P('ANGEL', 'Good Tidings (Christmas)', 'A messenger of good tidings to shepherds.', 'Luke 2:10',
    'And the angel said unto them, Fear not: for, behold, I bring you good tidings of great joy, which shall be to all people.',
    'Joy for All People',
    'The first Christmas news came to ordinary shepherds at night. The good tidings of Jesus are for everyone, in every nation and every home.',
    'Lord, fill our homes with the great joy of Christ’s birth, and help us share it with everyone. Amen.'),
  P('WATER', 'Living Water', 'What Jesus offered the woman at the well.', 'John 4:14',
    'But whosoever drinketh of the water that I shall give him shall never thirst; but the water that I shall give him shall be in him a well of water springing up into everlasting life.',
    'A Well Within',
    'Jesus met a thirsty woman at a well and offered her a spring that never runs dry. He still meets us in our dry places.',
    'Jesus, refresh my soul with Your living water today. Amen.'),
  P('RISEN', 'He Is Alive', 'What the angel said Jesus had done.', 'Matthew 28:6',
    'He is not here: for he is risen, as he said. Come, see the place where the Lord lay.',
    'As He Said',
    'The empty tomb proves that Jesus keeps His word. If He kept the promise to rise again, He will keep every promise to us.',
    'Risen Lord, thank You for defeating death. Let Your resurrection power give me hope today. Amen.'),
  P('KNEEL', 'Humble Worship', 'A posture of worship before our Maker.', 'Psalm 95:6',
    'O come, let us worship and bow down: let us kneel before the LORD our maker.',
    'Bowing Low',
    'Kneeling says with our bodies what our hearts believe: God is great, and we are His. Worship begins with humility.',
    'Lord my Maker, I bow before You today in worship and thanks. Amen.'),
  P('SWORD', 'The Word as a Weapon', 'The only weapon in the armour of God.', 'Ephesians 6:17',
    'And take the helmet of salvation, and the sword of the Spirit, which is the word of God:',
    'Ready for Battle',
    'Every piece of God’s armour protects us, but His Word is what we use to stand against lies and temptation.',
    'Holy Spirit, plant Your Word deep in me so I can stand firm when I am tested. Amen.'),
  P('STONE', 'The Cornerstone', 'What the builders refused.', 'Psalm 118:22',
    'The stone which the builders refused is become the head stone of the corner.',
    'Rejected, Then Raised',
    'People rejected Jesus, but God made Him the foundation of everything. What the world throws away, God can build upon.',
    'Lord Jesus, be the cornerstone of my life, my home and our church. Amen.'),
  P('FLOCK', 'Caring for God’s People', 'Elders are told to feed this.', '1 Peter 5:2',
    'Feed the flock of God which is among you, taking the oversight thereof, not by constraint, but willingly; not for filthy lucre, but of a ready mind;',
    'Willing Shepherds',
    'Caring for God’s people is not a burden to carry grudgingly but a joy to give willingly. Today, pray for those who shepherd PLCC.',
    'Father, bless our pastors and leaders with strength, joy and wisdom as they care for Your flock. Amen.'),
  P('RENEW', 'A New Year (New Year’s Day)', 'What David asked God to do to a right spirit.', 'Psalm 51:10',
    'Create in me a clean heart, O God; and renew a right spirit within me.',
    'Clean Heart, New Year',
    'A new year is a fresh page, but only God can make a fresh heart. Begin this year by asking Him to cleanse and renew you.',
    'O God, create in me a clean heart this new year, and renew a right spirit within me. Amen.'),
  P('FRUIT', 'Fruit of the Spirit', 'Love, joy and peace are part of this.', 'Galatians 5:22–23',
    'But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith, Meekness, temperance: against such there is no law.',
    'Growing Fruit',
    'Fruit is not manufactured; it grows. As we walk with the Spirit, love, joy and patience slowly ripen in us.',
    'Holy Spirit, grow Your fruit in me today, especially where I am lacking patience and love. Amen.'),
  P('GUIDE', 'Led by the Spirit', 'What the Spirit of truth will do into all truth.', 'John 16:13',
    'Howbeit when he, the Spirit of truth, is come, he will guide you into all truth:',
    'Our Guide',
    'We are not left to figure out life alone. The Holy Spirit leads us, step by step, into the truth of God.',
    'Spirit of truth, guide my decisions today and lead me in Your ways. Amen.'),
  P('RIVER', 'Streams of Gladness', 'Its streams make glad the city of God.', 'Psalm 46:4',
    'There is a river, the streams whereof shall make glad the city of God, the holy place of the tabernacles of the most High.',
    'A Glad River',
    'Even when the earth shakes, God’s presence flows like a river of gladness among His people.',
    'Lord, let Your presence flow through our church like a river that brings joy and life. Amen.'),
  P('EAGLE', 'Renewed Strength', 'Those who wait mount up like this bird.', 'Isaiah 40:31',
    'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.',
    'Waiting and Rising',
    'Waiting on the Lord is not wasted time. It is how weary people find new strength to rise again.',
    'Lord, I wait on You today. Renew my strength where I am tired. Amen.'),
  P('POWER', 'Witnesses', 'What believers receive when the Holy Ghost comes.', 'Acts 1:8',
    'But ye shall receive power, after that the Holy Ghost is come upon you: and ye shall be witnesses unto me both in Jerusalem, and in all Judaea, and in Samaria, and unto the uttermost part of the earth.',
    'Power to Witness',
    'The Spirit’s power is not for show; it is so we can tell others about Jesus, from our own street to the ends of the earth.',
    'Holy Spirit, fill me with power to speak of Jesus with boldness and love. Amen.'),
  P('GIVER', 'Cheerful Giving', 'God loves a cheerful one.', '2 Corinthians 9:7',
    'Every man according as he purposeth in his heart, so let him give; not grudgingly, or of necessity: for God loveth a cheerful giver.',
    'Joy in Giving',
    'God is not after reluctant gifts. He delights in hearts that give freely, because that is how He gives to us.',
    'Generous Father, make me a cheerful giver of my time, my gifts and my resources. Amen.'),
  P('TITHE', 'Windows of Heaven', 'Bring it into the storehouse.', 'Malachi 3:10',
    'Bring ye all the tithes into the storehouse, that there may be meat in mine house, and prove me now herewith, saith the LORD of hosts, if I will not open you the windows of heaven, and pour you out a blessing, that there shall not be room enough to receive it.',
    'Trusting God First',
    'Giving the first part back to God is an act of trust that He will provide for the rest.',
    'Lord of hosts, I trust You as my provider. Help me honour You first with all You give me. Amen.'),
  P('DWELL', 'The Secret Place', 'To live in the secret place of the Most High.', 'Psalm 91:1',
    'He that dwelleth in the secret place of the most High shall abide under the shadow of the Almighty.',
    'Living Close',
    'The promise is for those who dwell, not just visit. Making God our daily home is where we find His shelter.',
    'Most High God, let me live in Your presence today and rest under Your shadow. Amen.'),
  P('BLESS', 'The Priestly Blessing', 'What the LORD will do to you and keep you.', 'Numbers 6:24–26',
    'The LORD bless thee, and keep thee: The LORD make his face shine upon thee, and be gracious unto thee: The LORD lift up his countenance upon thee, and give thee peace.',
    'His Face Toward You',
    'This ancient blessing reminds us that God does not turn away. His face shines on His people with grace and peace.',
    'Lord, bless and keep my family today. Let Your face shine on us and give us peace. Amen.'),
  P('JESUS', 'The Name Above All', 'Every knee shall bow at this name.', 'Philippians 2:10',
    'That at the name of Jesus every knee should bow, of things in heaven, and things in earth, and things under the earth;',
    'The Highest Name',
    'There is no name greater, no power higher. One day every knee will bow; today we bow willingly in love.',
    'Jesus, I honour Your name above every other name in my life. Amen.'),
  P('MANNA', 'Daily Provision', 'Bread from heaven in the desert.', 'John 6:31',
    'Our fathers did eat manna in the desert; as it is written, He gave them bread from heaven to eat.',
    'Enough for Today',
    'Manna came each morning, enough for that day. God still provides daily, teaching us to trust Him one day at a time.',
    'Father, give us this day our daily bread, and help me trust You for tomorrow. Amen.'),
  P('OLIVE', 'Flourishing in God’s House', 'A green tree in the house of God.', 'Psalm 52:8',
    'But I am like a green olive tree in the house of God: I trust in the mercy of God for ever and ever.',
    'Planted and Green',
    'Olive trees live for centuries and stay green. Those planted in God’s house and trusting His mercy keep flourishing.',
    'Lord, plant me deep in Your house so that I flourish and stay faithful. Amen.'),
  P('CEDAR', 'Growing Strong', 'The righteous grow like this tree in Lebanon.', 'Psalm 92:12',
    'The righteous shall flourish like the palm tree: he shall grow like a cedar in Lebanon.',
    'Deep Roots',
    'Cedars grow slowly but stand tall and strong. Steady faithfulness, day after day, builds a life that lasts.',
    'Lord, grow me strong and steady in You, like a cedar planted by Your hand. Amen.'),
  P('HONEY', 'Sweet Words', 'God’s words are sweeter than this.', 'Psalm 119:103',
    'How sweet are thy words unto my taste! yea, sweeter than honey to my mouth!',
    'A Taste for the Word',
    'The more we read Scripture, the sweeter it becomes. What starts as duty becomes delight.',
    'Lord, give me a hunger for Your Word, and let it be sweet to me today. Amen.'),
  P('ENTER', 'Come with Thanksgiving', 'How we come into His gates.', 'Psalm 100:4',
    'Enter into his gates with thanksgiving, and into his courts with praise: be thankful unto him, and bless his name.',
    'Thanks at the Door',
    'Thanksgiving is the doorway into God’s presence. Start your prayer today by thanking Him for three things.',
    'Lord, I come into Your presence with thanks and praise. You are good. Amen.'),
  P('UNITY', 'Together as One', 'How good when brethren dwell together in this.', 'Psalm 133:1',
    'Behold, how good and how pleasant it is for brethren to dwell together in unity!',
    'Good and Pleasant',
    'Unity is not sameness; it is a family choosing love across differences. It is good, and it is pleasant to God.',
    'Father, bind our church family together in love and unity, across every nation and tribe. Amen.'),
  P('VOICE', 'Still and Small', 'Elijah heard it after the fire, still and small.', '1 Kings 19:12',
    'And after the earthquake a fire; but the LORD was not in the fire: and after the fire a still small voice.',
    'The Quiet Voice',
    'God was not in the loud things Elijah expected. He spoke in a whisper. Make room for quiet today so you can hear Him.',
    'Lord, quiet the noise around me and in me so I can hear Your still small voice. Amen.'),
  P('KNOCK', 'Ask, Seek, Knock', 'Do this, and it shall be opened.', 'Matthew 7:7',
    'Ask, and it shall be given you; seek, and ye shall find; knock, and it shall be opened unto you:',
    'Keep Knocking',
    'Jesus invites persistent prayer. Asking, seeking and knocking are not signs of weak faith but of trusting a good Father.',
    'Father, I bring my requests to You again today, trusting that You hear me. Amen.'),
  P('HYMNS', 'Singing with Grace', 'Sung along with psalms and spiritual songs.', 'Colossians 3:16',
    'Let the word of Christ dwell in you richly in all wisdom; teaching and admonishing one another in psalms and hymns and spiritual songs, singing with grace in your hearts to the Lord.',
    'A Singing Church',
    'Singing together plants God’s Word in our hearts. Hum a song of worship as you go about your day.',
    'Lord, fill my heart with songs of grace, and let Your Word dwell in me richly. Amen.'),
  P('ARISE', 'Your Light Has Come', 'The first word of Isaiah’s call to shine.', 'Isaiah 60:1',
    'Arise, shine; for thy light is come, and the glory of the LORD is risen upon thee.',
    'Get Up and Shine',
    'God calls His people to rise from discouragement and shine, not in our own strength, but because His glory has risen on us.',
    'Lord, lift me up today and let Your glory shine through my life. Amen.'),
  P('SAVED', 'Confess and Believe', 'What happens when you confess and believe.', 'Romans 10:9',
    'That if thou shalt confess with thy mouth the Lord Jesus, and shalt believe in thine heart that God hath raised him from the dead, thou shalt be saved.',
    'Simple and Sure',
    'Salvation is not complicated: confess Jesus as Lord and believe God raised Him. Who could you share this with this week?',
    'Lord Jesus, I confess You as my Lord. Give me courage to share this good news. Amen.'),
  P('BRIDE', 'The Holy City', 'How the new Jerusalem is adorned.', 'Revelation 21:2',
    'And I John saw the holy city, new Jerusalem, coming down from God out of heaven, prepared as a bride adorned for her husband.',
    'Made Ready',
    'History is heading toward a wedding. God is preparing His people, His church, to be with Him forever.',
    'Lord, prepare my heart and our church for the day we see You face to face. Amen.'),
  P('GATES', 'The King of Glory', 'Lift up your heads, O ye these.', 'Psalm 24:7',
    'Lift up your heads, O ye gates; and be ye lift up, ye everlasting doors; and the King of glory shall come in.',
    'Open Wide',
    'The King of glory comes where the gates are opened. Open every door of your heart to Him today.',
    'King of glory, come in. I open every part of my life to You. Amen.'),
  P('NEVER', 'He Will Not Leave', 'How often He will leave or forsake you.', 'Hebrews 13:5',
    'Let your conversation be without covetousness; and be content with such things as ye have: for he hath said, I will never leave thee, nor forsake thee.',
    'Content and Kept',
    'Contentment grows from knowing God is with us. With Him beside us, we have what matters most.',
    'Lord, thank You that You will never leave me. Make me content in Your presence. Amen.'),
  P('MIGHT', 'By My Spirit', 'Not by this, nor by power.', 'Zechariah 4:6',
    'Then he answered and spake unto me, saying, This is the word of the LORD unto Zerubbabel, saying, Not by might, nor by power, but by my spirit, saith the LORD of hosts.',
    'Not by Our Strength',
    'Great things for God are not built by our own strength or cleverness, but by His Spirit working through willing people.',
    'Lord, I depend on Your Spirit today, not on my own strength. Amen.'),
  P('CHILD', 'Training Up', 'Train this one up in the way he should go.', 'Proverbs 22:6',
    'Train up a child in the way he should go: and when he is old, he will not depart from it.',
    'Planting Early',
    'What we teach children today shapes their tomorrow. Pray for the children in your family and in PLCC.',
    'Father, bless our children. Help us train them in Your ways with patience and love. Amen.'),
  P('STILL', 'Know That I Am God', 'Be this, and know that I am God.', 'Psalm 46:10',
    'Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth.',
    'Stop and Know',
    'Being still is not doing nothing. It is stopping long enough to remember who God is.',
    'Lord, help me to be still today and know that You are God. Amen.'),
  P('EARTH', 'In the Beginning', 'God created the heaven and this.', 'Genesis 1:1',
    'In the beginning God created the heaven and the earth.',
    'Before Everything',
    'Before anything existed, God was. The One who made heaven and earth also holds your life in His hands.',
    'Creator God, thank You that the One who made all things cares for me. Amen.'),
];


type HardSeed = Pick<WofPuzzleSeed, 'word' | 'theme' | 'clue' | 'reference' | 'text'>;
const H = (word: string, theme: string, clue: string, reference: string, text: string): HardSeed => ({ word, theme, clue, reference, text });

/** Apostle (6 letters). Index 15 = Christmas Day, 22 = New Year's Day. */
export const WOF_APOSTLE_CALENDAR: HardSeed[] = [
  H('PRAISE', 'Every Breath', 'What every thing that has breath should give the LORD.', 'Psalm 150:6', 'Let every thing that hath breath praise the LORD. Praise ye the LORD.'),
  H('SPIRIT', 'True Worship', 'God is one, and we worship Him in it and in truth.', 'John 4:24', 'God is a Spirit: and they that worship him must worship him in spirit and in truth.'),
  H('GOSPEL', 'Not Ashamed', 'The good news Paul was not ashamed of.', 'Romans 1:16', 'For I am not ashamed of the gospel of Christ: for it is the power of God unto salvation to every one that believeth; to the Jew first, and also to the Greek.'),
  H('HEAVEN', 'Thy Will Be Done', 'Where God’s will is already done perfectly.', 'Matthew 6:10', 'Thy kingdom come. Thy will be done in earth, as it is in heaven.'),
  H('PRAYER', 'Fervent Asking', 'The effectual, fervent kind of a righteous man avails much.', 'James 5:16', 'Confess your faults one to another, and pray one for another, that ye may be healed. The effectual fervent prayer of a righteous man availeth much.'),
  H('FATHER', 'Our Father', 'How Jesus taught us to address God in prayer.', 'Matthew 6:9', 'After this manner therefore pray ye: Our Father which art in heaven, Hallowed be thy name.'),
  H('TEMPLE', 'God Dwells in You', 'What believers are, because the Spirit lives in them.', '1 Corinthians 3:16', 'Know ye not that ye are the temple of God, and that the Spirit of God dwelleth in you?'),
  H('WISDOM', 'Ask God', 'If you lack this, ask God, who gives liberally.', 'James 1:5', 'If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him.'),
  H('SHIELD', 'Quench the Darts', 'The piece of armour that quenches fiery darts.', 'Ephesians 6:16', 'Above all, taking the shield of faith, wherewith ye shall be able to quench all the fiery darts of the wicked.'),
  H('ANCHOR', 'Hope Holds', 'Hope is this for the soul: sure and steadfast.', 'Hebrews 6:19', 'Which hope we have as an anchor of the soul, both sure and stedfast, and which entereth into that within the veil;'),
  H('HUMBLE', 'Lifted Up', 'Make yourself this before the Lord, and He lifts you up.', 'James 4:10', 'Humble yourselves in the sight of the Lord, and he shall lift you up.'),
  H('SHADOW', 'The Valley', 'The valley David walked through without fear.', 'Psalm 23:4', 'Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me; thy rod and thy staff they comfort me.'),
  H('GARDEN', 'Eden', 'What the LORD planted eastward in Eden.', 'Genesis 2:8', 'And the LORD God planted a garden eastward in Eden; and there he put the man whom he had formed.'),
  H('BRANCH', 'The Vine', 'We are these, joined to Jesus the vine.', 'John 15:5', 'I am the vine, ye are the branches: He that abideth in me, and I in him, the same bringeth forth much fruit: for without me ye can do nothing.'),
  H('STRONG', 'In His Might', 'Be this in the Lord and in the power of His might.', 'Ephesians 6:10', 'Finally, my brethren, be strong in the Lord, and in the power of his might.'),
  H('MANGER', 'No Room (Christmas)', 'Where the baby Jesus was laid.', 'Luke 2:7', 'And she brought forth her firstborn son, and wrapped him in swaddling clothes, and laid him in a manger; because there was no room for them in the inn.'),
  H('CALLED', 'All Things for Good', 'Those who are this according to His purpose.', 'Romans 8:28', 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.'),
  H('THRONE', 'Come Boldly', 'Come boldly to this, “of grace.”', 'Hebrews 4:16', 'Let us therefore come boldly unto the throne of grace, that we may obtain mercy, and find grace to help in time of need.'),
  H('HEALED', 'By His Stripes', 'What we are by His stripes.', 'Isaiah 53:5', 'But he was wounded for our transgressions, he was bruised for our iniquities: the chastisement of our peace was upon him; and with his stripes we are healed.'),
  H('FRIEND', 'Greater Love', 'Jesus laid down His life for these.', 'John 15:13', 'Greater love hath no man than this, that a man lay down his life for his friends.'),
  H('REFUGE', 'Present Help', 'God is our safe place and strength.', 'Psalm 46:1', 'God is our refuge and strength, a very present help in trouble.'),
  H('FOLLOW', 'Fishers of Men', 'What Jesus told Peter and Andrew to do.', 'Matthew 4:19', 'And he saith unto them, Follow me, and I will make you fishers of men.'),
  H('SPRING', 'A New Thing (New Year)', 'The new thing God does will do this “forth.”', 'Isaiah 43:19', 'Behold, I will do a new thing; now it shall spring forth; shall ye not know it? I will even make a way in the wilderness, and rivers in the desert.'),
  H('BURDEN', 'Easy Yoke', 'Jesus says His is light.', 'Matthew 11:30', 'For my yoke is easy, and my burden is light.'),
  H('SEASON', 'A Time for Everything', 'To every thing there is one of these.', 'Ecclesiastes 3:1', 'To every thing there is a season, and a time to every purpose under the heaven:'),
  H('MIGHTY', 'He Sings over You', 'The LORD in your midst is this; He will save.', 'Zephaniah 3:17', 'The LORD thy God in the midst of thee is mighty; he will save, he will rejoice over thee with joy; he will rest in his love, he will joy over thee with singing.'),
  H('WAITED', 'Patient Waiting', 'What David did patiently for the LORD.', 'Psalm 40:1', 'I waited patiently for the LORD; and he inclined unto me, and heard my cry.'),
  H('HIDDEN', 'Word in the Heart', 'Where the psalmist kept God’s word, so as not to sin.', 'Psalm 119:11', 'Thy word have I hid in mine heart, that I might not sin against thee.'),
  H('CHOSEN', 'A Royal Priesthood', 'A ___ generation, a royal priesthood.', '1 Peter 2:9', 'But ye are a chosen generation, a royal priesthood, an holy nation, a peculiar people; that ye should shew forth the praises of him who hath called you out of darkness into his marvellous light:'),
  H('BREATH', 'Formed from Dust', 'What God put into man’s nostrils “of life.”', 'Genesis 2:7', 'And the LORD God formed man of the dust of the ground, and breathed into his nostrils the breath of life; and man became a living soul.'),
];

/** Prophet (7 letters). Index 15 = Christmas Day, 22 = New Year's Day. */
export const WOF_PROPHET_CALENDAR: HardSeed[] = [
  H('KINGDOM', 'Seek First', 'Seek this of God first.', 'Matthew 6:33', 'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.'),
  H('BELIEVE', 'All Things Possible', 'All things are possible to him who does this.', 'Mark 9:23', 'Jesus said unto him, If thou canst believe, all things are possible to him that believeth.'),
  H('REJOICE', 'Always Joyful', 'Do this in the Lord always; again I say it.', 'Philippians 4:4', 'Rejoice in the Lord alway: and again I say, Rejoice.'),
  H('COMFORT', 'God of All', 'The God of all this.', '2 Corinthians 1:3', 'Blessed be God, even the Father of our Lord Jesus Christ, the Father of mercies, and the God of all comfort;'),
  H('VICTORY', 'Thanks Be to God', 'God gives us this through Jesus Christ.', '1 Corinthians 15:57', 'But thanks be to God, which giveth us the victory through our Lord Jesus Christ.'),
  H('WITNESS', 'The Great Cloud', 'A great cloud of these surrounds us.', 'Hebrews 12:1', 'Wherefore seeing we also are compassed about with so great a cloud of witnesses, let us lay aside every weight, and the sin which doth so easily beset us, and let us run with patience the race that is set before us,'),
  H('SERVANT', 'Well Done', 'Well done, thou good and faithful one.', 'Matthew 25:21', 'His lord said unto him, Well done, thou good and faithful servant: thou hast been faithful over a few things, I will make thee ruler over many things: enter thou into the joy of thy lord.'),
  H('BLESSED', 'The Happy Man', 'The man who walks not in ungodly counsel is this.', 'Psalm 1:1', 'Blessed is the man that walketh not in the counsel of the ungodly, nor standeth in the way of sinners, nor sitteth in the seat of the scornful.'),
  H('DELIGHT', 'Desires of the Heart', 'Do this in the LORD, and He gives your heart’s desires.', 'Psalm 37:4', 'Delight thyself also in the LORD; and he shall give thee the desires of thine heart.'),
  H('MORNING', 'Joy Comes', 'Joy comes in this.', 'Psalm 30:5', 'For his anger endureth but a moment; in his favour is life: weeping may endure for a night, but joy cometh in the morning.'),
  H('PURPOSE', 'Thoughts of Peace', 'God’s plan and intention for your life.', 'Jeremiah 29:11', 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.'),
  H('FORGIVE', 'Tenderhearted', 'Do this to one another, as God in Christ did for you.', 'Ephesians 4:32', 'And be ye kind one to another, tenderhearted, forgiving one another, even as God for Christ’s sake hath forgiven you.'),
  H('HARVEST', 'Few Labourers', 'It is plenteous, but the labourers are few.', 'Matthew 9:37', 'Then saith he unto his disciples, The harvest truly is plenteous, but the labourers are few;'),
  H('PROMISE', 'Not Slack', 'The Lord is not slack concerning this.', '2 Peter 3:9', 'The Lord is not slack concerning his promise, as some men count slackness; but is longsuffering to us-ward, not willing that any should perish, but that all should come to repentance.'),
  H('PROPHET', 'One Like Moses', 'God would raise up one like Moses.', 'Deuteronomy 18:15', 'The LORD thy God will raise up unto thee a Prophet from the midst of thee, of thy brethren, like unto me; unto him ye shall hearken;'),
  H('HIGHEST', 'Glory to God (Christmas)', 'Glory to God in the ___.', 'Luke 2:14', 'Glory to God in the highest, and on earth peace, good will toward men.'),
  H('CHARITY', 'The Greatest', 'The greatest of faith, hope and this.', '1 Corinthians 13:13', 'And now abideth faith, hope, charity, these three; but the greatest of these is charity.'),
  H('WORSHIP', 'Beauty of Holiness', 'Give this to the LORD in the beauty of holiness.', 'Psalm 29:2', 'Give unto the LORD the glory due unto his name; worship the LORD in the beauty of holiness.'),
  H('ETERNAL', 'The Gift of God', 'The kind of life God gives through Jesus.', 'Romans 6:23', 'For the wages of sin is death; but the gift of God is eternal life through Jesus Christ our Lord.'),
  H('SPARROW', 'Not Forgotten', 'Two of these are sold for a farthing.', 'Matthew 10:29', 'Are not two sparrows sold for a farthing? and one of them shall not fall on the ground without your Father.'),
  H('BAPTISM', 'Newness of Life', 'We are buried with Christ by this.', 'Romans 6:4', 'Therefore we are buried with him by baptism into death: that like as Christ was raised up from the dead by the glory of the Father, even so we also should walk in newness of life.'),
  H('BROTHER', 'Born for Adversity', 'One is born for adversity.', 'Proverbs 17:17', 'A friend loveth at all times, and a brother is born for adversity.'),
  H('CALLING', 'Press On (New Year)', 'The prize of the high ___ of God.', 'Philippians 3:14', 'I press toward the mark for the prize of the high calling of God in Christ Jesus.'),
  H('PASTURE', 'Green Places', 'He makes me lie down in green ones.', 'Psalm 23:2', 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.'),
  H('COUNSEL', 'It Shall Stand', 'The LORD’s advice and plan that will stand.', 'Proverbs 19:21', 'There are many devices in a man’s heart; nevertheless the counsel of the LORD, that shall stand.'),
  H('LIBERTY', 'Stand Fast', 'Christ has made us free; stand fast in it.', 'Galatians 5:1', 'Stand fast therefore in the liberty wherewith Christ hath made us free, and be not entangled again with the yoke of bondage.'),
  H('NATIONS', 'Go and Teach', 'Go and teach all of these.', 'Matthew 28:19', 'Go ye therefore, and teach all nations, baptizing them in the name of the Father, and of the Son, and of the Holy Ghost:'),
  H('ABRAHAM', 'Counted as Righteous', 'The father of faith, who believed the LORD.', 'Genesis 15:6', 'And he believed in the LORD; and he counted it to him for righteousness.'),
  H('RESTORE', 'My Soul', 'What the Shepherd does for my soul.', 'Psalm 23:3', 'He restoreth my soul: he leadeth me in the paths of righteousness for his name’s sake.'),
  H('HOSANNA', 'The King Comes', 'What the crowds cried to the Son of David.', 'Matthew 21:9', 'And the multitudes that went before, and that followed, cried, saying, Hosanna to the Son of David: Blessed is he that cometh in the name of the Lord: Hosanna in the highest.'),
];

/** This device's time-zone offset in minutes (Date.getTimezoneOffset: New York in winter = 300, Kampala = -180). */
export function deviceTzOffset(at: Date = new Date()): number {
  return at.getTimezoneOffset();
}

/** Valid offset from a request, or null. */
export function cleanTzOffset(value: unknown): number | null {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= MIN_TZ_OFFSET && n <= MAX_TZ_OFFSET ? n : null;
}

/** Calendar day (YYYY-MM-DD) at a time-zone offset; default = this device's own clock. */
export function wofDateKey(at: Date = new Date(), tzOffset: number = at.getTimezoneOffset()): string {
  return new Date(at.getTime() - tzOffset * 60_000).toISOString().slice(0, 10);
}

function dayNumber(dateKey: string): number {
  return Math.round(Date.parse(`${dateKey}T00:00:00Z`) / DAY_MS);
}

export function addDays(dateKey: string, days: number): string {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(fromKey: string, toKey: string): number {
  return dayNumber(toKey) - dayNumber(fromKey);
}

/** Puzzle number for a calendar date (1 on launch day; < 1 before launch). */
export function wofPuzzleNumber(dateKey: string): number {
  return daysBetween(WOF_LAUNCH_DATE, dateKey) + 1;
}

/** The puzzle for a day and level. Harder levels have their own word and verse; the daily reflection is shared. */
export function wofPuzzleForDate(dateKey: string, level: WofLevel = 'disciple'): WofPuzzle {
  const number = Math.max(1, wofPuzzleNumber(dateKey));
  const daily = WOF_CALENDAR[(number - 1) % WOF_CALENDAR.length];
  const info = levelInfo(level);
  const extra =
    info.group === 'apostle'
      ? WOF_APOSTLE_CALENDAR[(number - 1) % WOF_APOSTLE_CALENDAR.length]
      : info.group === 'prophet'
        ? WOF_PROPHET_CALENDAR[(number - 1) % WOF_PROPHET_CALENDAR.length]
        : null;
  return {
    ...daily,
    ...(extra || {}),
    number,
    dateKey: addDays(WOF_LAUNCH_DATE, number - 1),
    translation: 'KJV',
    level: info.id,
    group: info.group,
    length: info.length,
  };
}

export function wofPuzzleForGroup(dateKey: string, group: WofGroup): WofPuzzle {
  return wofPuzzleForDate(dateKey, group === 'daily' ? 'disciple' : group);
}

export function wofTodayPuzzle(at: Date = new Date(), level: WofLevel = 'disciple'): WofPuzzle {
  return wofPuzzleForDate(wofDateKey(at), level);
}

/** Milliseconds until the next puzzle (the player's own midnight). */
export function msUntilNextPuzzle(at: Date = new Date(), tzOffset: number = at.getTimezoneOffset()): number {
  const local = at.getTime() - tzOffset * 60_000;
  return DAY_MS - (local % DAY_MS);
}

/** Monday of the week containing dateKey. */
export function weekStart(dateKey: string): string {
  const dow = new Date(`${dateKey}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(dateKey, -((dow + 6) % 7));
}

export function formatDisplayDate(dateKey: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }): string {
  return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(new Date(`${dateKey}T00:00:00Z`));
}

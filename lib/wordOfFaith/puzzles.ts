/**
 * Word of Faith — PLCC's daily Bible word puzzle.
 *
 * One puzzle a day for the whole church, on Uganda time (Africa/Kampala, UTC+3, no DST),
 * so members everywhere play the same word on the same day. Puzzle No. 1 is Thursday
 * 10 December 2026; the calendar below repeats once it runs out.
 *
 * Scripture is King James Version (public domain), matching the church's mockups.
 * Shared by the page and the server (api/_utils/wordOfFaithHandler.ts), so keep it free
 * of browser/Node-only imports.
 */

export const WOF_LAUNCH_DATE = '2026-12-10';
export const WOF_MAX_ATTEMPTS = 6;
export const WOF_WORD_LENGTH = 5;
const KAMPALA_OFFSET_MS = 3 * 60 * 60 * 1000;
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
  dateKey: string; // YYYY-MM-DD (Kampala)
  translation: 'KJV';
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

/** Kampala calendar day for an instant, as YYYY-MM-DD. */
export function wofDateKey(at: Date = new Date()): string {
  return new Date(at.getTime() + KAMPALA_OFFSET_MS).toISOString().slice(0, 10);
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

/** Puzzle number for a Kampala date (1 on launch day; < 1 before launch). */
export function wofPuzzleNumber(dateKey: string): number {
  return daysBetween(WOF_LAUNCH_DATE, dateKey) + 1;
}

export function wofPuzzleForDate(dateKey: string): WofPuzzle {
  const number = Math.max(1, wofPuzzleNumber(dateKey));
  const seed = WOF_CALENDAR[(number - 1) % WOF_CALENDAR.length];
  return { ...seed, number, dateKey: addDays(WOF_LAUNCH_DATE, number - 1), translation: 'KJV' };
}

export function wofTodayPuzzle(at: Date = new Date()): WofPuzzle {
  return wofPuzzleForDate(wofDateKey(at));
}

/** Milliseconds until the next puzzle (midnight in Kampala). */
export function msUntilNextPuzzle(at: Date = new Date()): number {
  const local = at.getTime() + KAMPALA_OFFSET_MS;
  return DAY_MS - (local % DAY_MS);
}

/** Monday of the Kampala week containing dateKey. */
export function weekStart(dateKey: string): string {
  const dow = new Date(`${dateKey}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(dateKey, -((dow + 6) % 7));
}

export function formatDisplayDate(dateKey: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }): string {
  return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(new Date(`${dateKey}T00:00:00Z`));
}

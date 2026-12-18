// FEED THE DEALER - static game data: dealers, charms, relics, shop catalog,
// table skins, card surfaces, buddies, achievements and table talk.
// Every number here is the tuned frame from the design notes. Balance sim
// (1000 runs): no-charm greedy bot ~52% (104 combos, heal 19, dealer
// HP x1.05), with charms ~83%, and a perfect-
// information bot that digs and feeds optimally is the ~100% ceiling.
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  F.SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
  F.SUIT_GLYPH = { spades: '\u2660', hearts: '\u2665', diamonds: '\u2666', clubs: '\u2663' };
  F.SUIT_NAME = { spades: 'Spades', hearts: 'Hearts', diamonds: 'Diamonds', clubs: 'Clubs' };
  F.RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  F.rankLabel = function (r) { return F.RANK_LABEL[r] || String(r); };
  // Card chips live in the Playbook, never printed on the card face.
  F.cardChips = function (c) {
    if (c.joker) return 5;
    if (c.rank === 14) return 11;
    if (c.rank >= 11) return 10;
    return c.rank;
  };

  // Hand table: base chips x mult, Balatro-style scoring pipeline.
  F.HANDS = [
    { key: 'high',    name: 'High Card',      chips: 5,   mult: 1, tier: 0 },
    { key: 'pair',    name: 'Pair',           chips: 10,  mult: 2, tier: 1 },
    { key: 'twopair', name: 'Two Pair',       chips: 20,  mult: 2, tier: 2 },
    { key: 'three',   name: 'Three of a Kind',chips: 30,  mult: 3, tier: 3 },
    { key: 'straight',name: 'Straight',       chips: 30,  mult: 4, tier: 4 },
    { key: 'flush',   name: 'Flush',          chips: 35,  mult: 4, tier: 5 },
    { key: 'full',    name: 'Full House',     chips: 40,  mult: 4, tier: 6 },
    { key: 'four',    name: 'Four of a Kind', chips: 60,  mult: 7, tier: 7 },
    { key: 'sflush',  name: 'Straight Flush', chips: 100, mult: 8, tier: 8 },
  ];

  // The ladder. weak = suit that deals +25% damage. pow = flat intent bonus.
  // gimmicks: suitlock, thief, mirror, audit + counter-gimmicks crumbtax,
  // luck, confess, interest, thorns, houseedge (see Playbook).
  F.DEALERS = [
    { id: 'pip',     name: 'Pip the Mouse',    hp: 42,  weak: 'hearts',   pow: 0, accent: '#c94f6d',
      title: 'First seat at the table', gimmick: null,
      intro: 'Sit down, sit down. Mind what you throw away.' },
    { id: 'vesper',  name: 'Vesper the Bat',   hp: 53,  weak: 'spades',   pow: 0, accent: '#8b6fd8',
      title: 'Lounge singer, violet hour', gimmick: null,
      intro: 'I sing best when the discards are sweet.' },
    { id: 'opal',    name: 'Opal the Owl',     hp: 58,  weak: 'diamonds', pow: 0, accent: '#d8b25c',
      title: 'She locks your favourite suit', gimmick: 'suitlock',
      intro: 'Play one suit too often and I will lock it.' },
    { id: 'miette',  name: 'Madame Miette',    hp: 63,  weak: 'diamonds', pow: 1, accent: '#e0a458',
      title: 'Pearls, fascinator, feed heals taxed', gimmick: 'crumbtax',
      intro: 'Darling, your trash is my treasure.' },
    { id: 'jinx',    name: 'Jinx the Jackal',  hp: 74,  weak: 'clubs',    pow: 1, accent: '#3fae7a',
      title: 'Emerald croupier, lucky every third turn', gimmick: 'luck',
      intro: 'Luck is just a discard you regret.' },
    { id: 'rook',    name: 'Rook the Raven',   hp: 80,  weak: 'hearts',   pow: 1, accent: '#5c7ad8',
      title: 'Steals your first discard', gimmick: 'thief',
      intro: 'Your first throw? Mine now.' },
    { id: 'sable',   name: 'Sister Sable',     hp: 84,  weak: 'spades',   pow: 2, accent: '#d84f4f',
      title: 'Crimson fox, guarding feeds her hunger', gimmick: 'confess',
      intro: 'Confess your hand. Or feed me.' },
    { id: 'ledger',  name: 'Mother Ledger',    hp: 97,  weak: 'diamonds', pow: 2, accent: '#3fae9e',
      title: 'Teal banker, rich players pay interest', gimmick: 'interest',
      intro: 'Every card you drop goes in my book.' },
    { id: 'marrow',  name: 'Marrow the Hyena', hp: 103,  weak: 'spades',   pow: 2, accent: '#c98a3f',
      title: 'Your chain feeds his bite', gimmick: 'mirror',
      intro: 'Nice chain. It makes me hungrier.' },
    { id: 'bramble', name: 'Baron Bramble',    hp: 110, weak: 'clubs',    pow: 3, accent: '#7a9e3f',
      title: 'Thorn crown: five-card plays prick you', gimmick: 'thorns',
      intro: 'The thorns collect what you shed.' },
    { id: 'auditor', name: 'The Auditor',      hp: 126, weak: 'clubs',    pow: 3, accent: '#9e9e9e',
      title: 'Gold tithe, then the final audit', gimmick: 'audit',
      intro: 'Pay the tithe. Then we audit your soul.' },
    { id: 'house',   name: 'THE HOUSE',        hp: 147, weak: 'hearts',   pow: 4, accent: '#e8c85c',
      title: 'The house always eats, weakness halved', gimmick: 'houseedge',
      intro: 'Everyone feeds the house in the end.' },
  ];

  // 30 charms in 3 synergy families. family: chain / guard / feed.
  F.CHARMS = [
    { id: 'metronome', name: 'Metronome',      family: 'chain', icon: 'metro',
      desc: 'Chain cap +1 (up to +4).' },
    { id: 'velvet',    name: 'Velvet Glove',   family: 'chain', icon: 'glove',
      desc: 'Suit Sync gives +2 Mult instead of +1.' },
    { id: 'hotstreak', name: 'Hot Streak',     family: 'chain', icon: 'flame',
      desc: '+1 Mult while your Chain is 3 or more.' },
    { id: 'nightowl',  name: 'Night Owl',      family: 'chain', icon: 'owl',
      desc: 'Full House or better: +1 Mult.' },
    { id: 'royal',     name: 'Royal Cushion',  family: 'chain', icon: 'crown',
      desc: 'Face cards score +2 chips.' },
    { id: 'sharp-h',   name: 'Heart Sharp',    family: 'chain', icon: 'heart',
      desc: 'Hearts score +2 chips.', suit: 'hearts' },
    { id: 'sharp-s',   name: 'Spade Sharp',    family: 'chain', icon: 'spade',
      desc: 'Spades score +2 chips.', suit: 'spades' },
    { id: 'sharp-d',   name: 'Diamond Sharp',  family: 'chain', icon: 'diamond',
      desc: 'Diamonds score +2 chips.', suit: 'diamonds' },
    { id: 'sharp-c',   name: 'Club Sharp',     family: 'chain', icon: 'club',
      desc: 'Clubs score +2 chips.', suit: 'clubs' },
    { id: 'apron',     name: 'Padded Apron',   family: 'guard', icon: 'apron',
      desc: 'Guard blocks +4 more.' },
    { id: 'ladle',     name: 'Broth Ladle',    family: 'guard', icon: 'ladle',
      desc: 'Heal 3 after every duel you win.' },
    { id: 'warmmilk',  name: 'Warm Milk',      family: 'guard', icon: 'cup',
      desc: 'Playing a Pair or better heals 1.' },
    { id: 'ironplate', name: 'Iron Plate',     family: 'guard', icon: 'plate',
      desc: '+10 max HP and heal 10 now.' },
    { id: 'secondhelp',name: 'Second Helping', family: 'guard', icon: 'bowl',
      desc: 'Heal 6 more between duels.' },
    { id: 'magnet',    name: 'Magnet Paw',     family: 'feed',  icon: 'magnet',
      desc: 'Your first discard each duel vanishes. No feeding.' },
    { id: 'herbs',     name: 'Bitter Herbs',   family: 'feed',  icon: 'herb',
      desc: 'Poisoned Feed cuts intent by 4 instead of 2.' },
    { id: 'napkin',    name: 'Matched Napkin', family: 'feed',  icon: 'napkin',
      desc: 'Matched Feed heals 4 instead of 2.' },
    { id: 'extrapocket',name:'Extra Pocket',   family: 'feed',  icon: 'pocket',
      desc: '+1 discard every duel.' },
    { id: 'courtier',  name: "Courtier's Fan", family: 'chain', icon: 'fan',
      desc: 'Royal Court gives +2 more Mult.' },
    { id: 'soupspoon', name: 'Soup Spoon',     family: 'chain', icon: 'spoon',
      desc: 'Lowball gives +2 more Mult.' },
    { id: 'abacus',    name: 'Brass Abacus',   family: 'chain', icon: 'abacus',
      desc: 'Even, Odd and Prime Ranks give +1 more Mult.' },
    { id: 'banister',  name: 'Banister',       family: 'chain', icon: 'banister',
      desc: 'Sequence and Staircase give +1 more Mult.' },
    { id: 'cushion',   name: 'Thick Cushion',  family: 'guard', icon: 'cushion',
      desc: 'Iron Wall blocks +5 more.' },
    { id: 'featherfan',name: 'Feather Fan',    family: 'guard', icon: 'feather',
      desc: 'Feather Guard heals +3 more.' },
    { id: 'warmtowel', name: 'Warm Towel',     family: 'guard', icon: 'towel',
      desc: 'Guarding heals 2.' },
    { id: 'piggyvault',name: 'Piggy Vault',    family: 'guard', icon: 'vault',
      desc: 'Overguard pays +4 more gold.' },
    { id: 'peppermill',name: 'Pepper Mill',    family: 'feed',  icon: 'pepper',
      desc: 'Spicy Feed cuts intent by 3 more.' },
    { id: 'honeyjar',  name: 'Honey Jar',      family: 'feed',  icon: 'honey',
      desc: 'Sweet Feed heals +3 more.' },
    { id: 'silkpurse', name: 'Silk Purse',     family: 'feed',  icon: 'purse',
      desc: 'Royal Feed pays +4 more gold.' },
    { id: 'stepladder',name: 'Step Ladder',    family: 'feed',  icon: 'ladder',
      desc: 'Ladder Feed starts your Chain at 2.' },
  ];
  F.charmById = function (id) {
    for (var i = 0; i < F.CHARMS.length; i++) if (F.CHARMS[i].id === id) return F.CHARMS[i];
    return null;
  };
  // Synergy pairs: owning both lights the pair up.
  F.SYNERGIES = [
    { a: 'metronome', b: 'velvet',  name: 'Metronome + Velvet Glove',
      desc: 'Suit Sync also raises your Chain by 1.' },
    { a: 'apron',     b: 'ladle',   name: 'Padded Apron + Broth Ladle',
      desc: 'Guard blocks +4 more again.' },
    { a: 'herbs',     b: 'napkin',  name: 'Bitter Herbs + Matched Napkin',
      desc: 'First feed combo each duel refunds a discard.' },
    { a: 'courtier',  b: 'royal',   name: "Courtier's Fan + Royal Cushion",
      desc: 'Face cards score +2 more chips.' },
    { a: 'abacus',    b: 'banister',name: 'Brass Abacus + Banister',
      desc: 'Staircase gives +1 more Mult.' },
    { a: 'cushion',   b: 'apron',   name: 'Thick Cushion + Padded Apron',
      desc: 'Guard blocks +4 more.' },
    { a: 'peppermill',b: 'honeyjar',name: 'Pepper Mill + Honey Jar',
      desc: 'Spicy or Sweet Feed also heals 2.' },
    { a: 'soupspoon', b: 'warmmilk',name: 'Soup Spoon + Warm Milk',
      desc: 'Playing a Lowball heals 2.' },
  ];

  // Boss relics: offered after duels 4 and 8 instead of a charm.
  F.RELICS = [
    { id: 'beak',   name: 'Gilded Beak',  icon: 'beak',
      desc: 'Overkill gold cap rises to 10 per duel.' },
    { id: 'stomach',name: 'Iron Stomach', icon: 'stomach',
      desc: 'Cursed Crumb costs you nothing to play or guard.' },
    { id: 'wind',   name: 'Second Wind',  icon: 'wind',
      desc: 'Once per run, survive a killing blow at 1 HP.' },
    { id: 'fang',   name: 'Glass Fang',   icon: 'fang',
      desc: 'FULL FEAST hits x1.55 instead of x1.4.' },
    { id: 'velvetledger', name: 'Velvet Ledger', icon: 'ledger',
      desc: 'Bank interest doubles, cap +6 gold.' },
    { id: 'mask',   name: 'Mirror Mask',  icon: 'mask',
      desc: 'Marrow cannot mirror your Chain.' },
    { id: 'secondcrown', name: 'Second Crown', icon: 'crown',
      desc: 'Royal Court and High Society give +2 more Mult.' },
    { id: 'papermoon', name: 'Paper Moon', icon: 'moon',
      desc: 'Lowball and Underdog hits land x1.3.' },
    { id: 'anvil',  name: 'Pocket Anvil', icon: 'anvil',
      desc: 'Iron Wall blocks +10 more.' },
    { id: 'spicebox', name: 'Spice Box',  icon: 'spice',
      desc: 'Feed combo numbers grow by 2 (cuts, heals, gold).' },
    { id: 'hourglass', name: 'Brass Hourglass', icon: 'hourglass',
      desc: 'FULL FEAST arms one Chain step earlier.' },
  ];
  F.relicById = function (id) {
    for (var i = 0; i < F.RELICS.length; i++) if (F.RELICS[i].id === id) return F.RELICS[i];
    return null;
  };

  F.ACHIEVEMENTS = [
    { id: 'first-flush', name: 'First Flush',    desc: 'Play a Flush.' },
    { id: 'poisoner',    name: 'Poisoner',       desc: 'Trigger Poisoned Feed.' },
    { id: 'perfect',     name: 'Perfect Guard',  desc: 'Block an intent almost exactly.' },
    { id: 'feast',       name: 'Full Feast',     desc: 'Unleash a FULL FEAST finisher.' },
    { id: 'cursed',      name: 'Cursed Feeder',  desc: 'Feed the Cursed Crumb to a dealer.' },
    { id: 'roller',      name: 'High Roller',    desc: 'Win a side wager.' },
    { id: 'relic',       name: 'Relic Hunter',   desc: 'Take a boss relic.' },
    { id: 'housebreaker',name: 'Housebreaker',   desc: 'Beat THE HOUSE.' },
    { id: 'rainbow',     name: 'Rainbow Table',  desc: 'Play a Rainbow hand (all 4 suits).' },
    { id: 'mirror',      name: 'Mirror Mirror',  desc: 'Play a Mirror hand (same tier twice).' },
    { id: 'foilrush',    name: 'Foil Rush',      desc: 'Score with 3 foil cards in one hand.' },
    { id: 'endless',     name: 'Endless Appetite', desc: 'Clear a full Endless loop.' },
    { id: 'royalcourt',  name: 'Royal Court',    desc: 'Score with Jack, Queen and King together.' },
    { id: 'lowball',     name: 'Lowball',        desc: 'Score a hand where every card is 7 or lower.' },
    { id: 'bookends',    name: 'Bookends',       desc: 'Score a 2 and an Ace in the same hand.' },
    { id: 'staircase',   name: 'Staircase',      desc: 'Score four ranks in a row without a Straight.' },
    { id: 'monochrome',  name: 'Monochrome',     desc: 'Score four cards of one colour, no Flush.' },
    { id: 'spicyfeed',   name: 'Spicy Feed',     desc: 'Discard three face cards at the dealer.' },
    { id: 'sweetfeed',   name: 'Sweet Feed',     desc: 'Discard only low cards and heal.' },
    { id: 'ironwall',    name: 'Iron Wall',      desc: 'Guard with four or five cards at once.' },
  ];

  // ---- Combo rules: 104 named combos, every one with a real trigger
  // and effect in engine.js / main.js. Categories: pattern, suit and
  // rank combos ride on the scoring cards (F.COMBOS, priced in chips /
  // mult / side effects), then feed, guard, chain, charm-synergy,
  // dealer-counter and system combos below. The Playbook prints all
  // of them; F.comboTotal() is the honest literal count.
  F.COMBOS = [
    { key: 'royalcourt',  name: 'Royal Court',  cat: 'pattern', mult: 2, desc: 'Jack, Queen and King all score.' },
    { key: 'lowball',     name: 'Lowball',      cat: 'pattern', mult: 2, desc: 'Every scoring card is 7 or lower (3+ cards).' },
    { key: 'eventable',   name: 'Even Table',   cat: 'pattern', mult: 1, desc: 'Every scoring rank is even (3+ cards).' },
    { key: 'oddtable',    name: 'Odd Table',    cat: 'pattern', mult: 1, desc: 'Every scoring rank is odd (3+ cards).' },
    { key: 'primeranks',  name: 'Prime Ranks',  cat: 'pattern', mult: 1, desc: 'Every scoring rank is prime: 2, 3, 5, 7, J, K.' },
    { key: 'bookends',    name: 'Bookends',     cat: 'pattern', mult: 2, desc: 'A 2 and an Ace both score.' },
    { key: 'cleanplate',  name: 'Clean Plate',  cat: 'pattern', mult: 1, desc: 'Play five cards and all five score.' },
    { key: 'staircase',   name: 'Staircase',    cat: 'pattern', mult: 1, desc: 'Four ranks in a row score, on top of Sequence.' },
    { key: 'secondsuit',  name: 'Second Suit',  cat: 'pattern', mult: 1, desc: 'Scoring cards use exactly two suits (4+ cards).' },
    { key: 'monochrome',  name: 'Monochrome',   cat: 'pattern', mult: 1, desc: 'Four scoring cards, all red or all black, no Flush.' },
    { key: 'highsociety', name: 'High Society', cat: 'pattern', mult: 1, desc: 'Every scoring card is 10 or higher (3+ cards).' },
    { key: 'underdog',    name: 'Underdog',     cat: 'pattern', mult: 3, desc: 'A lone High Card of 8 or lower still bites.' },
    { key: 'twinpeaks',   name: 'Twin Peaks',   cat: 'pattern', chips: 4, desc: 'Two Pair, both pairs 10 or higher: +4 chips.' },
    { key: 'doubletrouble', name: 'Double Trouble', cat: 'pattern', gold: 1, desc: 'Two Pair with a face-card kicker played: gain 1 gold.' },
    { key: 'tripwire',    name: 'Tripwire',     cat: 'pattern', intentCut: 1, desc: 'Three of a Kind, rank 6 or lower: intent -1.' },
    { key: 'fullpantry',  name: 'Full Pantry',  cat: 'pattern', heal: 1, desc: 'A Full House feeds you too: heal 1.' },
    { key: 'fourcorners', name: 'Four Corners', cat: 'pattern', gold: 3, desc: 'Four of a Kind: gain 3 gold.' },
    { key: 'wheelhouse',  name: 'Wheelhouse',   cat: 'pattern', mult: 1, desc: 'The wheel Straight A-2-3-4-5 rolls uphill.' },
    { key: 'broadway',    name: 'Broadway',     cat: 'pattern', gold: 2, desc: 'The top Straight 10-J-Q-K-A: gain 2 gold.' },
    { key: 'nearmiss',    name: 'Near Miss',    cat: 'pattern', chips: 3, desc: 'Four played cards share a suit but no Flush: +3 chips.' },
    { key: 'openender',   name: 'Open Ender',   cat: 'pattern', refund: 1, desc: 'Four ranks in a row played, no Straight: refund a discard.' },
    { key: 'soloartist',  name: 'Solo Artist',  cat: 'pattern', chips: 5, desc: 'Play one lone Queen, King or Ace: +5 chips.' },
    { key: 'duo',         name: 'Duo',          cat: 'pattern', chips: 3, desc: 'Play exactly two cards, a Pair: +3 chips.' },
    { key: 'trio',        name: 'Trio',         cat: 'pattern', intentCut: 1, desc: 'Play exactly three cards, Three of a Kind: intent -1.' },
    { key: 'heartfelt',   name: 'Heartfelt',    cat: 'suit', chips: 3, desc: 'Three or more Hearts score: +3 chips.' },
    { key: 'spadework',   name: 'Spadework',    cat: 'suit', chips: 3, desc: 'Three or more Spades score: +3 chips.' },
    { key: 'diamonddust', name: 'Diamond Dust', cat: 'suit', gold: 2, desc: 'Three or more Diamonds score: gain 2 gold.' },
    { key: 'clubsandwich', name: 'Club Sandwich', cat: 'suit', gold: 1, desc: 'Three or more Clubs score: gain 1 gold.' },
    { key: 'redcarpet',   name: 'Red Carpet',   cat: 'suit', chips: 3, desc: 'Red majority scores with a red face card: +3 chips.' },
    { key: 'blacktie',    name: 'Black Tie',    cat: 'suit', chips: 3, desc: 'Black majority scores with a black face card: +3 chips.' },
    { key: 'luckyseven',  name: 'Lucky Seven',  cat: 'rank', chips: 3, desc: 'A 7 scores: +3 chips.' },
    { key: 'eightball',   name: 'Eight Ball',   cat: 'rank', chips: 3, desc: 'A Pair or better with an 8 scoring: +3 chips.' },
    { key: 'nineswild',   name: 'Nines Wild',   cat: 'rank', chips: 3, desc: 'A 9 scores among 3+ scoring cards: +3 chips.' },
    { key: 'tenpin',      name: 'Tenpin',       cat: 'rank', gold: 2, desc: 'A Pair of 10s scores: gain 2 gold.' },
    { key: 'acehighclub', name: 'Ace High Club', cat: 'rank', chips: 4, desc: 'An Ace and a face card both score: +4 chips.' },
    { key: 'deucejuice',  name: 'Deuce Juice',  cat: 'rank', chips: 3, desc: 'A 2 scores in a Pair or better: +3 chips.' },
  ];
  F.comboByKey = function (key) {
    for (var i = 0; i < F.COMBOS.length; i++) if (F.COMBOS[i].key === key) return F.COMBOS[i];
    return null;
  };
  // Feed combos: what your discard pile does to the dealer (and you).
  F.FEED_COMBOS = [
    { key: 'poison',  name: 'Poisoned Feed', desc: 'Discard 3+ of one suit: intent -2.' },
    { key: 'matched', name: 'Matched Feed',  desc: 'Discard a pair of ranks: heal 2.' },
    { key: 'cursed',  name: 'Cursed Feed',   desc: 'Discard the Cursed Crumb: intent -4, heal 2.' },
    { key: 'spicy',   name: 'Spicy Feed',    desc: 'Discard 3+ face cards: intent -3.' },
    { key: 'sweet',   name: 'Sweet Feed',    desc: 'Discard 3+ cards, all 5 or lower: heal 3.' },
    { key: 'royal',   name: 'Royal Feed',    desc: 'Discard an Ace and a King: gain 4 gold.' },
    { key: 'ladder',  name: 'Ladder Feed',   desc: 'Discard 3+ ranks in a row: your Chain survives.' },
    { key: 'bittergreens', name: 'Bitter Greens', desc: 'Discard 3+ Clubs: intent -2 more.' },
    { key: 'diamonddump',  name: 'Diamond Dump',  desc: 'Discard 3+ Diamonds: gain 3 gold.' },
    { key: 'faceplant',    name: 'Faceplant',     desc: 'Discard exactly two face cards: intent -2.' },
    { key: 'lowrent',      name: 'Low Rent',      desc: 'Discard two cards, both 4 or lower: heal 2.' },
    { key: 'highrent',     name: 'High Rent',     desc: 'Discard two cards, both Queen or higher: gain 3 gold.' },
    { key: 'pairofshoes',  name: 'Pair of Shoes', desc: 'Discard two pairs at once: heal 3, gain 1 gold.' },
    { key: 'rainbowfeed',  name: 'Rainbow Feed',  desc: 'Discard all four suits: refund a discard.' },
    { key: 'monofeed',     name: 'Mono Feed',     desc: 'Discard 4+ of one suit: intent -4 more.' },
    { key: 'stalecrust',   name: 'Stale Crust',   desc: 'Discard the Cursed Crumb with two low cards: heal 3 more.' },
    { key: 'jokersjoke',   name: "Joker's Joke",  desc: 'Discard The Stray himself: intent -3, gain 5 gold.' },
  ];
  // Guard combos: blocking with intent, not just cards.
  F.GUARD_COMBOS = [
    { key: 'perfect',   name: 'Perfect Guard', desc: 'Block the intent almost exactly: heal, steal a stash card back.' },
    { key: 'ironwall',  name: 'Iron Wall',     desc: 'Guard with 4-5 cards: block +5 more.' },
    { key: 'feather',   name: 'Feather Guard', desc: 'Perfect Guard with 2 cards or fewer: heal +2 more.' },
    { key: 'overguard', name: 'Overguard',     desc: 'Block beats intent by 10+: gain 3 gold.' },
    { key: 'paddedwall',  name: 'Padded Wall',  desc: 'Guard with exactly three cards: block +3.' },
    { key: 'twinshields', name: 'Twin Shields', desc: 'Guard with a Pair: block +4.' },
    { key: 'faceguard',   name: 'Face Guard',   desc: 'Guard with two or more face cards: block +4.' },
    { key: 'lowwall',     name: 'Low Wall',     desc: 'Guard with 3+ cards, all 6 or lower: heal 2.' },
    { key: 'highwall',    name: 'High Wall',    desc: 'Guard with an Ace: block +3.' },
    { key: 'rainbowguard', name: 'Rainbow Guard', desc: 'Guard with all four suits: gain 2 gold.' },
    { key: 'monoguard',   name: 'Mono Guard',   desc: 'Guard with 3+ of one suit: block +5.' },
    { key: 'laststand',   name: 'Last Stand',   desc: 'Guard at 20 HP or less: heal 3.' },
  ];
  // Chain combos: your streak and the state of the duel, priced in.
  F.CHAIN_COMBOS = [
    { key: 'tierleap',    name: 'Tier Leap',    mult: 1, desc: 'Jump two hand tiers above your last play: +1 Mult.' },
    { key: 'steadyclimb', name: 'Steady Climb', chips: 4, desc: 'Chain 2+ and a higher tier than last play: +4 chips.' },
    { key: 'echoplay',    name: 'Echo Play',    gold: 1, desc: 'Play the same hand type twice in a row: gain 1 gold.' },
    { key: 'coldopen',    name: 'Cold Open',    gold: 2, desc: 'First play of the duel is a Straight or better: gain 2 gold.' },
    { key: 'comeback',    name: 'Comeback Plate', heal: 1, desc: 'At a quarter HP or less, play a Pair or better: heal 1.' },
    { key: 'finishing',   name: 'Finishing Touch', gold: 2, desc: 'A chained play (Chain 1+) lands the killing blow: gain 2 gold.' },
  ];
  // Charm-synergy combos: named pairs that light up together.
  F.SYNERGY_COMBOS = [
    { key: 'clockwork',  name: 'Clockwork Waltz', mult: 1, desc: 'Metronome + Hot Streak: Chain 2+ gives +1 more Mult.' },
    { key: 'velvetbanquet', name: 'Velvet Banquet', chips: 6, desc: "Velvet Glove + Courtier's Fan: Royal Court / High Society +6 chips." },
    { key: 'soupkitchen', name: 'Soup Kitchen',   heal: 2, desc: 'Soup Spoon + Broth Ladle: Lowball heals 2.' },
    { key: 'ironapron',   name: 'Iron Apron',     desc: 'Padded Apron + Thick Cushion + Iron Plate: guard block +4.' },
    { key: 'pepperglaze', name: 'Pepper Glaze',   desc: 'Bitter Herbs + Pepper Mill: Poisoned / Spicy Feed cuts 2 more.' },
    { key: 'napkinring',  name: 'Napkin Ring',    desc: 'Matched Napkin + Honey Jar: Matched / Sweet Feed heals 2 more.' },
  ];
  // Dealer-counter combos: one named answer per dealer.
  F.COUNTER_COMBOS = [
    { key: 'mousetrap',  name: 'Mouse Trap',      gold: 1, dealer: 'pip',     desc: 'Vs Pip: a Pair of Hearts scores, gain 1 gold.' },
    { key: 'nightsong',  name: 'Night Song',      chips: 4, dealer: 'vesper',  desc: 'Vs Vesper: three Spades score, +4 chips.' },
    { key: 'owleyes',    name: 'Owl Eyes',        gold: 2, dealer: 'opal',    desc: 'Vs Opal: exactly two suits score, gain 2 gold.' },
    { key: 'sugartax',   name: 'Sugar Tax',       heal: 1, dealer: 'miette',  desc: 'Vs Miette: a Lowball scores, heal 1 (untaxed).' },
    { key: 'jackalsluck', name: "Jackal's Luck",  intentCut: 1, dealer: 'jinx',    desc: 'Vs Jinx: an Odd Table scores, intent -1.' },
    { key: 'ravenseye',  name: "Raven's Eye",     gold: 2, dealer: 'rook',    desc: 'Vs Rook: a Pair of Hearts scores, gain 2 gold.' },
    { key: 'confessionbooth', name: 'Confession Booth', heal: 1, dealer: 'sable', desc: 'Vs Sable: a Straight or better scores, heal 1.' },
    { key: 'audittrail', name: 'Audit Trail',     gold: 3, dealer: 'ledger',  desc: 'Vs Ledger: High Society scores, gain 3 gold.' },
    { key: 'boneyard',   name: 'Bone Yard',       intentCut: 1, dealer: 'marrow',  desc: 'Vs Marrow: Chain 2+ play, intent -1 (he mirrors less).' },
    { key: 'thornless',  name: 'Thornless',       chips: 4, dealer: 'bramble', desc: 'Vs Bramble: a Pair or better in 3 cards or fewer, +4 chips.' },
    { key: 'cleanbooks', name: 'Clean Books',     gold: 3, dealer: 'auditor', desc: 'Vs the Auditor: a Clean Plate scores, gain 3 gold.' },
    { key: 'houserules', name: 'House Rules',     mult: 1, dealer: 'house',   desc: 'Vs THE HOUSE: a weakness hit gives +1 Mult.' },
  ];
  // System combos: the original fifteen, now listed by name.
  F.SYSTEM_COMBOS = [
    { key: 'chain',     name: 'Combo Chain',   desc: 'Match or beat your last hand tier: +1 Mult per step, cap +3.' },
    { key: 'suitsync',  name: 'Suit Sync',     desc: 'Three scoring cards of one suit (below Flush): +1 Mult.' },
    { key: 'rainbow',   name: 'Rainbow',       desc: 'Five scoring cards covering all four suits: +2 Mult.' },
    { key: 'sequence',  name: 'Sequence',      desc: 'Three scoring ranks in a row, no Straight: +1 Mult.' },
    { key: 'mirror',    name: 'Mirror Hand',   desc: 'Same hand tier as your last play: damage +15%.' },
    { key: 'weakness',  name: 'Weakness Hit',  desc: 'Majority of scoring cards are his weak suit: damage +25%.' },
    { key: 'feast',     name: 'FULL FEAST',    desc: 'Play at full Chain: damage x1.4, Chain resets.' },
    { key: 'foil',      name: 'Foil Cards',    desc: 'A foil card scores +2 chips (5% of your deck is foil).' },
    { key: 'stray',     name: 'The Stray',     desc: 'The wild Joker copies your best rank and majority suit.' },
    { key: 'crumb',     name: 'Cursed Crumb',  desc: 'Play or guard it: -3 HP. Feed it: intent -4, heal 2.' },
    { key: 'hunger',    name: 'Hunger',        desc: 'Guarding makes him hungrier: intent +2 until you play.' },
    { key: 'stealback', name: 'Steal-Back',    desc: 'Perfect Guard steals a card back from his stash.' },
    { key: 'setchain',  name: 'Chain Set Bonus', desc: 'Three chain charms: Sync / Rainbow / Sequence +1 Mult.' },
    { key: 'setguard',  name: 'Guard Set Bonus', desc: 'Three guard charms: Perfect Guard heals +2 more.' },
    { key: 'setfeed',   name: 'Feed Set Bonus',  desc: 'Three feed charms: +1 discard every duel.' },
  ];
  // The honest literal combo count, straight from the tables.
  F.comboTotal = function () {
    return F.COMBOS.length + F.FEED_COMBOS.length + F.GUARD_COMBOS.length +
      F.CHAIN_COMBOS.length + F.SYNERGY_COMBOS.length +
      F.COUNTER_COMBOS.length + F.SYSTEM_COMBOS.length;
  };
  F.comboByKeyAny = function (key) {
    var tables = [F.COMBOS, F.FEED_COMBOS, F.GUARD_COMBOS, F.CHAIN_COMBOS,
      F.SYNERGY_COMBOS, F.COUNTER_COMBOS, F.SYSTEM_COMBOS];
    for (var t = 0; t < tables.length; t++)
      for (var i = 0; i < tables[t].length; i++)
        if (tables[t][i].key === key) return tables[t][i];
    return null;
  };
  // Counter-gimmicks: how late dealers answer your favourite tricks.
  F.GIMMICKS = [
    { key: 'suitlock',  name: 'Suit Lock',    desc: 'Opal halves your most-played suit.' },
    { key: 'thief',     name: 'Discard Thief',desc: 'Rook steals your first discard into his hand.' },
    { key: 'mirror',    name: 'Mirror Chain', desc: 'Marrow adds your Chain to his intent.' },
    { key: 'audit',     name: 'Gold Tithe',   desc: 'The Auditor taxes 10 gold, then rotates weakness.' },
    { key: 'crumbtax',  name: 'Crumb Tax',    desc: 'Madame Miette halves every feed heal.' },
    { key: 'luck',      name: 'Lucky Third',  desc: 'Jinx strikes +3 harder every third turn.' },
    { key: 'confess',   name: 'Confession',   desc: 'Sister Sable: guarding doubles her Hunger.' },
    { key: 'interest',  name: 'Interest Tax', desc: 'Mother Ledger: holding 20+ gold, intent +2.' },
    { key: 'thorns',    name: 'Thorns',       desc: 'Baron Bramble pricks you for 2 when you play five cards.' },
    { key: 'houseedge', name: 'House Edge',   desc: 'THE HOUSE halves your weakness bonus.' },
  ];

  // ---- Table skins: material identity, not just a colour swap. ----
  // felt: base colour, nap: texture style, rail: rim material, lamp: light tint.
  F.SKINS = [
    { id: 'emerald', name: 'Emerald Velvet', price: 0,    material: 'velvet',
      desc: 'Deep green velvet nap, brass inlay. The classic seat.',
      felt: '#14532d', feltDark: '#0b3520', nap: 'velvet', rail: '#5a3a1e',
      railMetal: 0.25, railRough: 0.55, trim: '#c9a44a', lamp: '#ffd9a0',
      bg: '#07130c', accent: '#e8c85c', back: '#14532d', backInk: '#e8c85c' },
    { id: 'noir',    name: 'Noir Leather',   price: 300,  material: 'leather',
      desc: 'Black pebbled leather, silver studs, cold light.',
      felt: '#232326', feltDark: '#131316', nap: 'pebble', rail: '#2c2c30',
      railMetal: 0.6, railRough: 0.4, trim: '#c0c4cc', lamp: '#cfe0ff',
      bg: '#0a0a0c', accent: '#d7dce6', back: '#1b1b1f', backInk: '#d7dce6' },
    { id: 'bordeaux',name: 'Bordeaux Suede', price: 450,  material: 'suede',
      desc: 'Wine suede, brushed copper rail, warm lamps.',
      felt: '#5c1a24', feltDark: '#3d1018', nap: 'suede', rail: '#6e3a26',
      railMetal: 0.7, railRough: 0.38, trim: '#d88a5c', lamp: '#ffc9a0',
      bg: '#160709', accent: '#e8a87c', back: '#4a1420', backInk: '#e8b07c' },
    { id: 'ivory',   name: 'Ivory Pearl',    price: 600,  material: 'pearl',
      desc: 'Pearl-sheen ivory, rose quartz trim, soft glow.',
      felt: '#e8e0d0', feltDark: '#cfc2ab', nap: 'pearl', rail: '#b08a7a',
      railMetal: 0.35, railRough: 0.3, trim: '#d89a8a', lamp: '#fff0e0',
      bg: '#1a1512', accent: '#e8b09a', back: '#efe6d4', backInk: '#a86a4a' },
    { id: 'sapphire',name: 'Sapphire Silk',  price: 750,  material: 'silk',
      desc: 'Sapphire silk sheen, platinum rail, night light.',
      felt: '#16305e', feltDark: '#0d1f40', nap: 'silk', rail: '#3a4250',
      railMetal: 0.85, railRough: 0.28, trim: '#c8d4e8', lamp: '#bcd4ff',
      bg: '#050a18', accent: '#a8c4f0', back: '#12284e', backInk: '#c8d8f4' },
    { id: 'marble',  name: 'Marble Salon',   price: 900,  material: 'marble',
      desc: 'Veined white marble, brass seams. A salon, not a table.',
      felt: '#e6e2da', feltDark: '#c9c2b4', nap: 'marble', rail: '#8a6a3a',
      railMetal: 0.8, railRough: 0.32, trim: '#c9a44a', lamp: '#fff2dc',
      bg: '#14120e', accent: '#e8c85c', back: '#ece8e0', backInk: '#8a6a3a' },
    { id: 'walnut',  name: 'Walnut and Pearl', price: 1050, material: 'walnut',
      desc: 'Walnut grain with mother-of-pearl dots inlaid.',
      felt: '#4a2e1a', feltDark: '#33200f', nap: 'walnut', rail: '#2e1c0e',
      railMetal: 0.15, railRough: 0.5, trim: '#e8dcc8', lamp: '#ffd9a8',
      bg: '#100a05', accent: '#ecd9b8', back: '#3d2716', backInk: '#ecd9b8' },
    { id: 'carbon',  name: 'Carbon Neon',    price: 1200, material: 'carbon',
      desc: 'Carbon twill weave, thin neon edge. Future felt.',
      felt: '#17181c', feltDark: '#0d0e11', nap: 'carbon', rail: '#101114',
      railMetal: 0.5, railRough: 0.35, trim: '#3fe8d8', lamp: '#b8fff4',
      bg: '#04070a', accent: '#3fe8d8', back: '#121318', backInk: '#3fe8d8' },
  ];
  F.skinById = function (id) {
    for (var i = 0; i < F.SKINS.length; i++) if (F.SKINS[i].id === id) return F.SKINS[i];
    return F.SKINS[0];
  };

  // ---- Card surfaces + fantasy themes (face, back and 3D edge follow). ----
  F.SURFACES = [
    { id: 'linen',   name: 'Linen',          price: 0,   theme: null,
      desc: 'Classic linen finish, foil frame. Owned from the start.' },
    { id: 'pearl',   name: 'Pearl Shimmer',  price: 280, theme: 'pearl',
      desc: 'Soft pearl shimmer over the whole card.' },
    { id: 'diamond', name: 'Embossed Diamond', price: 380, theme: 'diamond',
      desc: 'Raised diamond pattern you can almost feel.' },
    { id: 'matte',   name: 'Matte Black',    price: 420, theme: 'matte',
      desc: 'Black matte face, pale ink. Ranks stay readable.' },
    { id: 'holo',    name: 'Holo Prism',     price: 560, theme: 'holo',
      desc: 'A thin holographic sweep across the card.' },
    { id: 'candy',   name: 'Candy Shop',     price: 460, theme: 'candy',
      desc: 'Candy stripes and sprinkles, sweet and loud.' },
    { id: 'sakura',  name: 'Sakura Petal',   price: 520, theme: 'sakura',
      desc: 'Blush paper, drifting cherry petals.' },
    { id: 'ice',     name: 'Ice Crystal',    price: 580, theme: 'ice',
      desc: 'Faceted ice crystal, frosted edges.' },
    { id: 'lava',    name: 'Lava Stone',     price: 640, theme: 'lava',
      desc: 'Black stone cracked with glowing lava.' },
    { id: 'galaxy',  name: 'Galaxy Nebula',  price: 720, theme: 'galaxy',
      desc: 'Nebula clouds and star dust, violet edge.' },
    { id: 'dragon',  name: 'Dragon Scale',   price: 780, theme: 'dragon',
      desc: 'Overlapping emerald scales, mint edge glow.' },
  ];
  F.surfaceById = function (id) {
    for (var i = 0; i < F.SURFACES.length; i++) if (F.SURFACES[i].id === id) return F.SURFACES[i];
    return F.SURFACES[0];
  };

  // ---- Card accessories (drawn on back large, face small). ----
  F.CARD_ACC = [
    { id: 'none',    name: 'No accessory',   price: 0,   desc: 'Bare cards, nothing pinned on.' },
    { id: 'wax',     name: 'Wax Seal',       price: 220, desc: 'A deep red wax seal stamped F.' },
    { id: 'ribbon',  name: 'Ribbon Band',    price: 260, desc: 'A silk ribbon tied round the card.' },
    { id: 'corners', name: 'Metal Corner Guards', price: 340, desc: 'Brass guards on every corner.' },
    { id: 'gem',     name: 'Gem Studs',      price: 480, desc: 'Cut gems studded along the frame.' },
    { id: 'chain',   name: 'Chain Charm',    price: 520, desc: 'A fine chain with a tiny charm.' },
  ];
  // ---- Table accessories (real 3D props, one equipped). ----
  F.TABLE_ACC = [
    { id: 'none',  name: 'No table prop', price: 0,   desc: 'Just the table, clean.' },
    { id: 'tray',  name: 'Chip Tray',     price: 300, desc: 'A wooden tray stacked with chips.' },
    { id: 'bell',  name: 'Dealer Bell',   price: 360, desc: 'Ring it when the dealer eats.' },
    { id: 'shoe',  name: 'Card Shoe',     price: 400, desc: 'A casino dealing shoe, brass trimmed.' },
    { id: 'lamp',  name: 'Candle Lamp',   price: 440, desc: 'A candle lamp with a living flame.' },
  ];
  // ---- Chibi corner buddies (3D, perch top-right of your cards). ----
  F.BUDDIES = [
    { id: 'none',   name: 'No buddy',      price: 0,   desc: 'Cards fly solo.' },
    { id: 'cat',    name: 'Corner Cat',    price: 420, desc: 'A chubby cream cat with toe beans.' },
    { id: 'dog',    name: 'Corner Dog',    price: 420, desc: 'Floppy ears, eye patch, happy tongue.' },
    { id: 'bunny',  name: 'Corner Bunny',  price: 380, desc: 'Long ears, pink bow, tiny tooth.' },
    { id: 'tophat', name: 'Mini Top Hat',  price: 320, desc: 'A plum top hat with a cute face.' },
    { id: 'crown',  name: 'Tiny Crown',    price: 480, desc: 'A round golden crown on velvet.' },
    { id: 'halo',   name: 'Little Halo',   price: 520, desc: 'A sleepy cloud with wings and a halo.' },
  ];
  F.BACKS = [
    { id: 'classic',  name: 'Classic Lattice', price: 0,   desc: 'Gold lattice and the F medallion.' },
    { id: 'rosette',  name: 'Rosette',         price: 200, desc: 'A guilloche rosette blooms on the back.' },
    { id: 'monogram', name: 'Monogram',        price: 350, desc: 'Your F monogram, engraved large.' },
  ];
  F.CHIPSETS = [
    { id: 'classic',  name: 'Casino Classic', price: 0,   desc: 'Red, green, blue and black clay chips.',
      colors: ['#c0392b', '#1e8449', '#2471a3', '#1b1b1b', '#7d3c98'] },
    { id: 'pearl',    name: 'Pearl Chips',    price: 250, desc: 'Pearl white chips with pastel edges.',
      colors: ['#f4ead8', '#f2c9d8', '#bfe3dd', '#c9d6f2', '#e8d8a8'] },
    { id: 'obsidian', name: 'Obsidian Chips', price: 400, desc: 'Black glass chips, neon edge marks.',
      colors: ['#14141a', '#1a1a22', '#101820', '#1c1420', '#0e1a16'] },
  ];
  F.FRAMES = [
    { id: 'none',    name: 'No frame',      price: 0,   desc: 'Plain portrait ring.' },
    { id: 'gold',    name: 'Gold Frame',    price: 200, desc: 'A heavy gold portrait frame.' },
    { id: 'emerald', name: 'Emerald Frame', price: 350, desc: 'Emerald-set portrait frame.' },
  ];
  F.TOKENS = [
    { id: 'discard-token', name: 'Discard Token', price: 80,
      desc: 'Next run starts with +1 discard every duel. Used up when the run starts.' },
    { id: 'revive-token',  name: 'Revive Token',  price: 150,
      desc: 'Fall in a duel and rise again at 30 HP, once. Not in Puzzle Duel.' },
    { id: 'charm-pack',    name: 'Charm Starter Pack', price: 500,
      desc: 'Next run starts with a random charm already in your pocket.' },
  ];
  F.BUNDLES = [
    { id: 'salon', name: 'Salon Bundle', price: 650,
      desc: 'Bordeaux Suede + Rosette back + Gold Frame. Saves 200.',
      grants: ['skin:bordeaux', 'back:rosette', 'frame:gold'] },
    { id: 'highroller', name: 'High Roller Bundle', price: 1200,
      desc: 'Sapphire Silk + Monogram back + Obsidian chips + Emerald Frame. Saves 650.',
      grants: ['skin:sapphire', 'back:monogram', 'chips:obsidian', 'frame:emerald'] },
  ];

  // One flat catalog for the shop: every entry must really buy + equip.
  F.SHOP_TABS = [
    { id: 'skins',   name: 'Table skins' },
    { id: 'surface', name: 'Card surface' },
    { id: 'buddy',   name: 'Card buddy' },
    { id: 'acc',     name: 'Accessories' },
    { id: 'extras',  name: 'Backs, chips, frames' },
    { id: 'tokens',  name: 'Tokens' },
    { id: 'bundles', name: 'Bundles' },
    { id: 'wishlist',name: 'Wishlist' },
  ];
  F.catalog = function () {
    var out = [];
    function add(tab, slot, list) {
      list.forEach(function (it) {
        out.push({ key: slot + ':' + it.id, tab: tab, slot: slot, id: it.id,
                   name: it.name, price: it.price, desc: it.desc, item: it });
      });
    }
    add('skins', 'skin', F.SKINS);
    add('surface', 'surface', F.SURFACES);
    add('buddy', 'buddy', F.BUDDIES);
    add('acc', 'acc', F.CARD_ACC);
    add('acc', 'tacc', F.TABLE_ACC);
    add('extras', 'back', F.BACKS);
    add('extras', 'chips', F.CHIPSETS);
    add('extras', 'frame', F.FRAMES);
    F.TOKENS.forEach(function (it) {
      out.push({ key: 'token:' + it.id, tab: 'tokens', slot: 'token', id: it.id,
                 name: it.name, price: it.price, desc: it.desc, item: it });
    });
    F.BUNDLES.forEach(function (it) {
      out.push({ key: 'bundle:' + it.id, tab: 'bundles', slot: 'bundle', id: it.id,
                 name: it.name, price: it.price, desc: it.desc, item: it });
    });
    return out;
  };

  F.MODES = [
    { id: 'ladder',  name: 'The Ladder',  desc: 'Twelve dealers, one sitting. Beat THE HOUSE.' },
    { id: 'endless', name: 'Endless',     desc: 'The ladder loops. Dealers grow +25% HP each loop.' },
    { id: 'bossrush',name: 'Boss Rush',   desc: 'Only the four gimmick dealers. Short and rude.' },
    { id: 'puzzle',  name: 'Puzzle Duel', desc: 'The Auditor, phase 2. Win in 4 turns or fall.' },
    { id: 'gauntlet',name: 'Gauntlet',    desc: 'No healing between duels. Coins pay double.' },
  ];

  // Table talk: intro + event reactions, one line each.
  F.TAUNTS = {
    feed:    ['Ooh, leftovers. My favourite.', 'You throw, I grow.', 'Waste not, want not.'],
    poison:  ['Ugh. That tasted bitter.', 'Poisoned crumbs? Rude.', 'My stomach turns...'],
    perfect: ['Blocked. Perfectly. Hmph.', 'Not a crumb wasted on you.'],
    chain:   ['That chain is getting loud.', 'Again? Again?!'],
    feast:   ['A FULL FEAST. On me?!', 'That was not a hand, that was a banquet.'],
    lowhp:   ['I am still hungry...', 'You would not starve a dealer, would you?'],
    cursed:  ['The crumb! You fed me the crumb!', 'Cursed and delicious.'],
    thief:   ['Snatched. Thank you kindly.'],
    phase2:  ['The audit deepens. Weakness rotates now.'],
    guard:   ['Hiding behind cards again?', 'Guard all you like. Hunger grows.'],
    spicy:   ['Too much pepper. Too much pepper!', 'My tongue is on fire.'],
    sweet:   ['Sweet crumbs. You keep the good part, I see.'],
    royalfeed:['An Ace AND a King? Generous. Suspicious.'],
    ladder:  ['You threw away a staircase. Bold.'],
    win:     ['Fine. Take your seat money and go.'],
  };

  F.TUNE = {
    playerHp: 80, healBetween: 19, handSize: 8, playMax: 5,
    discardsPerDuel: 3, dealerHand: 5,
    playerDamageDiv: 10, dealerDamageDiv: 13,
    goldCap: 6, shopHeal: 40, shopDiscard: 35, shopSmith: 28, shopReroll: 12,
    wagerStake: 10, wagerPay: 20, wagerTurns: 4,
    sculptCost: 15, tipCost: 8, loanGold: 20, loanRepay: 26,
    bribeCost: 22, trainCost: 30,
    coinDuelWin: 25, coinRunWin: 150, coinDaily: 50, coinAchievement: 30,
    startCoins: 200,
  };
})(window.FTD);

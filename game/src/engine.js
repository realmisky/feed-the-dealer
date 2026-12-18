// FEED THE DEALER - pure rules engine. No DOM, no Three.js: seeded RNG,
// deck building, poker evaluation and the full scoring pipeline
// (base hand -> scoring card chips -> combo mult -> weakness -> finisher).
// The same file is loaded by the balance simulator in Node.
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  // mulberry32: small, fast, deterministic. Each deck owns its RNG stream.
  F.makeRng = function (seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  F.hashSeed = function (str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  F.shuffle = function (arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };

  var nextCardId = 1;
  F.makeCard = function (rank, suit, extra) {
    var c = { id: nextCardId++, rank: rank, suit: suit,
              foil: false, cursed: false, joker: false, signature: false, bonus: 0 };
    if (extra) for (var k in extra) c[k] = extra[k];
    return c;
  };
  // Player deck: 52 + The Stray (wild joker) + one Cursed Crumb (low card).
  // Foil: each card has a 5% chance to be foil (+2 chips when scoring).
  F.buildPlayerDeck = function (rng, opts) {
    opts = opts || {};
    var deck = [];
    F.SUITS.forEach(function (suit) {
      for (var r = 2; r <= 14; r++) {
        deck.push(F.makeCard(r, suit, { foil: rng() < 0.05 }));
      }
    });
    deck.push(F.makeCard(14, 'hearts', { joker: true, name: 'The Stray' }));
    var crumbRank = 2 + Math.floor(rng() * 3); // 2..4
    var crumbSuit = F.SUITS[Math.floor(rng() * 4)];
    deck.push(F.makeCard(crumbRank, crumbSuit, { cursed: true, name: 'Cursed Crumb' }));
    if (opts.sculptRemoved) {
      deck = deck.filter(function (c) { return !opts.sculptRemoved[c.rank + c.suit]; });
    }
    if (opts.extraCards) deck = deck.concat(opts.extraCards);
    return F.shuffle(deck, rng);
  };
  F.buildDealerDeck = function (rng) {
    var deck = [];
    F.SUITS.forEach(function (suit) {
      for (var r = 2; r <= 14; r++) deck.push(F.makeCard(r, suit));
    });
    return F.shuffle(deck, rng);
  };

  // Resolve The Stray: copies the highest rank played with it and the
  // majority suit; alone it is the Ace of Hearts. Chip value stays flat 5.
  function resolveJoker(cards) {
    var joker = null, others = [];
    cards.forEach(function (c) { if (c.joker) joker = c; else others.push(c); });
    if (!joker) return cards;
    if (!others.length) {
      return [F.makeCard(14, 'hearts', { joker: true, id: joker.id })];
    }
    var topRank = Math.max.apply(null, others.map(function (c) { return c.rank; }));
    var suitCount = {};
    others.forEach(function (c) { suitCount[c.suit] = (suitCount[c.suit] || 0) + 1; });
    var bestSuit = others[0].suit, bestN = 0;
    for (var s in suitCount) if (suitCount[s] > bestN) { bestN = suitCount[s]; bestSuit = s; }
    var resolved = F.makeCard(topRank, bestSuit, { joker: true, id: joker.id, foil: joker.foil });
    return others.concat([resolved]);
  }

  // Evaluate 1-5 cards: returns hand def + which cards score.
  F.evaluate = function (input) {
    if (!input.length) {
      return { def: F.HANDS[0], scoring: [], cards: [] };
    }
    var cards = resolveJoker(input.slice());
    var byRank = {};
    cards.forEach(function (c) { (byRank[c.rank] = byRank[c.rank] || []).push(c); });
    var groups = Object.keys(byRank).map(function (r) {
      return { rank: +r, cards: byRank[r] };
    }).sort(function (a, b) {
      return b.cards.length - a.cards.length || b.rank - a.rank;
    });
    var isFlush = cards.length === 5 &&
      cards.every(function (c) { return c.suit === cards[0].suit; });
    var ranks = cards.map(function (c) { return c.rank; }).sort(function (a, b) { return a - b; });
    var isStraight = false;
    if (cards.length === 5 && groups.length === 5) {
      isStraight = (ranks[4] - ranks[0] === 4) ||
        (ranks.join(',') === '2,3,4,5,14'); // wheel
    }
    function hand(key, scoring) {
      var def = null;
      F.HANDS.forEach(function (h) { if (h.key === key) def = h; });
      return { def: def, scoring: scoring, cards: cards };
    }
    if (isStraight && isFlush) return hand('sflush', cards);
    if (groups[0].cards.length === 4) return hand('four', groups[0].cards);
    if (groups[0].cards.length === 3 && groups[1] && groups[1].cards.length === 2)
      return hand('full', cards);
    if (isFlush) return hand('flush', cards);
    if (isStraight) return hand('straight', cards);
    if (groups[0].cards.length === 3) return hand('three', groups[0].cards);
    if (groups[0].cards.length === 2 && groups[1] && groups[1].cards.length === 2)
      return hand('twopair', groups[0].cards.concat(groups[1].cards));
    if (groups[0].cards.length === 2) return hand('pair', groups[0].cards);
    var top = cards.slice().sort(function (a, b) { return b.rank - a.rank; })[0];
    return hand('high', [top]);
  };

  // Pattern combos over the scoring cards (table: F.COMBOS in data.js).
  // Returns the keys that fired; scorePlay prices them from the table.
  F.detectPlayCombos = function (scoring, def, playedCards) {
    var playedCount = playedCards.length;
    var keys = [];
    var ranks = scoring.map(function (c) { return c.rank; });
    var n = scoring.length;
    function has(r) { return ranks.indexOf(r) >= 0; }
    if (has(11) && has(12) && has(13)) keys.push('royalcourt');
    if (n >= 3 && ranks.every(function (r) { return r <= 7; })) keys.push('lowball');
    if (n >= 3 && ranks.every(function (r) { return r % 2 === 0; })) keys.push('eventable');
    if (n >= 3 && ranks.every(function (r) { return r % 2 === 1; })) keys.push('oddtable');
    var primes = { 2: 1, 3: 1, 5: 1, 7: 1, 11: 1, 13: 1 };
    if (n >= 3 && ranks.every(function (r) { return primes[r]; })) keys.push('primeranks');
    if (has(2) && has(14)) keys.push('bookends');
    if (playedCount === 5 && n === 5) keys.push('cleanplate');
    // Staircase reads the whole play, not just scoring cards: a pair
    // riding on 6-7-8-9 still climbs.
    var uniq = playedCards.map(function (c) { return c.rank; })
      .filter(function (v, i, a) { return a.indexOf(v) === i; })
      .sort(function (a, b) { return a - b; });
    var run = 1, bestRun = 1;
    for (var i = 1; i < uniq.length; i++) {
      run = uniq[i] === uniq[i - 1] + 1 ? run + 1 : 1;
      if (run > bestRun) bestRun = run;
    }
    if (bestRun >= 4 && def.key !== 'straight' && def.key !== 'sflush') {
      keys.push('staircase');
    }
    var suitSet = {};
    scoring.forEach(function (c) { suitSet[c.suit] = 1; });
    if (n >= 4 && Object.keys(suitSet).length === 2) keys.push('secondsuit');
    var reds = scoring.filter(function (c) {
      return c.suit === 'hearts' || c.suit === 'diamonds';
    }).length;
    if (n >= 4 && (reds === n || reds === 0) && def.key !== 'flush' &&
        def.key !== 'sflush') keys.push('monochrome');
    if (n >= 3 && ranks.every(function (r) { return r >= 10; })) keys.push('highsociety');
    if (def.key === 'high' && n === 1 && ranks[0] <= 8) keys.push('underdog');
    // Pattern combos round 3: play size and hand shape decisions.
    var playedRanks = playedCards.map(function (c) { return c.rank; });
    var rankGroups = {};
    ranks.forEach(function (r) { rankGroups[r] = (rankGroups[r] || 0) + 1; });
    var pairRanks = Object.keys(rankGroups).filter(function (r) {
      return rankGroups[r] === 2;
    }).map(Number);
    if (def.key === 'twopair' && pairRanks.length === 2 &&
        pairRanks.every(function (r) { return r >= 10; })) keys.push('twinpeaks');
    if (def.key === 'twopair' && playedCards.some(function (c) {
      return c.rank >= 11 && c.rank <= 13 && ranks.indexOf(c.rank) < 0;
    })) keys.push('doubletrouble');
    if (def.key === 'three' && ranks[0] <= 6) keys.push('tripwire');
    if (def.key === 'full') keys.push('fullpantry');
    if (def.key === 'four') keys.push('fourcorners');
    if (def.key === 'straight' && ranks.indexOf(14) >= 0 && ranks.indexOf(5) >= 0 &&
        ranks.indexOf(10) < 0) keys.push('wheelhouse');
    if (def.key === 'straight' && ranks.indexOf(10) >= 0 && ranks.indexOf(14) >= 0)
      keys.push('broadway');
    var playedSuits = {};
    playedCards.forEach(function (c) { playedSuits[c.suit] = (playedSuits[c.suit] || 0) + 1; });
    var maxPlayedSuit = Math.max.apply(null, Object.keys(playedSuits).map(function (s) {
      return playedSuits[s];
    }));
    if (maxPlayedSuit === 4 && def.key !== 'flush' && def.key !== 'sflush')
      keys.push('nearmiss');
    if (bestRun === 4 && def.key !== 'straight' && def.key !== 'sflush')
      keys.push('openender');
    if (playedCount === 1 && ranks[0] >= 12) keys.push('soloartist');
    if (playedCount === 2 && def.key === 'pair') keys.push('duo');
    if (playedCount === 3 && def.key === 'three') keys.push('trio');
    // Suit combos: which suit you build around is a real choice.
    if ((suitSetCount(scoring, 'hearts')) >= 3) keys.push('heartfelt');
    if ((suitSetCount(scoring, 'spades')) >= 3) keys.push('spadework');
    if ((suitSetCount(scoring, 'diamonds')) >= 3) keys.push('diamonddust');
    if ((suitSetCount(scoring, 'clubs')) >= 3) keys.push('clubsandwich');
    var redFace = scoring.some(function (c) {
      return (c.suit === 'hearts' || c.suit === 'diamonds') && c.rank >= 11 && c.rank <= 13;
    });
    var blackFace = scoring.some(function (c) {
      return (c.suit === 'spades' || c.suit === 'clubs') && c.rank >= 11 && c.rank <= 13;
    });
    if (n >= 3 && reds * 2 > n && redFace) keys.push('redcarpet');
    if (n >= 3 && (n - reds) * 2 > n && blackFace) keys.push('blacktie');
    // Rank combos: single ranks worth building around.
    if (has(7)) keys.push('luckyseven');
    if (has(8) && def.tier >= 1) keys.push('eightball');
    if (has(9) && n >= 3) keys.push('nineswild');
    if (rankGroups[10] === 2) keys.push('tenpin');
    if (has(14) && ranks.some(function (r) { return r >= 11 && r <= 13; }))
      keys.push('acehighclub');
    if (has(2) && def.tier >= 1) keys.push('deucejuice');
    return keys;
  };
  function suitSetCount(cards, suit) {
    return cards.filter(function (c) { return c.suit === suit; }).length;
  }
  // Chain, charm-synergy and dealer-counter combos: state, not shape.
  // ctx carries chain/lastTier/lastHandKey/plays/hp/dealerId/charms.
  F.detectStateCombos = function (ev, ctx, chainAfter, comboKeys, weak) {
    var keys = [];
    var def = ev.def, scoring = ev.scoring;
    var ch = ctx.charms || {};
    if (ctx.lastTier !== null && ctx.lastTier !== undefined &&
        def.tier >= ctx.lastTier + 2) keys.push('tierleap');
    if (chainAfter >= 2 && ctx.lastTier !== null && ctx.lastTier !== undefined &&
        def.tier > ctx.lastTier) keys.push('steadyclimb');
    if (ctx.lastHandKey && ctx.lastHandKey === def.key && def.tier >= 1)
      keys.push('echoplay');
    if (!ctx.plays && def.tier >= 4) keys.push('coldopen');
    if (ctx.playerMaxHp && ctx.playerHp !== undefined &&
        ctx.playerHp * 4 <= ctx.playerMaxHp && def.tier >= 1) keys.push('comeback');
    if (ch.metronome && ch.hotstreak && chainAfter >= 2) keys.push('clockwork');
    if (ch.velvet && ch.courtier &&
        (comboKeys.indexOf('royalcourt') >= 0 ||
         comboKeys.indexOf('highsociety') >= 0)) keys.push('velvetbanquet');
    if (ch.soupspoon && ch.ladle && comboKeys.indexOf('lowball') >= 0)
      keys.push('soupkitchen');
    var id = ctx.dealerId;
    var hearts = suitSetCount(scoring, 'hearts');
    var spades = suitSetCount(scoring, 'spades');
    var suitKinds = {};
    scoring.forEach(function (c) { suitKinds[c.suit] = 1; });
    if (id === 'pip' && def.key === 'pair' && hearts === 2) keys.push('mousetrap');
    if (id === 'vesper' && spades >= 3) keys.push('nightsong');
    if (id === 'opal' && scoring.length >= 4 &&
        Object.keys(suitKinds).length === 2) keys.push('owleyes');
    if (id === 'miette' && comboKeys.indexOf('lowball') >= 0) keys.push('sugartax');
    if (id === 'jinx' && comboKeys.indexOf('oddtable') >= 0) keys.push('jackalsluck');
    if (id === 'rook' && def.key === 'pair' && hearts === 2) keys.push('ravenseye');
    if (id === 'sable' && def.tier >= 4) keys.push('confessionbooth');
    if (id === 'ledger' && comboKeys.indexOf('highsociety') >= 0) keys.push('audittrail');
    if (id === 'marrow' && chainAfter >= 2) keys.push('boneyard');
    if (id === 'bramble' && def.tier >= 1 && ev.cards.length <= 3) keys.push('thornless');
    if (id === 'auditor' && comboKeys.indexOf('cleanplate') >= 0) keys.push('cleanbooks');
    if (id === 'house' && weak) keys.push('houserules');
    return keys;
  };
  // Side effects priced from a combo definition table entry.
  F.comboEffects = function (keys) {
    var fx = { heal: 0, gold: 0, intentCut: 0, refund: 0, chips: 0, mult: 0 };
    keys.forEach(function (key) {
      var d = F.comboByKeyAny(key);
      if (!d) return;
      fx.heal += d.heal || 0; fx.gold += d.gold || 0;
      fx.intentCut += d.intentCut || 0; fx.refund += d.refund || 0;
      fx.chips += d.chips || 0; // mult is priced in scorePlay, not here
    });
    return fx;
  };
  // Extra Mult a combo earns from charms, synergies and relics.
  F.comboBonusMult = function (key, ctx) {
    var ch = ctx.charms || {}, re = ctx.relics || {}, bonus = 0;
    if (key === 'royalcourt' && ch.courtier) bonus += 2;
    if (key === 'lowball' && ch.soupspoon) bonus += 2;
    if ((key === 'eventable' || key === 'oddtable' || key === 'primeranks') &&
        ch.abacus) bonus += 1;
    if (key === 'staircase' && ch.banister) bonus += 1;
    if (key === 'staircase' && ch.abacus && ch.banister) bonus += 1; // synergy
    if ((key === 'royalcourt' || key === 'highsociety') && re.secondcrown) bonus += 2;
    return bonus;
  };

  // Full player scoring. ctx carries run state: charms set, chain, dealer,
  // smith bonuses, suit lock, relics. Returns every component for the preview.
  F.scorePlay = function (input, ctx) {
    var ev = F.evaluate(input);
    var def = ev.def;
    var chips = def.chips;
    var notes = [];
    var foilCount = 0;
    ev.scoring.forEach(function (c) {
      var v = F.cardChips(c);
      if (c.foil) { v += 2; foilCount++; }
      if (c.signature) v += 2;
      v += c.bonus || 0;
      if (ctx.smith && ctx.smith[c.suit]) v += ctx.smith[c.suit];
      if (ctx.charms) {
        if (ctx.charms['sharp-' + c.suit[0]] && F.charmSuit(ctx, c.suit)) v += 2;
        if (ctx.charms.royal && c.rank >= 11 && c.rank <= 13) {
          v += 2 + (ctx.charms.courtier ? 2 : 0); // Courtier synergy
        }
      }
      if (ctx.lockedSuit && c.suit === ctx.lockedSuit) v = Math.floor(v / 2);
      chips += v;
    });
    if (foilCount) notes.push('Foil x' + foilCount);
    if (ctx.lockedSuit) notes.push('Suit locked');

    var mult = def.mult;
    // Combo chain: tier at or above last tier raises chain, cap 3 (+1 Metronome).
    var chainCap = 3 + (ctx.charms && ctx.charms.metronome ? 1 : 0);
    if (ctx.relics && ctx.relics.hourglass) chainCap = Math.max(2, chainCap - 1);
    var chain = ctx.chain || 0;
    var chainAfter = chain;
    if (ctx.lastTier !== null && ctx.lastTier !== undefined && def.tier >= ctx.lastTier) {
      chainAfter = Math.min(chainCap, chain + 1);
    } else if (ctx.lastTier !== null && ctx.lastTier !== undefined) {
      chainAfter = 0;
    }
    // Suit Sync: 3+ scoring cards of one suit, Flush+ excluded.
    var suitCount = {};
    ev.scoring.forEach(function (c) { suitCount[c.suit] = (suitCount[c.suit] || 0) + 1; });
    var sync = false;
    for (var s in suitCount) if (suitCount[s] >= 3) sync = true;
    if (def.tier >= 5) sync = false;
    var syncMult = 0;
    if (sync) {
      syncMult = ctx.charms && ctx.charms.velvet ? 2 : 1;
      mult += syncMult;
      notes.push('Suit Sync +' + syncMult);
      if (ctx.charms && ctx.charms.metronome && ctx.charms.velvet) {
        chainAfter = Math.min(chainCap, chainAfter + 1); // synergy
      }
    }
    // Rainbow: 5 scoring cards covering all 4 suits.
    var rainbow = ev.scoring.length === 5 && Object.keys(suitCount).length === 4;
    if (rainbow) { mult += 2; notes.push('Rainbow +2'); }
    // Sequence: 3+ consecutive ranks among scoring cards, straights excluded.
    var seq = false;
    if (def.key !== 'straight' && def.key !== 'sflush') {
      var rs = ev.scoring.map(function (c) { return c.rank; })
        .filter(function (v, i, a) { return a.indexOf(v) === i; })
        .sort(function (a, b) { return a - b; });
      var run = 1;
      for (var i = 1; i < rs.length; i++) {
        run = rs[i] === rs[i - 1] + 1 ? run + 1 : 1;
        if (run >= 3) seq = true;
      }
    }
    if (seq) {
      var seqMult = 1 + (ctx.charms && ctx.charms.banister ? 1 : 0);
      mult += seqMult; notes.push('Sequence +' + seqMult);
    }
    // Charm set bonus (chain family x3): sync/rainbow/sequence +1 more.
    if (ctx.setBonus && ctx.setBonus.chain && (sync || rainbow || seq)) {
      mult += 1; notes.push('Set bonus +1');
    }
    var comboKeys = F.detectPlayCombos(ev.scoring, def, input);
    // Weakness is needed early: House Rules prices off it.
    var weakEarly = false;
    if (ctx.dealer && ctx.dealer.weak) {
      weakEarly = (suitCount[ctx.dealer.weak] || 0) * 2 > ev.scoring.length;
    }
    var stateKeys = F.detectStateCombos(ev, ctx, chainAfter, comboKeys, weakEarly);
    comboKeys = comboKeys.concat(stateKeys);
    var effects = F.comboEffects(comboKeys);
    chips += effects.chips;
    comboKeys.forEach(function (key) {
      var defn = F.comboByKeyAny(key);
      var gain = (defn.mult || 0) + F.comboBonusMult(key, ctx);
      mult += gain;
      notes.push(defn.name + (gain ? ' +' + gain : ''));
    });
    if (ctx.charms && ctx.charms.hotstreak && chainAfter >= 3) {
      mult += 1; notes.push('Hot Streak +1');
    }
    if (ctx.charms && ctx.charms.nightowl && def.tier >= 6) {
      mult += 1; notes.push('Night Owl +1');
    }
    mult += chainAfter;
    if (chainAfter > 0) notes.push('Chain +' + chainAfter);

    var total = chips * mult;
    // Mirror hand: same tier as last play (at least a Pair) +15%.
    var mirror = ctx.lastTier === def.tier && def.tier >= 1;
    if (mirror) { total = Math.round(total * 1.15); notes.push('Mirror +15%'); }
    // Dealer weakness: majority of scoring cards are the weak suit.
    var weak = false;
    if (ctx.dealer && ctx.dealer.weak) {
      var weakCount = suitCount[ctx.dealer.weak] || 0;
      weak = weakCount * 2 > ev.scoring.length;
    }
    if (weak) {
      var weakMult = ctx.houseEdge ? 1.125 : 1.25;
      total = Math.round(total * weakMult);
      notes.push('Weakness +' + (ctx.houseEdge ? '12%' : '25%'));
    }
    if (ctx.relics && ctx.relics.papermoon &&
        (comboKeys.indexOf('lowball') >= 0 || comboKeys.indexOf('underdog') >= 0)) {
      total = Math.round(total * 1.3); notes.push('Paper Moon x1.3');
    }
    // FULL FEAST finisher at chain cap.
    var feast = chainAfter >= chainCap && chainCap > 0;
    if (feast) {
      var feastMult = ctx.relics && ctx.relics.fang ? 1.55 : 1.4;
      total = Math.round(total * feastMult);
      notes.push('FULL FEAST x' + feastMult);
    }
    var damage = Math.max(1, Math.ceil(total / F.TUNE.playerDamageDiv));
    // Finishing Touch: a chained killing blow pays out.
    if (ctx.dealerHp && damage >= ctx.dealerHp && chainAfter >= 1) {
      comboKeys.push('finishing');
      effects.gold += 2;
      notes.push('Finishing Touch');
    }
    return {
      def: def, scoring: ev.scoring, chips: chips, mult: mult, total: total,
      damage: damage, notes: notes, chainAfter: chainAfter, chainCap: chainCap,
      sync: sync, rainbow: rainbow, sequence: seq, mirror: mirror,
      weak: weak, feast: feast, foilCount: foilCount, combos: comboKeys,
      effects: effects,
    };
  };
  F.charmSuit = function (ctx, suit) {
    var id = { hearts: 'sharp-h', spades: 'sharp-s', diamonds: 'sharp-d', clubs: 'sharp-c' }[suit];
    return !!(ctx.charms && ctx.charms[id]);
  };

  // Guard combos round 3: shape of the wall you build.
  F.detectGuardCombos = function (cards, ctx) {
    var keys = [];
    var ch = (ctx && ctx.charms) || {};
    var rankGroups = {}, suitGroups = {};
    cards.forEach(function (c) {
      rankGroups[c.rank] = (rankGroups[c.rank] || 0) + 1;
      suitGroups[c.suit] = (suitGroups[c.suit] || 0) + 1;
    });
    if (cards.length === 3) keys.push('paddedwall');
    if (Object.keys(rankGroups).some(function (r) { return rankGroups[r] >= 2; }))
      keys.push('twinshields');
    if (cards.filter(function (c) { return c.rank >= 11 && c.rank <= 13; }).length >= 2)
      keys.push('faceguard');
    if (cards.length >= 3 && cards.every(function (c) { return c.rank <= 6; }))
      keys.push('lowwall');
    if (cards.some(function (c) { return c.rank === 14; })) keys.push('highwall');
    if (Object.keys(suitGroups).length === 4) keys.push('rainbowguard');
    if (Object.keys(suitGroups).some(function (s) { return suitGroups[s] >= 3; }))
      keys.push('monoguard');
    if (ctx && ctx.playerHp !== undefined && ctx.playerHp <= 20) keys.push('laststand');
    if (ch.apron && ch.cushion && ch.ironplate) keys.push('ironapron');
    var blockBonus = { paddedwall: 3, twinshields: 4, faceguard: 4,
      highwall: 3, monoguard: 5, ironapron: 4 };
    var bonus = 0;
    keys.forEach(function (k) { bonus += blockBonus[k] || 0; });
    return { keys: keys, blockBonus: bonus,
             heal: (keys.indexOf('lowwall') >= 0 ? 2 : 0) +
                   (keys.indexOf('laststand') >= 0 ? 3 : 0),
             gold: keys.indexOf('rainbowguard') >= 0 ? 2 : 0 };
  };

  // Guard value: sum of card chips (+ apron / synergy / set bonus).
  F.guardValue = function (cards, ctx) {
    var v = 0;
    cards.forEach(function (c) {
      var n = F.cardChips(c);
      if (ctx.lockedSuit && c.suit === ctx.lockedSuit) n = Math.floor(n / 2);
      v += n;
    });
    if (ctx.charms && ctx.charms.apron) {
      v += 4;
      if (ctx.charms.ladle) v += 4; // synergy
      if (ctx.charms.cushion) v += 4; // Thick Cushion synergy
    }
    if (cards.length >= 4) { // Iron Wall guard combo
      v += 5;
      if (ctx.charms && ctx.charms.cushion) v += 5;
      if (ctx.relics && ctx.relics.anvil) v += 10;
    }
    v += F.detectGuardCombos(cards, ctx).blockBonus;
    return v;
  };

  // Dealer intent: telegraphed exactly. ceil(score/13) + pow + modifiers.
  F.dealerIntent = function (dealerHand, dealer, mods) {
    var ev = F.evaluate(dealerHand);
    var chips = ev.def.chips;
    ev.scoring.forEach(function (c) { chips += F.cardChips(c); });
    var score = chips * ev.def.mult;
    var dmg = Math.ceil(score / F.TUNE.dealerDamageDiv) + (dealer.pow || 0);
    mods = mods || {};
    dmg += mods.hunger || 0;      // guarding makes the dealer hungry
    dmg += mods.mirror || 0;      // Marrow mirrors your chain
    dmg += mods.tithe || 0;       // unpaid Auditor tithe
    dmg += mods.phase2 || 0;      // Auditor phase 2
    dmg += mods.loan || 0;        // unpaid loan shark
    dmg += mods.thief || 0;       // Rook just stole
    dmg -= mods.poison || 0;      // Poisoned Feed
    dmg -= mods.tip || 0;         // Tip Dealer
    dmg -= mods.cursedFeed || 0;  // fed the Cursed Crumb
    dmg += mods.luck || 0;        // Jinx lucky third turn
    dmg += mods.interest || 0;    // Mother Ledger interest tax
    return { handName: ev.def.name, tier: ev.def.tier, score: score,
             damage: Math.max(0, dmg), scoring: ev.scoring };
  };

  // Discard-feed combos: what your throwaway cards trigger.
  F.feedCombo = function (cards, ctx) {
    var suitCount = {}, rankCount = {};
    cards.forEach(function (c) {
      suitCount[c.suit] = (suitCount[c.suit] || 0) + 1;
      rankCount[c.rank] = (rankCount[c.rank] || 0) + 1;
    });
    var poison = false, matched = false;
    for (var s in suitCount) if (suitCount[s] >= 3) poison = true;
    for (var r in rankCount) if (rankCount[r] >= 2) matched = true;
    var cursed = cards.some(function (c) { return c.cursed; });
    var faceCount = cards.filter(function (c) {
      return c.rank >= 11 && c.rank <= 13;
    }).length;
    var spicy = faceCount >= 3;
    var sweet = cards.length >= 3 &&
      cards.every(function (c) { return c.rank <= 5; });
    var royal = cards.some(function (c) { return c.rank === 14; }) &&
      cards.some(function (c) { return c.rank === 13; });
    var uniqRanks = cards.map(function (c) { return c.rank; })
      .filter(function (v, i, a) { return a.indexOf(v) === i; })
      .sort(function (a, b) { return a - b; });
    var runLen = 1, ladder = false;
    for (var i = 1; i < uniqRanks.length; i++) {
      runLen = uniqRanks[i] === uniqRanks[i - 1] + 1 ? runLen + 1 : 1;
      if (runLen >= 3) ladder = true;
    }
    // Feed combos round 3 + charm-synergy feed combos.
    var keys = [];
    var fx = { heal: 0, gold: 0, intentCut: 0, refund: 0 };
    var ch = (ctx && ctx.charms) || {};
    if ((suitCount.clubs || 0) >= 3) { keys.push('bittergreens'); fx.intentCut += 2; }
    if ((suitCount.diamonds || 0) >= 3) { keys.push('diamonddump'); fx.gold += 3; }
    if (cards.length === 2 && faceCount === 2) { keys.push('faceplant'); fx.intentCut += 2; }
    if (cards.length === 2 && cards.every(function (c) { return c.rank <= 4; })) {
      keys.push('lowrent'); fx.heal += 2;
    }
    if (cards.length === 2 && cards.every(function (c) { return c.rank >= 12; })) {
      keys.push('highrent'); fx.gold += 3;
    }
    var pairCount = Object.keys(rankCount).filter(function (r) {
      return rankCount[r] >= 2;
    }).length;
    if (cards.length >= 4 && pairCount >= 2) {
      keys.push('pairofshoes'); fx.heal += 3; fx.gold += 1;
    }
    if (Object.keys(suitCount).length === 4) { keys.push('rainbowfeed'); fx.refund += 1; }
    if (Object.keys(suitCount).some(function (s) { return suitCount[s] >= 4; })) {
      keys.push('monofeed'); fx.intentCut += 4;
    }
    if (cursed && cards.filter(function (c) { return !c.cursed && c.rank <= 5; }).length >= 2) {
      keys.push('stalecrust'); fx.heal += 3;
    }
    if (cards.some(function (c) { return c.joker; })) {
      keys.push('jokersjoke'); fx.intentCut += 3; fx.gold += 5;
    }
    if (ch.herbs && ch.peppermill && (poison || spicy)) {
      keys.push('pepperglaze'); fx.intentCut += 2;
    }
    if (ch.napkin && ch.honeyjar && (matched || sweet)) {
      keys.push('napkinring'); fx.heal += 2;
    }
    return { poison: poison, matched: matched, cursed: cursed,
             spicy: spicy, sweet: sweet, royal: royal, ladder: ladder,
             keys: keys, effects: fx };
  };

  // Best subset helper (greedy bot + hint): tries all 1-5 subsets of hand.
  F.bestPlay = function (hand, ctx) {
    var best = null;
    var n = hand.length;
    for (var mask = 1; mask < (1 << n); mask++) {
      var cards = [];
      for (var i = 0; i < n; i++) if (mask & (1 << i)) cards.push(hand[i]);
      if (cards.length > 5) continue;
      var scored = F.scorePlay(cards, ctx);
      if (!best || scored.damage > best.scored.damage) {
        best = { cards: cards, scored: scored };
      }
    }
    return best;
  };
})(window.FTD);

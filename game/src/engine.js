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
    return keys;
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
    comboKeys.forEach(function (key) {
      var defn = F.comboByKey(key);
      var gain = defn.mult + F.comboBonusMult(key, ctx);
      mult += gain;
      notes.push(defn.name + ' +' + gain);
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
    return {
      def: def, scoring: ev.scoring, chips: chips, mult: mult, total: total,
      damage: damage, notes: notes, chainAfter: chainAfter, chainCap: chainCap,
      sync: sync, rainbow: rainbow, sequence: seq, mirror: mirror,
      weak: weak, feast: feast, foilCount: foilCount, combos: comboKeys,
    };
  };
  F.charmSuit = function (ctx, suit) {
    var id = { hearts: 'sharp-h', spades: 'sharp-s', diamonds: 'sharp-d', clubs: 'sharp-c' }[suit];
    return !!(ctx.charms && ctx.charms[id]);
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
  F.feedCombo = function (cards) {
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
    return { poison: poison, matched: matched, cursed: cursed,
             spicy: spicy, sweet: sweet, royal: royal, ladder: ladder };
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

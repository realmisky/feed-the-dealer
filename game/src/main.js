// FEED THE DEALER - game flow. Run and duel state machines, card mesh
// animation (deal, flip, windup, launch, squash), input (mouse raycast +
// keyboard), the reveal phase, reward loop, tutorial and demo states.
// Game feel rules (awesome-gamedev game-feel): juice is event-driven and
// never changes outcomes; anticipation/action/recovery on every card move;
// trauma shake ~ trauma^2; hitstop scales world time; easing, never linear.
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  function el(id) { return document.getElementById(id); }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
  var easeInOut = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
  var easeBack = function (t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

  // ---------- card views + tween engine ----------
  var views = new Map(); // cardId -> view
  var tweens = [];
  function tween(dur, fn, ease, delay) {
    return new Promise(function (resolve) {
      tweens.push({ t: -(delay || 0) / 1000, dur: dur / 1000, fn: fn, ease: ease || easeOut, resolve: resolve });
    });
  }
  function stepTweens(dt) {
    for (var i = tweens.length - 1; i >= 0; i--) {
      var tw = tweens[i];
      tw.t += dt;
      if (tw.t < 0) continue;
      var k = Math.min(1, tw.t / tw.dur);
      tw.fn(tw.ease(k), k);
      if (k >= 1) { tweens.splice(i, 1); tw.resolve(); }
    }
  }
  function makeView(card, zone) {
    var group = F.makeCardMesh(card);
    group.rotation.order = 'YXZ';
    var view = { card: card, group: group, zone: zone, pop: 0, hover: 0,
                 basePos: new THREE.Vector3(), baseRotX: 0, baseRotZ: 0,
                 flipY: Math.PI, buddy: null, buddyPhase: Math.random() * 6.28 };
    group.userData.view = view;
    views.set(card.id, view);
    F.table.scene.add(group);
    attachBuddy(view);
    return view;
  }
  function attachBuddy(view) {
    if (view.buddy) { view.group.remove(view.buddy); view.buddy = null; }
    if (view.zone !== 'hand') return;
    var buddy = F.makeBuddy(F.meta.equipped.buddy);
    if (!buddy) return;
    buddy.position.set(F.CARD_W / 2 - 0.03, F.CARD_H / 2 + 0.03, 0.06);
    view.group.add(buddy);
    view.buddy = buddy;
  }
  function removeView(view) {
    F.table.scene.remove(view.group);
    views.delete(view.card.id);
  }
  function clearViews() {
    views.forEach(function (v) { F.table.scene.remove(v.group); });
    views.clear();
    tweens.length = 0;
  }
  // Animate a view to a slot {pos, rotX, rotZ} with optional flip target.
  function moveTo(view, slot, dur, flipY, delay) {
    var p0 = view.group.position.clone();
    var rx0 = view.group.rotation.x, rz0 = view.group.rotation.z;
    var fy0 = view.flipY;
    var fy1 = flipY === undefined ? fy0 : flipY;
    // shortest flip path
    while (fy1 - fy0 > Math.PI) fy1 -= Math.PI * 2;
    while (fy1 - fy0 < -Math.PI) fy1 += Math.PI * 2;
    view.basePos.copy(slot.pos);
    view.baseRotX = slot.rotX || 0;
    view.baseRotZ = slot.rotZ || 0;
    return tween(dur || 420, function (k) {
      view.group.position.lerpVectors(p0, slot.pos, k);
      view.group.position.y += Math.sin(k * Math.PI) * 0.22;
      view.group.rotation.x = rx0 + (view.baseRotX - rx0) * k;
      view.group.rotation.z = rz0 + (view.baseRotZ - rz0) * k;
      view.flipY = fy0 + (fy1 - fy0) * k;
      view.group.rotation.y = view.flipY;
    }, easeInOut, delay || 0);
  }
  function layoutHand(animate) {
    var hand = G.duel ? G.duel.hand : [];
    hand.forEach(function (card, i) {
      var v = views.get(card.id);
      if (!v) return;
      var slot = F.slots.playerHand(i, hand.length);
      if (G.selected.has(card.id)) {
        slot.pos.y += 0.3;
        slot.pos.z += 0.12;
      }
      if (animate === false) {
        v.group.position.copy(slot.pos);
        v.group.rotation.set(slot.rotX, 0, slot.rotZ);
        v.flipY = 0;
        v.basePos.copy(slot.pos); v.baseRotX = slot.rotX; v.baseRotZ = slot.rotZ;
      } else {
        moveTo(v, slot, 380, 0, i * 24);
      }
    });
  }
  function layoutDealer(animate, faceUp) {
    var hand = G.duel ? G.duel.dealerHand : [];
    hand.forEach(function (card, i) {
      var v = views.get(card.id);
      if (!v) return;
      var slot = F.slots.dealerHand(i, hand.length);
      moveTo(v, slot, animate === false ? 1 : 420, faceUp ? 0 : Math.PI, i * 40);
    });
  }
  function layoutStash() {
    var stash = G.duel ? G.duel.stash : [];
    var shown = stash.slice(-5);
    shown.forEach(function (card, i) {
      var v = views.get(card.id);
      if (!v) return;
      moveTo(v, F.slots.stashFan(i, shown.length), 420, 0, i * 30);
    });
    F.refreshPiles(G.duel ? G.duel.deck.length : 0, stash.length);
  }

  // ---------- game state ----------
  var G = {
    phase: 'menu', // menu | player | anim | reward | end
    run: null, duel: null,
    selected: new Set(),
    hoverId: null,
    tutorial: null,
    demo: null,
    busy: false,
  };
  F.game = { state: G };

  function newRun(mode, seed, ascension) {
    var rng = F.makeRng(seed);
    var run = {
      mode: mode, seed: seed, ascension: ascension || 0, rng: rng,
      hp: F.TUNE.playerHp, maxHp: F.TUNE.playerHp, gold: 0,
      charms: [], relics: [], smith: {}, duelIndex: 0, loop: 0,
      extraDiscardNext: 0, wager: false, tipNext: false, loan: 0,
      sculptCount: 0, sculptRemoved: {}, extraCards: [],
      stats: { wins: 0, damage: 0, feasts: 0, turns: 0, streak: 0, bestStreak: 0 },
      coinsEarned: 0, reviveUsed: false, secondWindUsed: false,
      recorded: false,
    };
    // Tokens: consumed when the run starts (revive stays held until used).
    if (F.meta.inventory['discard-token'] > 0) {
      F.meta.inventory['discard-token']--;
      run.extraDiscardNext += 1;
      F.saveMeta();
      setTimeout(function () { F.ui.toast('Discard Token used: +1 discard every duel.'); }, 600);
    }
    if (F.meta.inventory['charm-pack'] > 0) {
      F.meta.inventory['charm-pack']--;
      var pool = F.CHARMS.filter(function (c) { return run.charms.indexOf(c.id) < 0; });
      var gift = pool[Math.floor(rng() * pool.length)];
      run.charms.push(gift.id);
      F.saveMeta();
      setTimeout(function () { F.ui.toast('Charm Starter Pack: <b>' + gift.name + '</b> joins your pocket.'); }, 900);
    }
    // Daily first-run coin bonus.
    var today = F.todayStr();
    if (seed === F.dailySeed() && F.meta.lastDailyCoin !== today) {
      F.meta.lastDailyCoin = today;
      F.saveMeta();
      run.coinsEarned += F.TUNE.coinDaily;
      F.addCoins(F.TUNE.coinDaily, 'daily');
      setTimeout(function () { F.ui.toast('Daily seed bonus: +' + F.TUNE.coinDaily + ' coins.'); }, 1200);
    }
    return run;
  }

  function ladderFor(mode) {
    if (mode === 'bossrush') {
      var bosses = ['opal', 'rook', 'marrow', 'auditor'];
      return F.DEALERS.filter(function (d) { return bosses.indexOf(d.id) >= 0; });
    }
    if (mode === 'puzzle') {
      return [F.DEALERS.filter(function (d) { return d.id === 'auditor'; })[0]];
    }
    return F.DEALERS;
  }

  function dealerForDuel(run) {
    var ladder = ladderFor(run.mode);
    var idx = run.duelIndex % ladder.length;
    var base = ladder[idx];
    var loop = Math.floor(run.duelIndex / ladder.length);
    var hp = base.hp;
    if (run.mode === 'endless') hp = Math.round(hp * Math.pow(1.25, loop));
    if (run.ascension >= 1) hp = Math.round(hp * 1.1);
    var dealer = Object.assign({}, base, { hp: hp, maxHp: hp });
    if (run.mode === 'endless') dealer.pow = base.pow + loop;
    return dealer;
  }

  function charmSet(run) {
    var set = {};
    run.charms.forEach(function (id) { set[id] = true; });
    return set;
  }
  function relicSet(run) {
    var set = {};
    run.relics.forEach(function (id) { set[id] = true; });
    return set;
  }
  function familyCounts(run) {
    var counts = { chain: 0, guard: 0, feed: 0 };
    run.charms.forEach(function (id) {
      var c = F.charmById(id);
      if (c) counts[c.family]++;
    });
    return {
      chain: counts.chain >= 3, guard: counts.guard >= 3, feed: counts.feed >= 3,
    };
  }
  function scoreCtx() {
    var d = G.duel, run = G.run;
    return {
      charms: charmSet(run), relics: relicSet(run), smith: run.smith,
      chain: d.chain, lastTier: d.lastTier, lastHandKey: d.lastHandKey || null,
      plays: d.plays || 0, turn: d.turn, dealerId: d.dealer.id,
      playerHp: run.hp, playerMaxHp: run.maxHp, dealerHp: d.dealerHp,
      gold: run.gold, discardsLeft: d.discardsLeft, stashCount: d.stash.length,
      dealer: { weak: d.weakNow }, lockedSuit: d.lockedSuit,
      houseEdge: d.dealer.gimmick === 'houseedge',
      setBonus: familyCounts(run),
    };
  }
  function intentMods() {
    var d = G.duel, run = G.run;
    return {
      hunger: d.hunger,
      mirror: d.dealer.gimmick === 'mirror' && !relicSet(run).mask ? d.chain : 0,
      tithe: d.titheDebt, phase2: d.phase2 ? 3 : 0,
      loan: run.loan > 0 && d.loanDue ? 2 : 0,
      thief: d.thiefBonus, poison: d.poisonCut, tip: d.tipCut,
      cursedFeed: d.cursedCut,
      luck: d.dealer.gimmick === 'luck' && d.turn % 3 === 0 ? 3 : 0,
      interest: d.dealer.gimmick === 'interest' && run.gold >= 20 ? 2 : 0,
    };
  }
  function computeIntent() {
    var d = G.duel;
    d.intent = F.dealerIntent(d.dealerHand, d.dealer, intentMods());
    if (G.run.ascension >= 2) d.intent.damage += 1;
    return d.intent;
  }

  // ---------- duel setup ----------
  async function startDuel() {
    var run = G.run;
    clearViews();
    G.selected.clear();
    var dealer = dealerForDuel(run);
    var rng = run.rng;
    var deck = F.buildPlayerDeck(rng, {
      sculptRemoved: run.sculptRemoved, extraCards: run.extraCards.slice(),
    });
    var dealerDeck = F.buildDealerDeck(rng);
    var discards = F.TUNE.discardsPerDuel + run.extraDiscardNext +
      (charmSet(run).extrapocket ? 1 : 0) + (familyCounts(run).feed ? 1 : 0) +
      (run.bribeNext ? 1 : 0) - (run.discardPenaltyNext || 0) -
      (run.ascension >= 4 ? 1 : 0);
    discards = Math.max(1, discards);
    G.duel = {
      dealer: dealer, dealerHp: dealer.hp, dealerMax: dealer.hp,
      hand: [], dealerHand: [], stash: [], deck: deck, dealerDeck: dealerDeck,
      discardsLeft: discards, chain: 0, lastTier: null, lastHandKey: null, plays: 0, hunger: 0,
      poisonCut: 0, tipCut: (run.tipNext ? 2 : 0) + (run.bribeNext ? 3 : 0),
      cursedCut: 0, guardCards: 0,
      block: 0, turn: 1, intent: null, weakNow: dealer.weak,
      lockedSuit: null, suitPlayed: {}, thiefUsed: false, thiefBonus: 0,
      titheDebt: 0, phase2: false, loanDue: false, feedRefundUsed: false,
      magnetUsed: false, over: false,
    };
    run.tipNext = false;
    run.bribeNext = false;
    run.discardPenaltyNext = 0;
    if (dealer.gimmick === 'audit') {
      var tithe = Math.min(10, run.gold);
      run.gold -= tithe;
      G.duel.titheDebt = Math.ceil((10 - tithe) / 5);
      if (run.mode === 'puzzle') { G.duel.phase2 = true; }
    }
    if (run.loan > 0) G.duel.loanDue = true;
    G.phase = 'anim';
    el('hud').classList.add('on');
    updateDealerPanel();
    setBanner('YOUR TURN', 'Pick up to 5 cards');
    logLine(dealer.name + ' takes the seat. ' + dealer.title + '.');
    F.ui.taunt(dealer.intro);
    await dealOpening();
    computeIntent();
    updateHUD();
    G.phase = 'player';
    if (dealer.gimmick === 'audit' && G.duel.titheDebt > 0) {
      logLine('Tithe short: intent +' + G.duel.titheDebt + ' all duel.');
    }
  }

  async function dealOpening() {
    var d = G.duel;
    var jobs = [];
    for (var i = 0; i < F.TUNE.handSize; i++) {
      var card = d.deck.pop();
      d.hand.push(card);
      var v = makeView(card, 'hand');
      v.group.position.copy(F.slots.deckPos);
      v.group.rotation.set(-0.4, Math.PI, 0);
      v.flipY = Math.PI;
      var slot = F.slots.playerHand(i, F.TUNE.handSize);
      jobs.push(moveTo(v, slot, 520, 0, i * 70));
      (function (i) {
        setTimeout(function () { F.sound.deal((i - 3.5) / 6); }, i * 70 + 60);
      })(i);
    }
    for (var j = 0; j < F.TUNE.dealerHand; j++) {
      var dc = d.dealerDeck.pop();
      d.dealerHand.push(dc);
      var dv = makeView(dc, 'dealer');
      dv.group.position.copy(F.slots.dealerDeckPos);
      dv.group.rotation.set(-0.5, Math.PI, 0);
      dv.flipY = Math.PI;
      jobs.push(moveTo(dv, F.slots.dealerHand(j, F.TUNE.dealerHand), 520, Math.PI, 300 + j * 70));
    }
    F.refreshPiles(d.deck.length, 0);
    await Promise.all(jobs);
  }

  async function drawTo(n) {
    var d = G.duel;
    var jobs = [];
    var start = d.hand.length;
    if (!d.deck.length) {
      // Long duel: shuffle a fresh deck so the table never soft-locks.
      d.deck = F.buildPlayerDeck(G.run.rng, {});
      logLine('A fresh deck is shuffled in.');
    }
    while (d.hand.length < n && d.deck.length) {
      var card = d.deck.pop();
      d.hand.push(card);
      var v = makeView(card, 'hand');
      v.group.position.copy(F.slots.deckPos);
      v.group.rotation.set(-0.4, Math.PI, 0);
      v.flipY = Math.PI;
      F.sound.deal(0);
    }
    layoutHand(true);
    F.refreshPiles(d.deck.length, d.stash.length);
    await sleep(420);
    return start;
  }

  // Dealer draws: stash first (your discards), then his own deck.
  function dealerDraw() {
    var d = G.duel;
    while (d.dealerHand.length < F.TUNE.dealerHand) {
      var card = null;
      if (d.stash.length) {
        card = d.stash.shift();
        var v = views.get(card.id);
        if (v) { v.zone = 'dealer'; attachBuddy(v); }
      } else {
        if (!d.dealerDeck.length) d.dealerDeck = F.buildDealerDeck(G.run.rng);
        card = d.dealerDeck.pop();
        var nv = makeView(card, 'dealer');
        nv.group.position.copy(F.slots.dealerDeckPos);
        nv.group.rotation.set(-0.5, Math.PI, 0);
        nv.flipY = Math.PI;
      }
      d.dealerHand.push(card);
    }
    layoutDealer(true, false);
    layoutStash();
  }

  // ---------- actions ----------
  function selectedCards() {
    return G.duel.hand.filter(function (c) { return G.selected.has(c.id); });
  }
  function previewScore() {
    var cards = selectedCards();
    if (!cards.length) return null;
    return F.scorePlay(cards, scoreCtx());
  }

  async function sendAway(cards, target, faceUp) {
    // Windup (pull back + squash) then launch, staggered per card.
    var jobs = cards.map(function (card, i) {
      var v = views.get(card.id);
      if (!v) return Promise.resolve();
      return (async function () {
        await tween(95, function (k) {
          v.group.position.z = v.basePos.z + k * 0.16;
          v.group.position.y = v.basePos.y - k * 0.05;
          v.pop = k * 0.55;
        }, easeOut, i * 45);
        F.sound.slide((i - cards.length / 2) / 5);
        var slot = { pos: target.clone(), rotX: -0.85, rotZ: (Math.random() - 0.5) * 0.4 };
        slot.pos.x += (i - (cards.length - 1) / 2) * 0.3;
        await moveTo(v, slot, 380, faceUp ? 0 : Math.PI, 0);
        v.pop = 0.5;
      })();
    });
    await Promise.all(jobs);
  }

  async function doPlay() {
    if (!canAct()) return;
    var cards = selectedCards();
    if (!cards.length || cards.length > 5) return;
    if (G.tutorial && !tutorialGate('play', cards)) return;
    G.phase = 'anim';
    var scored = F.scorePlay(cards, scoreCtx());
    var d = G.duel, run = G.run;
    F.sound.play(0, scored.damage);
    var zone = cards.map(function (c, i) { return F.slots.playZone(i, cards.length); });
    await Promise.all(cards.map(function (c, i) {
      var v = views.get(c.id);
      v.pop = 0.55;
      return moveTo(v, zone[i], 400, 0, i * 45);
    }));
    await sleep(160);
    // Impact: hitstop + trauma + burst, scaled by damage.
    F.hitstop(Math.min(95, 26 + scored.damage * 1.1) + (scored.feast ? 40 : 0));
    F.addTrauma(scored.feast ? 0.85 : Math.min(0.75, scored.damage / 55));
    F.chipBurst(new THREE.Vector3(0, 0.7, -0.6), scored.feast ? 44 : 26);
    if (scored.feast) { F.sound.feast(); F.cameraPush(1); setTimeout(function () { F.cameraPush(0); }, 900); }
    else F.sound.hit(scored.damage, 0.2);
    d.dealerHp -= scored.damage;
    run.stats.damage += scored.damage;
    F.ui.floater('-' + scored.damage, 50, 30, 30 + Math.min(34, scored.damage), '#ffd75c');
    if (scored.feast) {
      run.stats.feasts++;
      F.unlockAchievement('feast');
      F.ui.floater('FULL FEAST', 50, 20, 44, '#e8c85c');
      maybeTaunt('feast');
    } else if (scored.chainAfter >= 2) maybeTaunt('chain');
    if (scored.def.key === 'flush' || scored.def.key === 'sflush') F.unlockAchievement('first-flush');
    if (scored.rainbow) F.unlockAchievement('rainbow');
    if (scored.mirror) F.unlockAchievement('mirror');
    if (scored.foilCount >= 3) F.unlockAchievement('foilrush');
    var comboAch = { royalcourt: 'royalcourt', lowball: 'lowball',
      bookends: 'bookends', staircase: 'staircase', monochrome: 'monochrome' };
    (scored.combos || []).forEach(function (key) {
      if (comboAch[key]) F.unlockAchievement(comboAch[key]);
    });
    if (d.dealer.gimmick === 'thorns' && cards.length === 5) {
      run.hp -= 2;
      F.ui.floater('Thorns -2 HP', 50, 68, 24, '#a8d86a');
      logLine('Baron Bramble pricks you for playing five cards: -2 HP.');
    }
    if (scored.combos && scored.combos.indexOf('lowball') >= 0 &&
        charmSet(run).soupspoon && charmSet(run).warmmilk) {
      run.hp = Math.min(run.maxHp, run.hp + 2); // Soup Spoon synergy
    }
    // Cursed Crumb played: it bites you.
    var cursedPlayed = cards.some(function (c) { return c.cursed; });
    if (cursedPlayed && !relicSet(run).stomach) {
      run.hp -= 3;
      F.ui.floater('Cursed -3 HP', 50, 68, 24, '#b88aff');
      logLine('The Cursed Crumb bites back: -3 HP.');
    }
    if (charmSet(run).warmmilk && scored.def.tier >= 1) {
      run.hp = Math.min(run.maxHp, run.hp + 1);
    }
    // Suit Lock tracking (Opal).
    if (d.dealer.gimmick === 'suitlock') {
      scored.scoring.forEach(function (c) {
        d.suitPlayed[c.suit] = (d.suitPlayed[c.suit] || 0) + 1;
      });
      var best = null, bestN = 0;
      for (var s in d.suitPlayed) if (d.suitPlayed[s] > bestN) { bestN = d.suitPlayed[s]; best = s; }
      if (best && bestN >= 4 && d.lockedSuit !== best) {
        d.lockedSuit = best;
        logLine('Opal locks ' + F.SUIT_NAME[best] + ': its chips are halved.');
        F.ui.toast('Suit locked: <b>' + F.SUIT_NAME[best] + '</b>');
      }
    }
    d.chain = scored.feast ? 0 : scored.chainAfter;
    d.lastTier = scored.def.tier;
    d.lastHandKey = scored.def.key;
    d.plays = (d.plays || 0) + 1;
    // Combo side effects (heal / gold / intent cut / discard refund).
    if (scored.effects) {
      if (scored.effects.heal) run.hp = Math.min(run.maxHp, run.hp + scored.effects.heal);
      if (scored.effects.gold) run.gold += scored.effects.gold;
      if (scored.effects.intentCut) d.poisonCut += scored.effects.intentCut;
      if (scored.effects.refund) d.discardsLeft += scored.effects.refund;
    }
    removeFromHand(cards);
    G.selected.clear();
    updateHUD();
    await sleep(420);
    await fadeOutCards(cards);
    if (d.dealerHp <= 0) { await duelWon(scored); return; }
    if (run.hp <= 0) { await playerDown('The crumb finished you.'); return; }
    await drawTo(F.TUNE.handSize);
    await dealerStrike();
  }

  async function doGuard() {
    if (!canAct()) return;
    var cards = selectedCards();
    if (!cards.length || cards.length > 5) return;
    if (G.tutorial && !tutorialGate('guard', cards)) return;
    G.phase = 'anim';
    var d = G.duel, run = G.run;
    var value = F.guardValue(cards, scoreCtx());
    d.block += value;
    var guardFx = F.detectGuardCombos(cards, scoreCtx());
    if (guardFx.heal) run.hp = Math.min(run.maxHp, run.hp + guardFx.heal);
    if (guardFx.gold) run.gold += guardFx.gold;
    if (guardFx.keys.length) {
      logLine('Guard combos: ' + guardFx.keys.map(function (k) {
        return F.comboByKeyAny(k).name;
      }).join(', ') + '.');
    }
    d.guardCards = cards.length;
    if (cards.length >= 4) {
      F.unlockAchievement('ironwall');
      F.ui.floater('IRON WALL', 50, 54, 28, '#7ae0a0');
    }
    if (charmSet(run).warmtowel) {
      run.hp = Math.min(run.maxHp, run.hp + 2);
    }
    d.chain = 0; d.lastTier = null;
    F.sound.guard(0);
    var zone = cards.map(function (c, i) {
      var slot = F.slots.playZone(i, cards.length);
      slot.pos.z = 1.35;
      return slot;
    });
    await Promise.all(cards.map(function (c, i) {
      return moveTo(views.get(c.id), zone[i], 380, 0, i * 40);
    }));
    F.ui.floater('Block ' + d.block, 50, 62, 30, '#7ae0a0');
    var intent = computeIntent();
    var perfect = d.block >= intent.damage && d.block - intent.damage <= 5;
    if (perfect) logLine('Perfect Guard lined up. He strikes into your wall.');
    var cursedGuarded = cards.some(function (c) { return c.cursed; });
    if (cursedGuarded && !relicSet(run).stomach) {
      run.hp -= 3;
      F.ui.floater('Cursed -3 HP', 50, 68, 24, '#b88aff');
    }
    removeFromHand(cards);
    G.selected.clear();
    updateHUD();
    await sleep(360);
    await fadeOutCards(cards);
    if (run.hp <= 0) { await playerDown('The crumb finished you.'); return; }
    await drawTo(F.TUNE.handSize);
    await dealerStrike();
    // Guarding makes him hungry; Sister Sable confesses double.
    d.hunger += d.dealer.gimmick === 'confess' ? 4 : 2;
  }

  async function doDiscard() {
    if (!canAct()) return;
    var cards = selectedCards();
    if (!cards.length || cards.length > 5) return;
    if (G.duel.discardsLeft <= 0) { F.sound.error(); logLine('No discards left this duel.'); return; }
    if (G.tutorial && !tutorialGate('discard', cards)) return;
    G.phase = 'anim';
    var d = G.duel, run = G.run;
    d.discardsLeft--;
    var prevChain = d.chain;
    d.chain = 0; d.lastTier = null;
    var charms = charmSet(run);
    var vanish = charms.magnet && !d.magnetUsed;
    var thief = d.dealer.gimmick === 'thief' && !d.thiefUsed && !vanish;
    var combo = F.feedCombo(cards, scoreCtx());
    F.sound.discard(0.3);
    if (vanish) {
      d.magnetUsed = true;
      logLine('Magnet Paw: your discard vanishes. He gets nothing.');
      removeFromHand(cards);
      G.selected.clear();
      await sendAway(cards, new THREE.Vector3(-4.6, 0.4, 1.8), false);
      await fadeOutCards(cards);
    } else if (thief) {
      d.thiefUsed = true;
      d.thiefBonus = 2;
      maybeTaunt('thief');
      logLine('Rook steals your discard straight into his hand. Intent +2.');
      // Stolen cards join his hand (trimmed to the 5 highest chips).
      var stolen = cards.slice();
      removeFromHand(cards);
      G.selected.clear();
      stolen.forEach(function (c) {
        var v = views.get(c.id);
        if (v) { v.zone = 'dealer'; attachBuddy(v); }
        d.dealerHand.push(c);
      });
      d.dealerHand.sort(function (a, b) { return F.cardChips(b) - F.cardChips(a); });
      while (d.dealerHand.length > 5) {
        var dropped = d.dealerHand.pop();
        var dv = views.get(dropped.id);
        if (dv) removeView(dv);
      }
      layoutDealer(true, false);
      if (combo.cursed) applyCursedFeed();
      await sleep(480);
    } else {
      removeFromHand(cards);
      G.selected.clear();
      cards.forEach(function (c) {
        var v = views.get(c.id);
        if (v) { v.zone = 'stash'; attachBuddy(v); }
        d.stash.push(c);
      });
      layoutStash();
      F.sound.chip(0.5);
      maybeTaunt('feed');
      // Feed combos.
      var fed = false;
      if (combo.poison) {
        d.poisonCut += charms.herbs ? 4 : 2;
        fed = true;
        F.unlockAchievement('poisoner');
        F.sound.poison();
        F.ui.floater('POISONED FEED', 68, 34, 30, '#b8f68a');
        maybeTaunt('poison');
        logLine('Poisoned Feed: his next intent drops by ' + (charms.herbs ? 4 : 2) + '.');
      }
      if (combo.matched) {
        var heal = charms.napkin ? 4 : 2;
        if (d.dealer.gimmick === 'crumbtax') heal = Math.max(1, Math.floor(heal / 2));
        run.hp = Math.min(run.maxHp, run.hp + heal);
        fed = true;
        F.ui.floater('Matched Feed +' + heal + ' HP', 50, 66, 26, '#7ae0a0');
        if (!combo.poison) logLine('Matched Feed: you heal ' + heal + '.');
      }
      if (combo.cursed) { applyCursedFeed(); fed = true; }
      var spice = relicSet(run).spicebox ? 2 : 0;
      var feedHeal = function (n) {
        // Madame Miette taxes feed heals to half.
        return d.dealer.gimmick === 'crumbtax' ? Math.max(1, Math.floor(n / 2)) : n;
      };
      if (combo.spicy) {
        var cut = 3 + (charms.peppermill ? 3 : 0) + spice;
        d.poisonCut += cut;
        fed = true;
        F.unlockAchievement('spicyfeed');
        F.sound.poison();
        F.ui.floater('SPICY FEED', 68, 34, 30, '#ffb86a');
        maybeTaunt('spicy');
        logLine('Spicy Feed: his next intent drops by ' + cut + '.');
      }
      if (combo.sweet) {
        var sweetHeal = feedHeal(3 + (charms.honeyjar ? 3 : 0) + spice);
        run.hp = Math.min(run.maxHp, run.hp + sweetHeal);
        fed = true;
        F.unlockAchievement('sweetfeed');
        F.ui.floater('Sweet Feed +' + sweetHeal + ' HP', 50, 66, 26, '#ffd98a');
        maybeTaunt('sweet');
        logLine('Sweet Feed: you heal ' + sweetHeal + '.');
      }
      if (combo.royal) {
        var royalGold = 4 + (charms.silkpurse ? 4 : 0) + spice;
        run.gold += royalGold;
        fed = true;
        F.ui.floater('Royal Feed +' + royalGold + ' gold', 68, 28, 26, '#e8c85c');
        maybeTaunt('royalfeed');
        logLine('Royal Feed: the Ace and King buy you ' + royalGold + ' gold.');
      }
      if (combo.ladder) {
        d.chain = charms.stepladder ? 2 : Math.max(1, prevChain);
        fed = true;
        F.ui.floater('LADDER FEED', 50, 40, 28, '#a8d8f0');
        maybeTaunt('ladder');
        logLine('Ladder Feed: your Chain survives the discard at ' + d.chain + '.');
      }
      if ((combo.spicy || combo.sweet) && charms.peppermill && charms.honeyjar) {
        run.hp = Math.min(run.maxHp, run.hp + feedHeal(2)); // synergy
      }
      if (fed && charms.herbs && charms.napkin && !d.feedRefundUsed) {
        d.feedRefundUsed = true;
        d.discardsLeft++;
        F.ui.toast('Synergy: feed combo refunds a discard.');
      }
      if (combo.keys && combo.keys.length) {
        fed = true;
        var ffx = combo.effects;
        if (ffx.heal) run.hp = Math.min(run.maxHp, run.hp + feedHeal(ffx.heal));
        if (ffx.gold) run.gold += ffx.gold;
        if (ffx.intentCut) d.poisonCut += ffx.intentCut;
        if (ffx.refund) d.discardsLeft += ffx.refund;
        logLine('Feed combos: ' + combo.keys.map(function (k) {
          return F.comboByKeyAny(k).name;
        }).join(', ') + '.');
      }
      if (!fed) logLine('He pockets your discards. They are in his stash, face up.');
      await sleep(480);
    }
    if (vanish || thief) { /* hand already handled */ }
    if (G.selected.size) G.selected.clear();
    computeIntent();
    updateHUD();
    await drawTo(F.TUNE.handSize);
    G.phase = 'player';
    setBanner('YOUR TURN', 'Pick up to 5 cards');
    updateHUD();
    if (G.tutorial) tutorialAfter('discard');
  }

  function applyCursedFeed() {
    var d = G.duel;
    var spice = relicSet(G.run).spicebox ? 2 : 0;
    d.cursedCut += 4 + spice;
    var heal = d.dealer.gimmick === 'crumbtax' ? 1 : 2;
    G.run.hp = Math.min(G.run.maxHp, G.run.hp + heal);
    F.unlockAchievement('cursed');
    F.ui.floater('CURSED FEED', 68, 28, 30, '#b88aff');
    maybeTaunt('cursed');
    logLine('You fed him the Cursed Crumb: intent -' + (4 + spice) + ', you heal ' + heal + '.');
  }

  function removeFromHand(cards) {
    var ids = new Set(cards.map(function (c) { return c.id; }));
    G.duel.hand = G.duel.hand.filter(function (c) { return !ids.has(c.id); });
  }
  async function fadeOutCards(cards) {
    await Promise.all(cards.map(function (c) {
      var v = views.get(c.id);
      if (!v) return Promise.resolve();
      var y0 = v.group.position.y;
      return tween(300, function (k) {
        v.group.position.y = y0 - k * 0.5;
        v.group.scale.setScalar(1 - k * 0.25);
      }, easeInOut);
    }));
    cards.forEach(function (c) {
      var v = views.get(c.id);
      if (v) removeView(v);
    });
  }

  // Dealer strike with the reveal phase: his hand flips face up ~1.9s.
  async function dealerStrike() {
    var d = G.duel, run = G.run;
    if (d.over) return;
    computeIntent();
    var intent = d.intent;
    setBanner('DEALER STRIKES', intent.handName + ' for ' + intent.damage);
    el('intent-panel').classList.remove('pulse');
    await sleep(420);
    // Reveal: flip face up.
    setBanner('REVEAL', 'His hand is face up as he strikes', true);
    F.sound.flip(-0.2);
    layoutDealer(true, true);
    el('label-dealer-hand').textContent = 'Dealer hand · ' + d.dealerHand.length + ' revealed';
    await sleep(1050);
    var blocked = Math.min(d.block, intent.damage);
    var dealt = intent.damage - blocked;
    var perfect = d.block >= intent.damage && d.block - intent.damage <= 5 && intent.damage > 0;
    if (blocked > 0) {
      F.sound.block(0);
      F.ui.floater('Blocked ' + blocked, 50, 58, 28, '#7ae0a0');
    }
    if (perfect) {
      var heal = 2 + (familyCounts(run).guard ? 2 : 0);
      if (d.guardCards > 0 && d.guardCards <= 2) {
        heal += 2 + (charmSet(run).featherfan ? 3 : 0); // Feather Guard
        logLine('Feather Guard: a perfect block with almost nothing.');
      }
      run.hp = Math.min(run.maxHp, run.hp + heal);
      F.sound.perfect();
      F.hitstop(45);
      F.addTrauma(0.22);
      F.unlockAchievement('perfect');
      F.ui.floater('PERFECT GUARD +' + heal + ' HP', 50, 48, 34, '#7ae0a0');
      maybeTaunt('perfect');
      // Steal-back: take a card from his stash before you draw.
      if (d.stash.length && G.phase !== 'end') {
        var stolen = d.stash.pop();
        var sv = views.get(stolen.id);
        if (sv) { sv.zone = 'hand'; attachBuddy(sv); }
        d.hand.push(stolen);
        logLine('Perfect Guard: you steal a card back from his stash.');
        layoutStash();
      }
    }
    if (dealt > 0) {
      run.hp -= dealt;
      F.sound.hurt(dealt);
      F.hitstop(Math.min(90, 30 + dealt * 5));
      F.addTrauma(Math.min(1, dealt / 16));
      F.ui.floater('-' + dealt + ' HP', 50, 72, 32 + Math.min(20, dealt), '#ff7a6a');
      if (run.hp > 0 && run.hp <= 18) maybeTaunt('lowhp');
    } else if (!perfect) {
      logLine('Fully blocked. He glares at your wall.');
      maybeTaunt('guard');
    }
    // Cursed Crumb held through the strike: intent was +1 (already in mods
    // via hand check below for next turn), nothing extra here.
    if (d.block - intent.damage >= 10 && intent.damage > 0) {
      var overGold = 3 + (charmSet(run).piggyvault ? 4 : 0); // Overguard
      run.gold += overGold;
      F.ui.floater('Overguard +' + overGold + ' gold', 50, 44, 26, '#e8c85c');
      logLine('Overguard: your wall was so thick it paid ' + overGold + ' gold.');
    }
    d.block = 0; d.guardCards = 0;
    d.poisonCut = 0; d.tipCut = 0; d.cursedCut = 0; d.thiefBonus = 0;
    updateHUD();
    await sleep(850); // hold the reveal so both hands can be read
    if (run.hp <= 0) { await playerDown(dealt >= 20 ? 'One huge strike ended the run.' : 'The dealer ate well tonight.'); return; }
    if (run.mode === 'puzzle' && d.turn >= 4 && d.dealerHp > 0) {
      await playerDown('Four turns gone. The Auditor closes the book.');
      return;
    }
    // His played hand leaves; he draws again (stash first), face down.
    var played = d.dealerHand.slice();
    d.dealerHand = [];
    await fadeOutCards(played);
    dealerDraw();
    // Auditor phase 2 + rotating weakness.
    if (d.dealer.gimmick === 'audit' && !d.phase2 && d.dealerHp < d.dealerMax / 2) {
      d.phase2 = true;
      maybeTaunt('phase2');
      F.ui.toast('<b>PHASE 2</b> · The Auditor rotates his weakness every turn.');
    }
    if (d.phase2 && d.dealer.gimmick === 'audit') {
      var idx = F.SUITS.indexOf(d.weakNow);
      d.weakNow = F.SUITS[(idx + 1) % 4];
    }
    d.turn++;
    run.stats.turns++;
    computeIntent();
    el('label-dealer-hand').textContent = 'Dealer hand · ' + d.dealerHand.length + ' face down';
    setBanner('YOUR TURN', 'Pick up to 5 cards');
    el('intent-panel').classList.add('pulse');
    G.phase = 'player';
    updateHUD();
    if (G.tutorial) tutorialAfter('strike');
  }

  async function duelWon(scored) {
    var d = G.duel, run = G.run;
    d.over = true;
    G.phase = 'anim';
    setBanner('DEALER DOWN', d.dealer.name + ' leaves the table');
    F.sound.win();
    F.ringBell();
    F.chipBurst(new THREE.Vector3(0, 1, -1.6), 40);
    var overkill = Math.max(0, -d.dealerHp);
    var goldCap = relicSet(run).beak ? 10 : F.TUNE.goldCap;
    var gold = Math.min(goldCap, overkill);
    run.gold += gold;
    run.stats.wins++;
    run.stats.streak++;
    run.stats.bestStreak = Math.max(run.stats.bestStreak, run.stats.streak);
    F.meta.album[d.dealer.id] = (F.meta.album[d.dealer.id] || 0) + 1;
    F.saveMeta();
    var coins = (F.TUNE.coinDuelWin + gold * 2) * (run.mode === 'gauntlet' ? 2 : 1);
    run.coinsEarned += coins;
    F.addCoins(coins, 'duel');
    logLine('Won. Overkill gold +' + gold + ', coins +' + coins + '.');
    if (d.dealer.id === 'house') F.unlockAchievement('housebreaker');
    // Wager settle.
    if (run.wager) {
      if (d.turn <= F.TUNE.wagerTurns) {
        run.gold += F.TUNE.wagerPay;
        F.unlockAchievement('roller');
        F.ui.toast('<b>Wager won</b> · +' + F.TUNE.wagerPay + ' gold');
      } else {
        F.ui.toast('Wager lost. Too slow, says the house.');
      }
      run.wager = false;
    }
    // Loan settle.
    if (run.loan > 0) {
      if (run.gold >= F.TUNE.loanRepay) {
        run.gold -= F.TUNE.loanRepay;
        run.loan = 0;
        F.ui.toast('Loan repaid. The shark swims off.');
      }
    }
    // Bank interest on held gold.
    var interest = Math.min(relicSet(run).velvetledger ? 6 : 3,
      Math.floor(run.gold * (relicSet(run).velvetledger ? 0.2 : 0.1)));
    if (interest > 0) run.gold += interest;
    updateHUD();
    await sleep(1100);
    if (G.tutorial) { tutorialAfter('won'); return; }
    var ladder = ladderFor(run.mode);
    var isLast = run.mode !== 'endless' && run.duelIndex >= ladder.length - 1;
    if (isLast) { await runWon(); return; }
    // Heal + event + reward pick.
    var healAmt = (run.mode === 'gauntlet' ? 0 : F.TUNE.healBetween) +
      (charmSet(run).secondhelp ? 6 : 0) +
      (charmSet(run).ladle ? 3 : 0) + (familyCounts(run).guard ? 4 : 0) -
      (run.ascension >= 3 ? 8 : 0);
    run.hp = Math.min(run.maxHp, run.hp + Math.max(0, healAmt));
    var event = rollEvent(run);
    run.duelIndex++;
    if (run.mode === 'endless' && run.duelIndex % ladder.length === 0 && run.duelIndex > 0) {
      F.unlockAchievement('endless');
      F.ui.toast('<b>Endless loop cleared.</b> Dealers return hungrier (+25% HP).');
    }
    showRewardScreen(event);
  }

  function rollEvent(run) {
    var rng = run.rng;
    var events = [
      { id: 'gold', text: '<b>Loose chips</b> · Someone left 6 gold under the felt. Yours now.',
        apply: function () { run.gold += 6; } },
      { id: 'heal', text: '<b>Kitchen kindness</b> · A warm broth finds you. Heal 5.',
        apply: function () { run.hp = Math.min(run.maxHp, run.hp + 5); } },
      { id: 'iou', text: '<b>Cursed IOU</b> · Sign here: -5 max HP, +14 gold. The ink is warm.',
        apply: function () { run.maxHp -= 5; run.hp = Math.min(run.hp, run.maxHp); run.gold += 14; } },
      { id: 'rattled', text: '<b>Rattled</b> · The next dealer heard about you. They start 6 HP down.',
        apply: function () { run.rattledNext = 6; } },
      { id: 'loan', text: '<b>Loan shark</b> · A fin circles: borrow 20 gold, repay 26 after the next duel, or intent +2.',
        apply: function () { run.gold += F.TUNE.loanGold; run.loan = F.TUNE.loanGold; } },
      { id: 'foilgift', text: '<b>Foil gift</b> · A regular slips you a foil face card for your deck.',
        apply: function () {
          run.extraCards.push(F.makeCard(11 + Math.floor(rng() * 3),
            F.SUITS[Math.floor(rng() * 4)], { foil: true }));
        } },
      { id: 'stranger', text: '<b>Stranger charm</b> · A hooded regular presses a charm into your hand. No charge.',
        apply: function () {
          var pool = F.CHARMS.filter(function (c) { return run.charms.indexOf(c.id) < 0; });
          if (pool.length) {
            var gift = pool[Math.floor(rng() * pool.length)];
            run.charms.push(gift.id);
            if (gift.id === 'ironplate') { run.maxHp += 10; run.hp += 10; }
          }
        } },
      { id: 'heavymeal', text: '<b>Heavy meal</b> · Heal 12 now, but you start the next duel one discard down.',
        apply: function () {
          run.hp = Math.min(run.maxHp, run.hp + 12);
          run.discardPenaltyNext = 1;
        } },
      { id: 'freesmith', text: '<b>Back-room smith</b> · Your weakest suit gets +2 chips, on the house.',
        apply: function () {
          var suit = F.SUITS[Math.floor(rng() * 4)];
          run.smith[suit] = Math.min(6, (run.smith[suit] || 0) + 2);
        } },
    ];
    var ev = events[Math.floor(rng() * events.length)];
    ev.apply();
    return ev;
  }

  function showRewardScreen(event) {
    var run = G.run;
    G.phase = 'reward';
    var isBossPick = run.duelIndex === 4 || run.duelIndex === 8;
    var rng = run.rng;
    function rollPicks() {
      var picks = [];
      if (isBossPick) {
        var pool = F.RELICS.filter(function (r) { return run.relics.indexOf(r.id) < 0; });
        F.shuffle(pool, rng);
        picks = pool.slice(0, 3).map(function (r) { return { kind: 'relic', id: r.id }; });
      } else {
        var cpool = F.CHARMS.filter(function (c) { return run.charms.indexOf(c.id) < 0; });
        F.shuffle(cpool, rng);
        picks = cpool.slice(0, 3).map(function (c) { return { kind: 'charm', id: c.id }; });
      }
      return picks;
    }
    var shopState = { wager: run.wager, tipped: false, sculpted: false,
      bribed: false, trained: false };
    var currentPicks = rollPicks();
    function render() {
      F.ui.showReward({
        title: isBossPick ? 'TAKE A RELIC' : 'PICK A CHARM',
        sub: 'Dealer ' + run.duelIndex + ' of ' + ladderFor(run.mode).length +
          ' down. Next seat is already warm.',
        eventText: event ? event.text : '',
        picks: currentPicks,
        ownedCharms: run.charms,
        gold: run.gold, hp: run.hp, maxHp: run.maxHp,
        shop: {
          wager: shopState.wager, tipped: shopState.tipped, sculpted: shopState.sculpted,
          bribed: shopState.bribed, trained: shopState.trained,
          onHeal: function () {
            if (run.gold < F.TUNE.shopHeal) return;
            run.gold -= F.TUNE.shopHeal;
            run.hp = Math.min(run.maxHp, run.hp + 15);
            F.sound.buy(); render();
          },
          onDiscard: function () {
            if (run.gold < F.TUNE.shopDiscard) return;
            run.gold -= F.TUNE.shopDiscard;
            run.extraDiscardNext += 1;
            F.sound.buy(); render();
          },
          onSmith: function (suit) {
            if (run.gold < F.TUNE.shopSmith) return;
            if ((run.smith[suit] || 0) >= 6) { F.ui.toast('That suit is fully smithed (+6).'); return; }
            run.gold -= F.TUNE.shopSmith;
            run.smith[suit] = (run.smith[suit] || 0) + 2;
            F.sound.buy();
            F.ui.toast('Smith: ' + F.SUIT_NAME[suit] + ' now +' + run.smith[suit] + ' chips.');
            render();
          },
          onWager: function () {
            if (run.gold < F.TUNE.wagerStake || shopState.wager) return;
            run.gold -= F.TUNE.wagerStake;
            run.wager = true; shopState.wager = true;
            F.sound.chips(3, 0); render();
          },
          onTip: function () {
            if (run.gold < F.TUNE.tipCost || shopState.tipped) return;
            run.gold -= F.TUNE.tipCost;
            run.tipNext = true; shopState.tipped = true;
            F.sound.chip(0); render();
          },
          onSculpt: function (kind) {
            if (run.gold < F.TUNE.sculptCost || shopState.sculpted || run.sculptCount >= 2) return;
            run.gold -= F.TUNE.sculptCost;
            shopState.sculpted = true;
            run.sculptCount++;
            if (kind === 'add') {
              var suits = F.SUITS;
              var face = F.makeCard(11 + Math.floor(rng() * 3),
                suits[Math.floor(rng() * 4)], { foil: true });
              run.extraCards.push(face);
              F.ui.toast('Sculpt: a foil face card joins your deck.');
            } else {
              // Remove the lowest plain card from future decks.
              var lowest = null;
              for (var r = 2; r <= 6 && !lowest; r++) {
                for (var si = 0; si < 4; si++) {
                  var probe = { rank: r, suit: F.SUITS[si] };
                  var key = probe.rank + probe.suit;
                  if (!run.sculptRemoved[key]) { lowest = key; break; }
                }
              }
              if (lowest) run.sculptRemoved[lowest] = true;
              F.ui.toast('Sculpt: your lowest card leaves the deck.');
            }
            F.sound.buy(); render();
          },
          onBribe: function () {
            if (run.gold < F.TUNE.bribeCost || shopState.bribed) return;
            run.gold -= F.TUNE.bribeCost;
            run.bribeNext = true; shopState.bribed = true;
            F.sound.buy();
            F.ui.toast('Bribed: next duel intent -3 and +1 discard.');
            render();
          },
          onTrain: function () {
            if (run.gold < F.TUNE.trainCost || shopState.trained) return;
            run.gold -= F.TUNE.trainCost;
            run.maxHp += 5; run.hp = Math.min(run.maxHp, run.hp + 5);
            shopState.trained = true;
            F.sound.buy();
            F.ui.toast('Trained: +5 max HP.');
            render();
          },
          onReroll: function () {
            if (run.gold < F.TUNE.shopReroll) return;
            run.gold -= F.TUNE.shopReroll;
            currentPicks = rollPicks();
            F.sound.click(); render();
          },
        },
        onPick: function (pick) {
          if (pick.kind === 'relic') {
            run.relics.push(pick.id);
            F.unlockAchievement('relic');
          } else {
            run.charms.push(pick.id);
            if (pick.id === 'ironplate') {
              run.maxHp += 10;
              run.hp = Math.min(run.maxHp, run.hp + 10);
            }
          }
          F.sound.buy();
          F.ui.hideScreens();
          startDuel().then(function () {
            if (run.rattledNext) {
              G.duel.dealerHp -= run.rattledNext;
              run.rattledNext = 0;
              updateHUD();
            }
          });
        },
      });
    }
    render();
  }

  async function runWon() {
    var run = G.run;
    G.phase = 'end';
    run.coinsEarned += F.TUNE.coinRunWin;
    F.addCoins(F.TUNE.coinRunWin, 'run');
    recordRunOnce(true);
    F.sound.win();
    F.chipBurst(new THREE.Vector3(0, 1.2, -0.5), 60);
    await sleep(700);
    el('hud').classList.remove('on');
    F.ui.showEnd({
      win: true,
      title: run.mode === 'puzzle' ? 'PUZZLE SOLVED' : 'THE HOUSE STARVES',
      sub: run.mode === 'bossrush'
        ? 'Four gimmick dealers, four empty plates. Beautifully rude.'
        : 'Twelve dealers fed nothing but their own discards. You take the house.',
      stats: endStats(run),
      coinsEarned: run.coinsEarned,
      dealersBeaten: ladderFor(run.mode).length,
    });
  }

  async function playerDown(reason) {
    var run = G.run, d = G.duel;
    if (G.tutorial) { tutorialDeath(); return; }
    // Second Wind relic, then Revive Token.
    if (relicSet(run).wind && !run.secondWindUsed) {
      run.secondWindUsed = true;
      run.hp = 1;
      F.ui.toast('<b>Second Wind</b> · You refuse to fall. 1 HP.');
      F.sound.perfect();
      updateHUD();
      await afterSurvive();
      return;
    }
    if ((F.meta.inventory['revive-token'] || 0) > 0 && run.mode !== 'puzzle' && !run.reviveUsed) {
      run.reviveUsed = true;
      F.meta.inventory['revive-token']--;
      F.saveMeta();
      run.hp = 30;
      F.ui.toast('<b>Revive Token</b> · Back on your feet at 30 HP.');
      F.sound.win();
      F.chipBurst(new THREE.Vector3(0, 0.8, 1.6), 30);
      updateHUD();
      await afterSurvive();
      return;
    }
    G.phase = 'end';
    d.over = true;
    setBanner('YOU FALL', d.dealer.name + ' keeps your seat warm');
    F.sound.lose();
    F.addTrauma(0.6);
    var coins = run.stats.wins * 10;
    run.coinsEarned += coins;
    if (coins) F.addCoins(coins, 'run');
    recordRunOnce(false);
    await sleep(1300);
    el('hud').classList.remove('on');
    F.ui.showEnd({
      win: false,
      title: 'THE DEALER EATS',
      sub: reason + ' ' + d.dealer.name + ' pockets your last discards and smiles.',
      stats: endStats(run),
      coinsEarned: run.coinsEarned,
      dealersBeaten: run.stats.wins,
    });
  }
  async function afterSurvive() {
    var d = G.duel;
    var played = d.dealerHand.slice();
    d.dealerHand = [];
    await fadeOutCards(played);
    dealerDraw();
    d.turn++;
    computeIntent();
    setBanner('YOUR TURN', 'Still standing. Pick up to 5 cards');
    G.phase = 'player';
    updateHUD();
  }
  function endStats(run) {
    return [
      { num: run.stats.wins, label: 'DEALERS BEATEN' },
      { num: run.stats.damage, label: 'TOTAL DAMAGE' },
      { num: run.stats.feasts, label: 'FULL FEASTS' },
      { num: run.stats.bestStreak, label: 'BEST STREAK' },
    ];
  }
  function recordRunOnce(won) {
    var run = G.run;
    if (run.recorded || G.tutorial) return;
    run.recorded = true;
    F.recordRun({
      wins: run.stats.wins, damage: run.stats.damage, feasts: run.stats.feasts,
      mode: run.mode, seed: run.seed, streak: run.stats.bestStreak,
      date: F.todayStr(), won: won,
    });
  }

  function canAct() {
    return G.phase === 'player' && !G.busy && G.duel && !G.duel.over;
  }
  function maybeTaunt(kind) {
    var lines = F.TAUNTS[kind];
    if (!lines) return;
    if (Math.random() < 0.75) {
      F.ui.taunt(lines[Math.floor(Math.random() * lines.length)]);
    }
  }

  // ---------- HUD ----------
  function setBanner(main, sub, reveal) {
    el('banner-main').textContent = main;
    el('banner-sub').textContent = sub || '';
    el('banner').className = reveal ? 'reveal' : '';
    el('banner').style.display = G.tutorial ? 'none' : '';
  }
  function logLine(text) { el('log-line').textContent = text; }
  F.game.log = logLine;

  function hpBar(fillId, ghostId, hp, max) {
    var pct = Math.max(0, Math.min(100, (hp / max) * 100));
    el(fillId).style.width = pct + '%';
    var ghost = el(ghostId);
    setTimeout(function () { ghost.style.width = pct + '%'; }, 380);
    ghost.style.transition = 'width 0.85s ease';
  }
  function updateDealerPanel() {
    var d = G.duel;
    if (!d) return;
    var dealer = d.dealer;
    el('dealer-portrait').src = 'dealers/' + dealer.id + '.svg';
    el('dealer-portrait').className = F.meta.equipped.frame === 'none'
      ? '' : 'frame-' + F.meta.equipped.frame;
    el('dealer-name').textContent = dealer.name;
    el('dealer-title').textContent = dealer.title;
  }
  function updateHUD() {
    var d = G.duel, run = G.run;
    if (!d || !run) return;
    updateDealerPanel();
    hpBar('dealer-hp-fill', 'dealer-hp-ghost', d.dealerHp, d.dealerMax);
    el('dealer-hp-text').textContent = Math.max(0, d.dealerHp) + ' / ' + d.dealerMax;
    hpBar('player-hp-fill', 'player-hp-ghost', run.hp, run.maxHp);
    el('player-hp-text').textContent = Math.max(0, run.hp) + ' / ' + run.maxHp;
    el('stat-gold').textContent = run.gold;
    el('stat-coins').textContent = F.meta.coins;
    el('stat-discards').textContent = d.discardsLeft;
    var intent = d.intent || computeIntent();
    el('intent-hand').textContent = intent.handName;
    el('intent-damage').innerHTML = intent.damage + '<small> dmg</small>';
    var gimmickNote = '';
    if (d.dealer.gimmick === 'suitlock') {
      gimmickNote = d.lockedSuit
        ? 'Suit Lock: ' + F.SUIT_NAME[d.lockedSuit] + ' chips halved'
        : 'Suit Lock: play one suit too often and it halves';
    } else if (d.dealer.gimmick === 'thief') {
      gimmickNote = d.thiefUsed ? 'Discard Thief: spent' : 'Discard Thief: first discard stolen';
    } else if (d.dealer.gimmick === 'mirror') {
      gimmickNote = 'Mirror Chain: intent +' + (relicSet(run).mask ? 0 : d.chain) + ' from your chain';
    } else if (d.dealer.gimmick === 'crumbtax') {
      gimmickNote = 'Crumb Tax: feed heals are halved';
    } else if (d.dealer.gimmick === 'luck') {
      gimmickNote = 'Lucky Third: intent +3 every third turn' +
        (d.turn % 3 === 0 ? ' (this turn)' : '');
    } else if (d.dealer.gimmick === 'confess') {
      gimmickNote = 'Confession: guarding doubles her Hunger';
    } else if (d.dealer.gimmick === 'interest') {
      gimmickNote = 'Interest Tax: 20+ gold held, intent +2';
    } else if (d.dealer.gimmick === 'thorns') {
      gimmickNote = 'Thorns: playing five cards costs you 2 HP';
    } else if (d.dealer.gimmick === 'houseedge') {
      gimmickNote = 'House Edge: weakness bonus is halved';
    } else if (d.dealer.gimmick === 'audit') {
      gimmickNote = 'Gold Tithe 10' + (d.phase2 ? ' · PHASE 2, weakness rotates' : ' · phase 2 under half HP');
    }
    el('dealer-meta').innerHTML =
      '<span class="weak">Weak to ' + F.suitIcon(d.weakNow) + ' ' + F.SUIT_NAME[d.weakNow] +
      ' (+25%)</span>' + (gimmickNote ? '<br>' + gimmickNote : '');
    el('intent-sub').textContent =
      'Your block ' + d.block + ' · Stash ' + d.stash.length + ' face up, drawn first' +
      (d.hunger ? ' · Hunger +' + d.hunger : '');
    el('label-stash').textContent = 'Dealer stash · ' + d.stash.length + ' face up';
    el('label-deck').textContent = 'Your deck · ' + d.deck.length;
    // Chain pips.
    var cap = 3 + (charmSet(run).metronome ? 1 : 0);
    if (relicSet(run).hourglass) cap = Math.max(2, cap - 1);
    var pips = '';
    for (var i = 0; i < cap; i++) {
      pips += '<span class="chain-pip' + (i < d.chain ? ' on' : '') + '"></span>';
    }
    el('chain-pips').innerHTML = pips;
    var armed = d.chain >= cap;
    el('chain-row').className = armed ? 'armed' : '';
    el('chain-note').textContent = armed
      ? 'FULL FEAST armed'
      : d.lastTier === null
        ? 'play a hand to start'
        : 'next tier at least ' + F.HANDS[d.lastTier].name;
    // Charm icons.
    el('charm-row').innerHTML = run.charms.map(function (id) {
      var c = F.charmById(id);
      return '<div class="charm-ic" title="' + c.name + ': ' + c.desc + '">' +
        F.glyphIcon(c.icon) + '</div>';
    }).join('') + run.relics.map(function (id) {
      var r = F.relicById(id);
      return '<div class="charm-ic relic" title="' + r.name + ': ' + r.desc + '">' +
        F.glyphIcon(r.icon) + '</div>';
    }).join('');
    var flags = [];
    if (run.mode !== 'ladder') flags.push(run.mode);
    if (run.ascension) flags.push('Asc ' + run.ascension);
    if (run.wager) flags.push('wager live');
    if (run.loan > 0) flags.push('loan ' + run.loan);
    var smithBits = Object.keys(run.smith).map(function (s) {
      return F.SUIT_NAME[s] + ' +' + run.smith[s];
    });
    if (smithBits.length) flags.push('smith ' + smithBits.join(', '));
    el('player-flags').textContent = flags.join(' · ');
    updatePreview();
  }

  function updatePreview() {
    var cards = selectedCards();
    var main = el('preview-main');
    var detail = el('preview-detail');
    var pill = el('guard-pill');
    var playBtn = el('btn-play'), guardBtn = el('btn-guard'), discardBtn = el('btn-discard');
    var act = canAct();
    playBtn.disabled = !act || !cards.length;
    guardBtn.disabled = !act || !cards.length;
    discardBtn.disabled = !act || !cards.length || G.duel.discardsLeft <= 0;
    if (!cards.length) {
      main.textContent = 'Pick cards to see your damage';
      detail.textContent = 'Play for damage, Guard to block, Discard to dig - but discards feed the dealer.';
      pill.style.display = 'none';
      return;
    }
    var scored = F.scorePlay(cards, scoreCtx());
    var guard = F.guardValue(cards, scoreCtx());
    var intent = G.duel.intent || computeIntent();
    var perfect = guard >= intent.damage && guard - intent.damage <= 5 && intent.damage > 0;
    main.innerHTML = esc(scored.def.name).toUpperCase() +
      ' &rarr; <span class="dmg">' + scored.damage + ' damage</span>';
    pill.style.display = 'inline-block';
    pill.textContent = 'Guard ' + guard + (perfect ? ' · PERFECT' : '');
    pill.className = perfect ? 'perfect' : '';
    pill.id = 'guard-pill';
    var bits = [scored.chips + ' chips x ' + scored.mult + ' mult'];
    scored.notes.forEach(function (n) { bits.push(n); });
    if (F.meta.settings.suitLabels) {
      bits.push(cards.map(function (c) {
        return F.rankLabel(c.rank) + ' of ' + F.SUIT_NAME[c.suit];
      }).join(', '));
    }
    detail.textContent = bits.join(' · ');
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  // ---------- selection + input ----------
  function toggleSelect(card) {
    if (!canAct()) return;
    if (G.selected.has(card.id)) {
      G.selected.delete(card.id);
      F.sound.deselect(0);
    } else {
      if (G.selected.size >= 5) {
        F.sound.error();
        logLine('Five cards max. Even greed has rules here.');
        return;
      }
      G.selected.add(card.id);
      var v = views.get(card.id);
      if (v) v.pop = 0.55;
      F.sound.select(0);
    }
    layoutHand(true);
    updatePreview();
    if (G.tutorial) tutorialSelectionChanged();
  }

  function bindInput(canvas) {
    var raycaster = new THREE.Raycaster();
    var pointer = new THREE.Vector2();
    var hoverQueued = false;
    function pick(ev) {
      pointer.x = (ev.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -(ev.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(pointer, F.table.camera);
      var meshes = [];
      if (G.duel) {
        G.duel.hand.forEach(function (c) {
          var v = views.get(c.id);
          if (v) v.group.children.forEach(function (m) { if (m.isMesh) meshes.push(m); });
        });
      }
      var hits = raycaster.intersectObjects(meshes, false);
      if (!hits.length) return null;
      var obj = hits[0].object;
      while (obj && !obj.userData.view) obj = obj.parent;
      return obj ? obj.userData.view : null;
    }
    canvas.addEventListener('pointerdown', function (ev) {
      F.sound.unlock();
      if (G.phase !== 'player') return;
      var view = pick(ev);
      if (view) toggleSelect(view.card);
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (ev.pointerType !== 'mouse' || hoverQueued) return;
      hoverQueued = true;
      requestAnimationFrame(function () {
        hoverQueued = false;
        if (G.phase !== 'player') { G.hoverId = null; return; }
        var view = pick(ev);
        G.hoverId = view ? view.card.id : null;
        canvas.style.cursor = view ? 'pointer' : 'default';
      });
    });
    document.addEventListener('keydown', function (ev) {
      var key = ev.key.toLowerCase();
      if (key === 'escape') {
        if (F.ui.playbookOpen()) { F.ui.hidePlaybook(); return; }
        return;
      }
      if (G.phase !== 'player') return;
      if (key === 'p' || key === 'enter') doPlay();
      else if (key === 'g') doGuard();
      else if (key === 'd') doDiscard();
      else if (key === 'b') F.ui.showPlaybook(G.run);
      else if (key === 's') sortHand();
      else if (/^[1-8]$/.test(key)) {
        var card = G.duel.hand[+key - 1];
        if (card) toggleSelect(card);
      }
    });
    el('btn-play').addEventListener('click', function () { F.sound.unlock(); doPlay(); });
    el('btn-guard').addEventListener('click', function () { F.sound.unlock(); doGuard(); });
    el('btn-discard').addEventListener('click', function () { F.sound.unlock(); doDiscard(); });
    el('btn-playbook').addEventListener('click', function () {
      F.sound.click();
      F.ui.showPlaybook(G.run);
      if (G.tutorial) tutorialPlaybookOpened();
    });
    el('btn-sort').addEventListener('click', function () { sortHand(); });
    el('btn-quit').addEventListener('click', function () {
      F.sound.click();
      quitToMenu();
    });
    window.addEventListener('resize', function () { F.resizeTable(); });
  }
  function sortHand() {
    if (!G.duel) return;
    var order = { spades: 0, hearts: 1, diamonds: 2, clubs: 3 };
    G.duel.hand.sort(function (a, b) {
      return order[a.suit] - order[b.suit] || b.rank - a.rank;
    });
    F.sound.slide(0);
    layoutHand(true);
  }
  function quitToMenu() {
    G.phase = 'menu';
    G.tutorial = null;
    el('guide').classList.remove('on');
    el('hud').classList.remove('on');
    F.ui.hideTaunt();
    setupIdleTable();
    F.ui.showMenu();
  }

  // Idle table behind the menu: a fanned hand + face-down dealer hand.
  function setupIdleTable() {
    clearViews();
    G.duel = null;
    G.selected.clear();
    var rng = F.makeRng(20261218);
    var deck = F.buildPlayerDeck(rng);
    var show = [
      F.makeCard(14, 'spades'), F.makeCard(13, 'hearts'), F.makeCard(12, 'hearts'),
      F.makeCard(11, 'hearts'), F.makeCard(10, 'hearts'), F.makeCard(14, 'diamonds'),
      F.makeCard(9, 'clubs'), F.makeCard(7, 'spades'),
    ];
    show.forEach(function (card, i) {
      var v = makeView(card, 'hand');
      var slot = F.slots.playerHand(i, show.length);
      v.group.position.copy(slot.pos);
      v.group.rotation.set(slot.rotX, 0, slot.rotZ);
      v.flipY = 0;
      v.basePos.copy(slot.pos); v.baseRotX = slot.rotX; v.baseRotZ = slot.rotZ;
    });
    for (var j = 0; j < 5; j++) {
      var dc = deck.pop();
      var dv = makeView(dc, 'dealer');
      var dslot = F.slots.dealerHand(j, 5);
      dv.group.position.copy(dslot.pos);
      dv.group.rotation.set(dslot.rotX, Math.PI, dslot.rotZ);
      dv.flipY = Math.PI;
      dv.basePos.copy(dslot.pos); dv.baseRotX = dslot.rotX; dv.baseRotZ = dslot.rotZ;
    }
    F.refreshPiles(40, 0);
  }

  // ---------- tutorial ----------
  var TUT_STEPS = [
    { text: 'Hey, sit down. I am <b>Pip</b>. Your hand is face up, mine stays face down - ' +
      'but my <b>intent</b> up top is honest, and my hand flips open when I strike.',
      next: true },
    { text: 'See the two <b>Kings</b>? Click both of them. A pair is a fine first bite.',
      select: function (cards) {
        return cards.length === 2 && cards.every(function (c) { return c.rank === 13; });
      } },
    { text: 'Damage is <b>Chips x Mult</b>. Card points live in the <b>Playbook</b> - ' +
      'open it, peek, then press <b>PLAY</b>.',
      action: 'play', needPlaybook: true },
    { text: 'Careful now. Discard the three <b>Hearts</b> to dig - but discards feed me. ' +
      'Watch where they land.',
      action: 'discard',
      select: function (cards) {
        return cards.length === 3 && cards.every(function (c) { return c.suit === 'hearts'; });
      } },
    { text: 'See my <b>stash</b>, face up on the right? I draw from it first. ' +
      'You just handed me three Hearts. Generous.',
      next: true },
    { text: 'My intent says <b>5 damage</b>. Guard with the <b>2 and 3</b> - block 5 ' +
      'almost exactly and that is a <b>Perfect Guard</b>.',
      action: 'guard',
      select: function (cards) {
        var ranks = cards.map(function (c) { return c.rank; }).sort();
        return cards.length === 2 && ranks[0] === 2 && ranks[1] === 3;
      } },
    { text: 'Now finish me. Select all five <b>Hearts</b> - a Flush, and Hearts are my ' +
      '<b>weakness</b>. Press PLAY.',
      action: 'play',
      select: function (cards) {
        return cards.length === 5 && cards.every(function (c) { return c.suit === 'hearts'; });
      } },
    { text: 'You win, take a <b>charm</b>. Charms bend the rules in your favour, ' +
      'one pick after every duel.',
      charm: true },
  ];
  function tutCard(rank, suit) { return F.makeCard(rank, suit); }
  async function startTutorial() {
    F.ui.hideScreens();
    clearViews();
    G.selected.clear();
    var run = newRun('ladder', 424242, 0);
    run.hp = 60; run.maxHp = 80;
    G.run = run;
    var pip = Object.assign({}, F.DEALERS[0], { hp: 40, maxHp: 40 });
    G.duel = {
      dealer: pip, dealerHp: 40, dealerMax: 40,
      hand: [tutCard(13, 'spades'), tutCard(13, 'diamonds'), tutCard(9, 'hearts'),
             tutCard(6, 'hearts'), tutCard(4, 'hearts'), tutCard(11, 'clubs'),
             tutCard(8, 'spades'), tutCard(5, 'diamonds')],
      dealerHand: [tutCard(7, 'clubs'), tutCard(7, 'spades'), tutCard(6, 'diamonds'),
                   tutCard(6, 'clubs'), tutCard(2, 'spades')],
      stash: [], deck: F.buildPlayerDeck(F.makeRng(99)),
      dealerDeck: F.buildDealerDeck(F.makeRng(98)),
      discardsLeft: 3, chain: 0, lastTier: null, lastHandKey: null, plays: 0, hunger: 0,
      poisonCut: 0, tipCut: 0, cursedCut: 0, block: 0, turn: 1,
      intent: null, weakNow: 'hearts', lockedSuit: null, suitPlayed: {},
      thiefUsed: false, thiefBonus: 0, titheDebt: 0, phase2: false,
      loanDue: false, feedRefundUsed: false, magnetUsed: false, over: false,
    };
    G.tutorial = { step: 0, playbookOpened: false };
    G.phase = 'anim';
    el('hud').classList.add('on');
    el('guide').classList.add('on');
    updateDealerPanel();
    setBanner('', '');
    // Deal the scripted hand.
    var jobs = [];
    G.duel.hand.forEach(function (card, i) {
      var v = makeView(card, 'hand');
      v.group.position.copy(F.slots.deckPos);
      v.group.rotation.set(-0.4, Math.PI, 0);
      v.flipY = Math.PI;
      jobs.push(moveTo(v, F.slots.playerHand(i, 8), 520, 0, i * 70));
    });
    G.duel.dealerHand.forEach(function (card, i) {
      var v = makeView(card, 'dealer');
      v.group.position.copy(F.slots.dealerDeckPos);
      v.group.rotation.set(-0.5, Math.PI, 0);
      v.flipY = Math.PI;
      jobs.push(moveTo(v, F.slots.dealerHand(i, 5), 520, Math.PI, 300 + i * 70));
    });
    F.refreshPiles(G.duel.deck.length, 0);
    computeIntent();
    updateHUD();
    await Promise.all(jobs);
    G.phase = 'player';
    showGuideStep();
  }
  function showGuideStep() {
    var tut = G.tutorial;
    if (!tut) return;
    var step = TUT_STEPS[tut.step];
    el('guide-step').textContent = 'TUTORIAL · STEP ' + (tut.step + 1) + ' OF 8';
    el('guide-text').innerHTML = step.text;
    el('guide-dots').innerHTML = TUT_STEPS.map(function (_, i) {
      return '<span class="guide-dot' + (i <= tut.step ? ' done' : '') + '"></span>';
    }).join('');
    el('guide-next').style.display = step.next ? '' : 'none';
    el('btn-playbook').classList.toggle('glow', !!step.needPlaybook && !tut.playbookOpened);
    el('btn-play').classList.toggle('glow', step.action === 'play');
    el('btn-guard').classList.toggle('glow', step.action === 'guard');
    el('btn-discard').classList.toggle('glow', step.action === 'discard');
    updatePreview();
  }
  function tutAdvance() {
    var tut = G.tutorial;
    if (!tut) return;
    tut.step++;
    if (tut.step >= TUT_STEPS.length) { tutFinish(); return; }
    if (tut.step === 6) {
      // Script the flush hand + low dealer HP for the kill.
      G.duel.dealerHp = 26;
      setTutorialHand([tutCard(14, 'hearts'), tutCard(12, 'hearts'), tutCard(11, 'hearts'),
                       tutCard(9, 'hearts'), tutCard(6, 'hearts'), tutCard(4, 'clubs'),
                       tutCard(3, 'spades'), tutCard(8, 'diamonds')]);
    }
    if (tut.step === 5) {
      // Reset Pip's hand to the scripted two pair: intent exactly 5.
      G.duel.dealerHand.forEach(function (c) {
        var v = views.get(c.id);
        if (v) removeView(v);
      });
      G.duel.dealerHand = [tutCard(7, 'clubs'), tutCard(7, 'spades'),
        tutCard(6, 'diamonds'), tutCard(6, 'clubs'), tutCard(2, 'spades')];
      G.duel.dealerHand.forEach(function (card, i) {
        var v = makeView(card, 'dealer');
        var slot = F.slots.dealerHand(i, 5);
        v.group.position.copy(slot.pos);
        v.group.rotation.set(slot.rotX, Math.PI, slot.rotZ);
        v.flipY = Math.PI;
        v.basePos.copy(slot.pos); v.baseRotX = slot.rotX; v.baseRotZ = slot.rotZ;
      });
      computeIntent();
      setTutorialHand([tutCard(2, 'clubs'), tutCard(3, 'diamonds'), tutCard(10, 'spades'),
                       tutCard(7, 'hearts'), tutCard(5, 'clubs'), tutCard(9, 'diamonds'),
                       tutCard(4, 'spades'), tutCard(6, 'clubs')]);
    }
    if (tut.step === 7) {
      showTutorialCharm();
    }
    showGuideStep();
    updateHUD();
  }
  function setTutorialHand(cards) {
    G.duel.hand.forEach(function (c) {
      var v = views.get(c.id);
      if (v) removeView(v);
    });
    G.selected.clear();
    G.duel.hand = cards;
    cards.forEach(function (card, i) {
      var v = makeView(card, 'hand');
      var slot = F.slots.playerHand(i, cards.length);
      v.group.position.copy(slot.pos);
      v.group.rotation.set(slot.rotX, 0, slot.rotZ);
      v.flipY = 0;
      v.basePos.copy(slot.pos); v.baseRotX = slot.rotX; v.baseRotZ = slot.rotZ;
    });
  }
  function tutorialGate(action, cards) {
    var tut = G.tutorial;
    var step = TUT_STEPS[tut.step];
    if (step.action !== action) {
      F.sound.error();
      logLine('One thing at a time. Follow the guide up top.');
      return false;
    }
    if (step.needPlaybook && !tut.playbookOpened) {
      F.sound.error();
      logLine('Open the Playbook first. It glows for a reason.');
      return false;
    }
    if (step.select && !step.select(cards)) {
      F.sound.error();
      logLine('Not those cards. The guide names the right ones.');
      return false;
    }
    return true;
  }
  function tutorialSelectionChanged() {
    var tut = G.tutorial;
    if (!tut) return;
    var step = TUT_STEPS[tut.step];
    if (tut.step === 1 && step.select && step.select(selectedCards())) {
      setTimeout(tutAdvance, 350);
    }
  }
  function tutorialPlaybookOpened() {
    if (G.tutorial) {
      G.tutorial.playbookOpened = true;
      el('btn-playbook').classList.remove('glow');
    }
  }
  async function tutorialAfter(event) {
    var tut = G.tutorial;
    if (!tut) return;
    if (event === 'discard' && tut.step === 3) {
      // Pip plays two cards, then draws from the stash first: your Hearts
      // slide into his hand, face down.
      var played = G.duel.dealerHand.splice(3, 2);
      await fadeOutCards(played);
      dealerDraw();
      computeIntent();
      updateHUD();
      tutAdvance();
    } else if (event === 'strike' && tut.step === 5) {
      tutAdvance();
    } else if (event === 'won' && tut.step === 6) {
      tutAdvance();
    }
  }
  // Play/guard during tutorial advance via hooks in the action flow:
  var origDoPlay = doPlay, origDoGuard = doGuard;
  doPlay = async function () {
    var stepBefore = G.tutorial ? G.tutorial.step : -1;
    await origDoPlay();
    if (G.tutorial && stepBefore === 2 && G.tutorial.step === 2) {
      // After the pair play + strike, move to the discard lesson with a
      // fresh scripted hand so the three Hearts are guaranteed.
      setTutorialHand([tutCard(9, 'hearts'), tutCard(6, 'hearts'), tutCard(4, 'hearts'),
                       tutCard(11, 'clubs'), tutCard(8, 'spades'), tutCard(5, 'diamonds'),
                       tutCard(10, 'clubs'), tutCard(3, 'spades')]);
      G.duel.discardsLeft = 3;
      tutAdvance();
      updateHUD();
    }
  };
  doGuard = async function () {
    await origDoGuard();
  };
  function showTutorialCharm() {
    var picks = [
      { kind: 'charm', id: 'warmmilk' },
      { kind: 'charm', id: 'magnet' },
      { kind: 'charm', id: 'extrapocket' },
    ];
    F.ui.showReward({
      title: 'PICK A CHARM',
      sub: 'Pip is down. This is how every duel pays out.',
      eventText: '',
      picks: picks,
      ownedCharms: [],
      gold: 0, hp: G.run.hp, maxHp: G.run.maxHp,
      tutLock: true,
      shop: { wager: false, tipped: false, sculpted: false,
              onHeal: function () {}, onDiscard: function () {}, onSmith: function () {},
              onWager: function () {}, onTip: function () {}, onSculpt: function () {},
              onReroll: function () {} },
      onPick: function (pick) {
        G.run.charms.push(pick.id);
        F.sound.buy();
        tutFinish();
      },
    });
  }
  function tutFinish() {
    F.meta.tutorialDone = true;
    F.saveMeta();
    G.tutorial = null;
    el('guide').classList.remove('on');
    el('btn-play').classList.remove('glow');
    el('btn-guard').classList.remove('glow');
    el('btn-discard').classList.remove('glow');
    F.ui.showScreen(
      '<div class="panel-screen" style="text-align:center"><h2>YOU ARE READY</h2>' +
      '<div class="screen-sub">That is the whole trick: play hands, guard the intent, ' +
      'and think twice before you feed him.</div>' +
      '<div style="margin-top:10px">' +
      '<button class="gold-btn" id="tut-ladder" style="font-size:19px;padding:16px 40px">Play the Ladder</button> ' +
      '<button class="gold-btn" id="tut-menu" style="font-size:19px;padding:16px 40px">Back to menu</button>' +
      '</div></div>');
    el('tut-ladder').addEventListener('click', function () {
      el('hud').classList.remove('on');
      F.game.startRun('ladder', null, 0);
    });
    el('tut-menu').addEventListener('click', function () { quitToMenu(); });
  }
  function tutorialDeath() {
    var tut = G.tutorial;
    if (!tut) return;
    if (tut.step >= 7) { tutFinish(); return; }
    // Pip shows mercy before the final step: HP back, lesson continues.
    G.run.hp = 20;
    F.ui.toast('Pip shows mercy. <b>HP back to 20</b> - finish the lesson.');
    G.phase = 'player';
    updateHUD();
  }

  // ---------- cosmetics / settings ----------
  F.game.refreshCosmetics = function () {
    F.clearTextureCaches();
    F.applySkin();
    F.applyChipSet();
    F.applyTableProp();
    views.forEach(function (v) {
      F.refreshCardMesh(v.group);
      attachBuddy(v);
    });
    F.refreshPiles(G.duel ? G.duel.deck.length : 40, G.duel ? G.duel.stash.length : 0);
    if (G.duel) updateDealerPanel();
  };
  F.game.applySettings = function () {
    var s = F.meta.settings;
    F.sound.setMuted(!s.sound);
    F.setReducedMotion(s.reducedMotion);
    document.body.classList.toggle('large-text', s.largeText);
    if (G.duel) updatePreview();
  };

  F.game.startRun = function (mode, seed, ascension) {
    F.sound.unlock();
    F.ui.hideScreens();
    G.tutorial = null;
    el('guide').classList.remove('on');
    var runSeed = seed || Math.floor(Math.random() * 900000000) + 100000;
    G.run = newRun(mode, runSeed, ascension);
    logLine('Seed ' + runSeed + ' · ' + mode + (ascension ? ' · Ascension ' + ascension : ''));
    startDuel();
  };
  F.game.startTutorial = function () {
    F.sound.unlock();
    startTutorial();
  };

  // ---------- per-frame card idle motion ----------
  function updateCards(dt, t) {
    views.forEach(function (v) {
      // squash pop decays, area roughly constant
      v.pop *= Math.pow(0.0018, dt);
      if (v.pop < 0.001) v.pop = 0;
      var sq = 1 + v.pop * 0.16;
      v.group.scale.set(sq, 1 / sq, 1);
      var isHand = v.zone === 'hand' && G.duel && G.duel.hand.indexOf(v.card) >= 0;
      if (isHand && G.phase === 'player') {
        var hoverTarget = G.hoverId === v.card.id ? 1 : 0;
        v.hover += (hoverTarget - v.hover) * Math.min(1, dt * 14);
        var sway = F.meta.settings.reducedMotion ? 0 : Math.sin(t * 1.6 + v.buddyPhase) * 0.012;
        v.group.position.y = v.basePos.y + v.hover * 0.14 + sway;
        v.group.rotation.x = v.baseRotX + v.hover * 0.14;
        v.group.rotation.z = v.baseRotZ + v.hover * 0.1;
      }
      if (v.buddy) {
        var bob = F.meta.settings.reducedMotion ? 0 : Math.sin(t * 2.6 + v.buddyPhase) * 0.02;
        v.buddy.position.y = F.CARD_H / 2 + 0.03 + bob;
        v.buddy.rotation.z = F.meta.settings.reducedMotion ? 0 : Math.sin(t * 2.1 + v.buddyPhase) * 0.07;
      }
    });
  }

  // ---------- demo states for screenshots / QA ----------
  function demoSetup(kind) {
    G.demo = kind;
    if (kind === 'title' || kind === 'shop') {
      setupIdleTable();
      if (kind === 'shop') F.ui.showShop('skins');
      else F.ui.showMenu();
      return;
    }
    // Build a mid-run table frozen at the reveal moment.
    var run = newRun('ladder', 20261218, 0);
    run.hp = 54; run.gold = 37;
    run.charms = ['metronome', 'velvet', 'courtier', 'peppermill', 'magnet'];
    run.relics = ['fang'];
    run.duelIndex = 10;
    run.stats.wins = 10;
    G.run = run;
    var auditor = Object.assign({}, F.DEALERS[10], { hp: 126, maxHp: 126 });
    G.duel = {
      dealer: auditor, dealerHp: 63, dealerMax: 126,
      hand: [F.makeCard(14, 'hearts'), F.makeCard(13, 'hearts'), F.makeCard(12, 'hearts'),
             F.makeCard(11, 'hearts'), F.makeCard(10, 'hearts'), F.makeCard(9, 'spades'),
             F.makeCard(4, 'clubs'), F.makeCard(2, 'diamonds', { cursed: true })],
      dealerHand: [F.makeCard(13, 'spades'), F.makeCard(13, 'clubs'), F.makeCard(9, 'diamonds'),
                   F.makeCard(9, 'clubs'), F.makeCard(5, 'spades')],
      stash: [F.makeCard(7, 'hearts'), F.makeCard(3, 'hearts')],
      deck: F.buildPlayerDeck(F.makeRng(7)), dealerDeck: F.buildDealerDeck(F.makeRng(8)),
      discardsLeft: 2, chain: 3, lastTier: 5, hunger: 0,
      poisonCut: 0, tipCut: 0, cursedCut: 0, block: 0, turn: 6,
      intent: null, weakNow: 'hearts', lockedSuit: null, suitPlayed: {},
      thiefUsed: false, thiefBonus: 0, titheDebt: 0, phase2: true,
      loanDue: false, feedRefundUsed: false, magnetUsed: false, over: false,
    };
    G.duel.hand[0].foil = true;
    clearViews();
    G.duel.hand.forEach(function (card, i) {
      var v = makeView(card, 'hand');
      var slot = F.slots.playerHand(i, 8);
      v.group.position.copy(slot.pos);
      v.group.rotation.set(slot.rotX, 0, slot.rotZ);
      v.flipY = 0;
      v.basePos.copy(slot.pos); v.baseRotX = slot.rotX; v.baseRotZ = slot.rotZ;
    });
    G.duel.dealerHand.forEach(function (card, i) {
      var v = makeView(card, 'dealer');
      var slot = F.slots.dealerHand(i, 5);
      v.group.position.copy(slot.pos);
      v.group.rotation.set(slot.rotX, 0, slot.rotZ); // revealed face up
      v.flipY = 0;
      v.basePos.copy(slot.pos); v.baseRotX = slot.rotX; v.baseRotZ = slot.rotZ;
    });
    G.duel.stash.forEach(function (card, i) {
      var v = makeView(card, 'stash');
      var slot = F.slots.stashFan(i, 2);
      v.group.position.copy(slot.pos);
      v.group.rotation.set(slot.rotX, 0, slot.rotZ);
      v.flipY = 0;
      v.basePos.copy(slot.pos); v.baseRotX = slot.rotX; v.baseRotZ = slot.rotZ;
    });
    F.refreshPiles(31, 2);
    el('hud').classList.add('on');
    // Select the royal flush hearts for a huge preview.
    G.duel.hand.slice(0, 5).forEach(function (c) { G.selected.add(c.id); });
    layoutHand(false);
    G.selected.forEach(function (id) {
      var v = views.get(id);
      if (v) { v.group.position.y += 0.3; v.basePos.y += 0.3; }
    });
    computeIntent();
    G.phase = 'player';
    setBanner('REVEAL', 'His hand is face up as he strikes', true);
    el('label-dealer-hand').textContent = 'Dealer hand · 5 revealed';
    logLine('Two Pair revealed. Your royal hearts answer next.');
    updateHUD();
    if (kind === 'win' || kind === 'loss') {
      el('hud').classList.remove('on');
      run.stats.damage = 1486; run.stats.feasts = 3;
      run.stats.bestStreak = kind === 'win' ? 12 : 6;
      if (kind === 'win') run.stats.wins = 12;
      run.coinsEarned = kind === 'win' ? 512 : 96;
      F.ui.showEnd({
        win: kind === 'win',
        title: kind === 'win' ? 'THE HOUSE STARVES' : 'THE DEALER EATS',
        sub: kind === 'win'
          ? 'Twelve dealers fed nothing but their own discards. You take the house.'
          : 'The Auditor pockets your last discards and closes the book.',
        stats: endStats(run),
        coinsEarned: run.coinsEarned,
        dealersBeaten: kind === 'win' ? 12 : 10,
      });
    }
  }

  // ---------- boot ----------
  function boot() {
    F.ui.init();
    var canvas = el('gl');
    F.initTable(canvas);
    bindInput(canvas);
    el('guide-next').addEventListener('click', function () {
      F.sound.click();
      if (G.tutorial && TUT_STEPS[G.tutorial.step].next) tutAdvance();
    });
    el('guide-skip').addEventListener('click', function () {
      F.sound.click();
      tutFinish();
    });
    F.game.applySettings();
    F.game.refreshCosmetics();
    var params = new URLSearchParams(window.location.search);
    var demo = params.get('demo');
    if (params.get('skin') && F.owns('skin:' + params.get('skin'))) {
      F.meta.equipped.skin = params.get('skin');
      F.game.refreshCosmetics();
    }
    if (demo) demoSetup(demo);
    else {
      setupIdleTable();
      F.ui.showMenu();
    }
    F.renderLoop(function (dt, t) {
      stepTweens(dt);
      updateCards(dt, t);
    });
    // Test/QA hooks (also handy for curious players in the console).
    window.__ftd = {
      F: F, G: G,
      select: function (i) { var c = G.duel.hand[i]; if (c) toggleSelect(c); },
      play: doPlay, guard: doGuard, discard: doDiscard,
      startRun: F.game.startRun, tutorial: F.game.startTutorial,
    };
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else boot();
})(window.FTD);

// FEED THE DEALER - persistent meta state: coins, shop ownership, equipped
// cosmetics, tokens, wishlist, settings, achievements, album and the local
// leaderboard. Everything lives in localStorage; the game is static and
// offline. Cosmetics and one-shot tokens only - nothing here buys power,
// so the tuned balance never moves.
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  var DEFAULTS = {
    coins: F.TUNE.startCoins,
    owned: { 'skin:emerald': true, 'surface:linen': true, 'buddy:none': true,
             'acc:none': true, 'tacc:none': true, 'back:classic': true,
             'chips:classic': true, 'frame:none': true },
    equipped: { skin: 'emerald', surface: 'linen', buddy: 'none', acc: 'none',
                tacc: 'none', back: 'classic', chips: 'classic', frame: 'none' },
    inventory: {},          // token id -> count held
    wishlist: {},           // catalog key -> true
    settings: { sound: true, reducedMotion: false, suitLabels: false, largeText: false },
    achievements: {},       // id -> true
    album: {},              // dealer id -> wins against them
    board: [],              // local leaderboard rows
    best: null,             // best run summary
    bestStreak: 0,
    tutorialDone: false,
    lastDailyCoin: '',
    runsPlayed: 0,
  };

  function load() {
    try {
      var raw = localStorage.getItem('ftd_meta_v1');
      if (!raw) return JSON.parse(JSON.stringify(DEFAULTS));
      var parsed = JSON.parse(raw);
      var merged = JSON.parse(JSON.stringify(DEFAULTS));
      for (var k in parsed) merged[k] = parsed[k];
      // Normalize old/unknown equipped values back to defaults.
      var slots = { skin: F.SKINS, surface: F.SURFACES, buddy: F.BUDDIES,
                    acc: F.CARD_ACC, tacc: F.TABLE_ACC, back: F.BACKS,
                    chips: F.CHIPSETS, frame: F.FRAMES };
      for (var slot in slots) {
        var ok = slots[slot].some(function (it) { return it.id === merged.equipped[slot]; });
        if (!ok) merged.equipped[slot] = DEFAULTS.equipped[slot];
        if (!merged.owned[slot + ':' + merged.equipped[slot]]) {
          merged.owned[slot + ':' + merged.equipped[slot]] = true;
        }
      }
      return merged;
    } catch (e) {
      return JSON.parse(JSON.stringify(DEFAULTS));
    }
  }

  var meta = load();
  F.meta = meta;
  F.saveMeta = function () {
    try { localStorage.setItem('ftd_meta_v1', JSON.stringify(meta)); } catch (e) { /* private mode */ }
  };

  F.addCoins = function (n, why) {
    meta.coins = Math.max(0, meta.coins + n);
    F.saveMeta();
    if (F.onCoinsChanged) F.onCoinsChanged(meta.coins, n, why);
    return meta.coins;
  };

  // Daily deal: one catalog item at -25%, rotating deterministically by date.
  F.dailyDealKey = function (dateStr) {
    var pool = F.catalog().filter(function (e) {
      return e.price > 0 && e.slot !== 'bundle' && e.slot !== 'token';
    });
    var idx = F.hashSeed('deal-' + dateStr) % pool.length;
    return pool[idx].key;
  };
  F.todayStr = function () {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
      '-' + String(d.getDate()).padStart(2, '0');
  };
  F.priceOf = function (entry) {
    if (entry.key === F.dailyDealKey(F.todayStr())) {
      return Math.round(entry.price * 0.75);
    }
    return entry.price;
  };
  F.isDailyDeal = function (entry) {
    return entry.key === F.dailyDealKey(F.todayStr());
  };

  F.owns = function (key) { return !!meta.owned[key]; };
  F.isEquipped = function (entry) {
    return meta.equipped[entry.slot] === entry.id;
  };
  // Bundle price prorates: grants you already own come off the price.
  F.bundlePrice = function (entry) {
    var grants = entry.item.grants || [];
    var catalog = F.catalog();
    var ownedValue = 0, totalValue = 0;
    grants.forEach(function (key) {
      var g = catalog.filter(function (e) { return e.key === key; })[0];
      if (!g) return;
      totalValue += g.price;
      if (meta.owned[key]) ownedValue += g.price;
    });
    if (!totalValue) return entry.price;
    var missingShare = 1 - ownedValue / totalValue;
    return Math.max(0, Math.round(entry.price * missingShare));
  };
  F.bundleComplete = function (entry) {
    return (entry.item.grants || []).every(function (k) { return meta.owned[k]; });
  };

  // Buy one catalog entry. Returns {ok, reason}. Equips cosmetics at once
  // so the change is visible immediately, as the shop promises.
  F.buy = function (entry) {
    if (entry.slot === 'token') {
      var tp = F.priceOf(entry);
      if (meta.coins < tp) return { ok: false, reason: 'Not enough coins' };
      meta.coins -= tp;
      meta.inventory[entry.id] = (meta.inventory[entry.id] || 0) + 1;
      delete meta.wishlist[entry.key];
      F.saveMeta();
      return { ok: true };
    }
    if (entry.slot === 'bundle') {
      if (F.bundleComplete(entry)) return { ok: false, reason: 'Already owned' };
      var bp = F.bundlePrice(entry);
      if (meta.coins < bp) return { ok: false, reason: 'Not enough coins' };
      meta.coins -= bp;
      var catalog = F.catalog();
      (entry.item.grants || []).forEach(function (key) {
        meta.owned[key] = true;
        delete meta.wishlist[key];
        var g = catalog.filter(function (e) { return e.key === key; })[0];
        if (g) meta.equipped[g.slot] = g.id;
      });
      delete meta.wishlist[entry.key];
      F.saveMeta();
      return { ok: true };
    }
    if (meta.owned[entry.key]) return { ok: false, reason: 'Already owned' };
    var price = F.priceOf(entry);
    if (meta.coins < price) return { ok: false, reason: 'Not enough coins' };
    meta.coins -= price;
    meta.owned[entry.key] = true;
    meta.equipped[entry.slot] = entry.id;
    delete meta.wishlist[entry.key];
    F.saveMeta();
    return { ok: true };
  };

  // Equip an owned cosmetic. Tapping the equipped item unequips to default.
  F.equip = function (entry) {
    if (!meta.owned[entry.key]) return { ok: false, reason: 'Not owned' };
    var defaults = { skin: 'emerald', surface: 'linen', buddy: 'none', acc: 'none',
                     tacc: 'none', back: 'classic', chips: 'classic', frame: 'none' };
    if (meta.equipped[entry.slot] === entry.id && defaults[entry.slot] !== entry.id) {
      meta.equipped[entry.slot] = defaults[entry.slot];
    } else {
      meta.equipped[entry.slot] = entry.id;
    }
    F.saveMeta();
    return { ok: true, equipped: meta.equipped[entry.slot] };
  };

  F.toggleWishlist = function (key) {
    if (meta.wishlist[key]) delete meta.wishlist[key];
    else meta.wishlist[key] = true;
    F.saveMeta();
    return !!meta.wishlist[key];
  };

  F.unlockAchievement = function (id) {
    if (meta.achievements[id]) return false;
    meta.achievements[id] = true;
    F.saveMeta();
    F.addCoins(F.TUNE.coinAchievement, 'achievement');
    if (F.onAchievement) F.onAchievement(id);
    return true;
  };

  // Record a finished run on the local board (top 20) + best summary.
  F.recordRun = function (row) {
    meta.board.push(row);
    meta.board.sort(function (a, b) {
      return b.wins - a.wins || b.damage - a.damage;
    });
    meta.board = meta.board.slice(0, 20);
    if (!meta.best || row.wins > meta.best.wins ||
        (row.wins === meta.best.wins && row.damage > meta.best.damage)) {
      meta.best = row;
    }
    if (row.streak > meta.bestStreak) meta.bestStreak = row.streak;
    meta.runsPlayed++;
    F.saveMeta();
  };

  F.dailySeed = function () {
    var d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  };
})(window.FTD);

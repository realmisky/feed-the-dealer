// FEED THE DEALER - DOM user interface: main menu stack (Play, Tutorial,
// Modes, How to Play, Album, Trophies, Settings, Shop, Leaderboard), the
// shop with buy/equip for every catalog item, reward screens between duels,
// win/loss screens, the Playbook, toasts, floaters and dealer taunts.
// Copy rule: simple, relaxed English, at most two sentences per panel.
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  var screensEl, currentScreen = null;
  var shopTab = 'skins';
  var selectedMode = 'ladder';
  var ascension = 0;
  var toastTimer = null, tauntTimer = null;

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  }

  F.ui = {
    init: function () {
      screensEl = el('screens');
      el('playbook-close').addEventListener('click', function () { F.ui.hidePlaybook(); });
      F.onCoinsChanged = function () { F.ui.refreshCoinPills(); };
      F.onAchievement = function (id) {
        var a = F.ACHIEVEMENTS.filter(function (x) { return x.id === id; })[0];
        if (a) F.ui.toast('<b>Achievement</b> · ' + esc(a.name) + ' · +' +
          F.TUNE.coinAchievement + ' coins');
      };
    },
    get mode() { return selectedMode; },
    get ascension() { return ascension; },

    showScreen: function (html) {
      screensEl.innerHTML = '<div class="screen on">' + html + '</div>';
      currentScreen = screensEl.firstChild;
      var first = currentScreen.querySelector('button, input');
      if (first) first.focus({ preventScroll: true });
    },
    hideScreens: function () {
      screensEl.innerHTML = '';
      currentScreen = null;
    },
    refreshCoinPills: function () {
      document.querySelectorAll('.coin-count').forEach(function (n) {
        n.textContent = F.meta.coins;
      });
      var hudCoins = el('stat-coins');
      if (hudCoins) hudCoins.textContent = F.meta.coins;
    },
    coinPill: function () {
      return '<div id="coin-pill">' + F.coinIcon() +
        '<span>Coins</span><b class="coin-count">' + F.meta.coins + '</b></div>';
    },

    toast: function (html) {
      var t = el('toast');
      t.innerHTML = html;
      t.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3400);
    },
    floater: function (text, xPct, yPct, size, color) {
      var f = document.createElement('div');
      f.className = 'floater';
      f.textContent = text;
      f.style.left = xPct + '%';
      f.style.top = yPct + '%';
      f.style.fontSize = (size || 30) + 'px';
      if (color) f.style.color = color;
      document.body.appendChild(f);
      setTimeout(function () { f.remove(); }, 1300);
    },
    taunt: function (text) {
      var t = el('taunt');
      t.textContent = text;
      t.style.left = '120px';
      t.style.top = '196px';
      t.classList.add('show');
      clearTimeout(tauntTimer);
      tauntTimer = setTimeout(function () { t.classList.remove('show'); }, 3200);
    },
    hideTaunt: function () { el('taunt').classList.remove('show'); },

    // ---------- main menu ----------
    showMenu: function () {
      var meta = F.meta;
      var achCount = Object.keys(meta.achievements).length;
      var albumCount = Object.keys(meta.album).length;
      var dailyBest = meta.best && meta.best.seed === F.dailySeed() ? meta.best : null;
      var ladder = F.DEALERS.map(function (d) {
        var beaten = meta.album[d.id] > 0;
        var short = d.name.replace(' the ', ' ').replace('Madame ', '').replace('Mother ', '')
          .replace('Baron ', '').replace('Sister ', '');
        return '<div class="ladder-seat' + (beaten ? ' beaten' : '') + '">' +
          '<img src="dealers/' + d.id + '.svg" alt="' + esc(d.name) + '">' +
          '<div class="seat-name">' + esc(short) + '</div>' +
          '<div class="seat-hp">' + d.hp + ' HP</div></div>';
      }).join('');
      var modeName = F.MODES.filter(function (m) { return m.id === selectedMode; })[0].name;
      F.ui.showScreen(
        '<div class="screen-inner">' +
        '<div id="title-hook">FEED THE DEALER</div>' +
        '<div id="title-sub">Every card you throw away <b>arms your opponent.</b></div>' +
        F.ui.coinPill() +
        '<div class="menu-cols">' +
          '<div class="menu-col">' +
            '<h3>HOW IT WORKS</h3>' +
            '<div class="how-line">Play poker hands for <b>damage</b>. Chips x Mult, like a slot machine with teeth.</div>' +
            '<div class="how-line">Discard to dig for better cards. Careful: the dealer <b>pockets your discards</b> and plays them back.</div>' +
            '<div class="how-line">His intent is face up. <b>Guard</b> to block it, or race him down first.</div>' +
            '<div class="how-line">Beat twelve dealers, take their charms, and starve <b>THE HOUSE</b>.</div>' +
            '<div class="how-line"><b>' + F.comboTotal() +
              ' combo rules</b> · ' + F.CHARMS.length + ' charms · ' + F.RELICS.length +
              ' relics · ' + F.ACHIEVEMENTS.length + ' achievements · ' +
              F.GIMMICKS.length + ' dealer gimmicks</div>' +
            '<div class="menu-meta">' +
              'Daily seed ' + F.dailySeed() +
              (dailyBest ? ' · daily best ' + dailyBest.wins + ' dealers' : '') + '<br>' +
              (meta.best ? 'Best run: ' + meta.best.wins + ' dealers beaten<br>' : '') +
              'Achievements ' + achCount + ' / ' + F.ACHIEVEMENTS.length +
              ' · Album ' + albumCount + ' / 12 dealers met' +
            '</div>' +
          '</div>' +
          '<div class="menu-col">' +
            '<button class="menu-btn primary" id="m-play"><div class="btn-title">PLAY</div>' +
              '<div class="btn-sub">' + esc(modeName) + (ascension ? ' · Ascension ' + ascension : '') + ' - sit at the table</div></button>' +
            '<button class="menu-btn" id="m-tutorial">' +
              (meta.tutorialDone ? '' : '<span class="badge">START HERE</span>') +
              '<div class="btn-title">TUTORIAL</div>' +
              '<div class="btn-sub">One guided duel against Pip. Two minutes, no shame.</div></button>' +
            '<button class="menu-btn" id="m-shop"><div class="btn-title">SHOP</div>' +
              '<div class="btn-sub">Skins, buddies, themes and tokens. Cosmetics only, no pay-to-win.</div></button>' +
            '<button class="menu-btn" id="m-modes"><div class="btn-title">MODES</div>' +
              '<div class="btn-sub">Endless, Boss Rush, Puzzle, Gauntlet, Ascension</div></button>' +
            '<button class="menu-btn" id="m-howto"><div class="btn-title">HOW TO PLAY</div>' +
              '<div class="btn-sub">The short codex, plus the Playbook</div></button>' +
            '<div class="menu-trio">' +
              '<button class="menu-btn" id="m-album"><div class="btn-title">ALBUM</div><div class="btn-sub">12 dealers</div></button>' +
              '<button class="menu-btn" id="m-trophies"><div class="btn-title">TROPHIES</div><div class="btn-sub">best runs</div></button>' +
              '<button class="menu-btn" id="m-settings"><div class="btn-title">SETTINGS</div><div class="btn-sub">skins · sound · text</div></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div id="ladder-strip">' + ladder + '</div>' +
        '</div>');
      el('m-play').addEventListener('click', function () {
        F.sound.unlock(); F.sound.click();
        F.game.startRun(selectedMode, null, ascension);
      });
      el('m-tutorial').addEventListener('click', function () {
        F.sound.unlock(); F.sound.click();
        F.game.startTutorial();
      });
      el('m-shop').addEventListener('click', function () { F.sound.click(); F.ui.showShop('skins'); });
      el('m-modes').addEventListener('click', function () { F.sound.click(); F.ui.showModes(); });
      el('m-howto').addEventListener('click', function () { F.sound.click(); F.ui.showHowTo(); });
      el('m-album').addEventListener('click', function () { F.sound.click(); F.ui.showAlbum(); });
      el('m-trophies').addEventListener('click', function () { F.sound.click(); F.ui.showTrophies(); });
      el('m-settings').addEventListener('click', function () { F.sound.click(); F.ui.showSettings(); });
    },

    showModes: function () {
      var cards = F.MODES.map(function (m) {
        return '<button class="pick-card' + (selectedMode === m.id ? ' selected' : '') +
          '" data-mode="' + m.id + '"><h4>' + esc(m.name) + '</h4><p>' + esc(m.desc) + '</p></button>';
      }).join('');
      var asc = [0, 1, 2, 3, 4].map(function (n) {
        var label = n === 0 ? 'Off' : 'Ascension ' + n;
        var desc = ['The ladder as tuned.', 'Dealers +10% HP.', '+ intent +1 every strike.',
          '+ heal 8 less between duels.', '+ one discard fewer every duel.'][n];
        return '<button class="pick-card' + (ascension === n ? ' selected' : '') +
          '" data-asc="' + n + '"><h4>' + label + '</h4><p>' + desc + '</p></button>';
      }).join('');
      F.ui.showScreen(
        '<div class="panel-screen"><h2>MODES</h2>' +
        '<div class="screen-sub">Pick your poison. Ascension stacks on any mode.</div>' +
        '<div class="card-grid">' + cards + '</div>' +
        '<h3 class="display" style="text-align:center;letter-spacing:2.5px;color:var(--accent);margin:28px 0 14px">ASCENSION</h3>' +
        '<div class="card-grid">' + asc + '</div>' +
        '<div class="seed-row">' +
          '<input id="seed-input" inputmode="numeric" placeholder="Replay a seed (numbers only)">' +
          '<button id="seed-go">Play seed</button>' +
          '<button id="daily-go">Daily seed ' + F.dailySeed() + '</button>' +
        '</div>' +
        '<button class="back-btn" id="modes-play">Sit at the table</button>' +
        '<button class="back-btn" id="modes-back">Back to menu</button></div>');
      currentScreen.querySelectorAll('[data-mode]').forEach(function (b) {
        b.addEventListener('click', function () { selectedMode = b.dataset.mode; F.sound.click(); F.ui.showModes(); });
      });
      currentScreen.querySelectorAll('[data-asc]').forEach(function (b) {
        b.addEventListener('click', function () { ascension = +b.dataset.asc; F.sound.click(); F.ui.showModes(); });
      });
      el('seed-go').addEventListener('click', function () {
        var v = parseInt(el('seed-input').value, 10);
        if (!v || v <= 0) { F.sound.error(); F.ui.toast('Seeds are positive numbers.'); return; }
        F.game.startRun(selectedMode, v, ascension);
      });
      el('daily-go').addEventListener('click', function () {
        F.game.startRun(selectedMode, F.dailySeed(), ascension);
      });
      el('modes-play').addEventListener('click', function () {
        F.game.startRun(selectedMode, null, ascension);
      });
      el('modes-back').addEventListener('click', function () { F.ui.showMenu(); });
    },

    showHowTo: function () {
      F.ui.showScreen(
        '<div class="panel-screen codex"><h2>HOW TO PLAY</h2>' +
        '<div class="screen-sub">Short version. The table teaches the rest.</div>' +
        '<p>You hold <b>8 cards</b>. Pick up to 5 and <b>Play</b> them as a poker hand: ' +
        'base Chips x Mult, plus the chips of the cards that score, divided by ten for damage.</p>' +
        '<p>The dealer\'s hand stays <b>face down</b>, but his <b>intent</b> is honest: ' +
        'the hand he will strike with and the exact damage. When he strikes, his hand ' +
        'flips face up in the <b>reveal</b>, then the next one hides again.</p>' +
        '<p><b>Guard</b> spends cards as block. Block his intent almost exactly for a ' +
        '<b>Perfect Guard</b> heal - but guarding makes him hungry, so the next intent grows.</p>' +
        '<p><b>Discard</b> to dig, three times per duel. Every discard lands in his ' +
        '<b>stash, face up</b>, and he draws from it first. Throw away Aces and Kings ' +
        'and you will meet them again, aimed at you.</p>' +
        '<p>Combos stack: keep your hand tier climbing for <b>Chain</b>, match suits for ' +
        '<b>Suit Sync</b>, hit his <b>weakness suit</b> for +25%, max the chain for a ' +
        '<b>FULL FEAST</b>. Pattern combos ride on top: <b>Royal Court</b> (J+Q+K), ' +
        '<b>Lowball</b> (all 7 or lower), <b>Bookends</b> (2 and Ace), <b>Monochrome</b>, ' +
        '<b>Staircase</b> and more, all listed in the Playbook.</p>' +
        '<p>Discards are weapons too: three face cards is a <b>Spicy Feed</b>, low cards ' +
        'a <b>Sweet Feed</b> heal, Ace+King a <b>Royal Feed</b> bribe, a run of ranks a ' +
        '<b>Ladder Feed</b> that saves your Chain. Guard wide for <b>Iron Wall</b>, ' +
        'guard exact and thin for <b>Feather Guard</b>.</p>' +
        '<p>Card points are not printed on the cards. They live in the <b>Playbook</b> ' +
        '(button or B key). The preview still does the maths for the hand you picked.</p>' +
        '<div style="text-align:center;margin-top:8px">' +
        '<button class="gold-btn" id="howto-playbook">Open the Playbook</button> ' +
        '<button class="gold-btn" id="howto-tutorial">Play the tutorial duel</button></div>' +
        '<button class="back-btn" id="howto-back">Back to menu</button></div>');
      el('howto-playbook').addEventListener('click', function () { F.ui.showPlaybook(); });
      el('howto-tutorial').addEventListener('click', function () { F.game.startTutorial(); });
      el('howto-back').addEventListener('click', function () { F.ui.showMenu(); });
    },

    showAlbum: function () {
      var cards = F.DEALERS.map(function (d) {
        var wins = F.meta.album[d.id] || 0;
        var met = wins > 0;
        return '<div class="album-card' + (met ? ' met' : '') + '">' +
          '<img src="dealers/' + d.id + '.svg" alt="' + esc(d.name) + '">' +
          '<h4>' + esc(d.name) + '</h4>' +
          '<p>' + d.hp + ' HP · weak to ' + F.SUIT_NAME[d.weak] +
          (d.gimmick ? ' · ' + esc((F.GIMMICKS.filter(function (g) {
            return g.key === d.gimmick;
          })[0] || {}).name || '') : '') + '<br>' +
          esc(d.title) + '<br>' +
          (met ? 'Beaten ' + wins + (wins === 1 ? ' time' : ' times') : 'Not beaten yet') +
          '</p></div>';
      }).join('');
      F.ui.showScreen(
        '<div class="panel-screen"><h2>DEALER ALBUM</h2>' +
        '<div class="screen-sub">Twelve seats, twelve appetites.</div>' +
        '<div class="album-grid">' + cards + '</div>' +
        '<button class="back-btn" id="album-back">Back to menu</button></div>');
      el('album-back').addEventListener('click', function () { F.ui.showMenu(); });
    },

    showTrophies: function () {
      var meta = F.meta;
      var rivals = [
        { name: 'House rival: Velvet', wins: 11, damage: 1420, mode: 'ladder' },
        { name: 'House rival: Croupier', wins: 9, damage: 1180, mode: 'ladder' },
        { name: 'House rival: Crumb', wins: 6, damage: 760, mode: 'ladder' },
      ];
      var rows = meta.board.map(function (r) {
        return { name: 'You', wins: r.wins, damage: r.damage, mode: r.mode,
                 seed: r.seed, date: r.date, rival: false };
      }).concat(rivals.map(function (r) {
        return { name: r.name, wins: r.wins, damage: r.damage, mode: r.mode, rival: true };
      })).sort(function (a, b) { return b.wins - a.wins || b.damage - a.damage; })
        .slice(0, 12);
      var body = rows.map(function (r, i) {
        return '<tr' + (r.rival ? ' class="rival"' : '') + '><td>' + (i + 1) + '</td>' +
          '<td>' + esc(r.name) + (r.rival ? ' (fictional)' : '') + '</td>' +
          '<td>' + r.wins + ' dealers</td><td>' + r.damage + ' damage</td>' +
          '<td>' + esc(r.mode) + (r.seed ? ' · seed ' + r.seed : '') + '</td></tr>';
      }).join('');
      var ach = F.ACHIEVEMENTS.map(function (a) {
        var got = !!meta.achievements[a.id];
        return '<div class="ach-card' + (got ? '' : ' locked') + '">' +
          '<div class="ach-star">' + F.starIcon(got) + '</div>' +
          '<h4>' + esc(a.name) + '</h4><p>' + esc(a.desc) + '</p></div>';
      }).join('');
      F.ui.showScreen(
        '<div class="panel-screen"><h2>TROPHIES</h2>' +
        '<div class="screen-sub">Your best runs, kept on this device. House rivals are fictional pace-setters.</div>' +
        '<div class="end-stats">' +
          '<div class="end-stat"><div class="stat-num">' + (meta.best ? meta.best.wins : 0) + '</div><div class="stat-label">BEST RUN</div></div>' +
          '<div class="end-stat"><div class="stat-num">' + meta.bestStreak + '</div><div class="stat-label">BEST STREAK</div></div>' +
          '<div class="end-stat"><div class="stat-num">' + Object.keys(meta.album).length + ' / 12</div><div class="stat-label">DEALERS BEATEN</div></div>' +
          '<div class="end-stat"><div class="stat-num">' + Object.keys(meta.achievements).length + ' / ' + F.ACHIEVEMENTS.length + '</div><div class="stat-label">ACHIEVEMENTS</div></div>' +
        '</div>' +
        '<table class="board-table"><tr><th>#</th><th>Who</th><th>Run</th><th>Damage</th><th>Mode</th></tr>' +
        body + '</table>' +
        '<h3 class="display" style="text-align:center;letter-spacing:2.5px;color:var(--accent);margin:30px 0 16px">ACHIEVEMENTS</h3>' +
        '<div class="ach-grid">' + ach + '</div>' +
        '<button class="back-btn" id="trophies-back">Back to menu</button></div>');
      el('trophies-back').addEventListener('click', function () { F.ui.showMenu(); });
    },

    showSettings: function () {
      var s = F.meta.settings;
      var skins = F.SKINS.map(function (skin) {
        var owned = F.owns('skin:' + skin.id);
        var selected = F.meta.equipped.skin === skin.id;
        return '<button class="skin-chip' + (selected ? ' selected' : '') + '" data-skin="' + skin.id + '">' +
          '<div class="swatch" style="background:linear-gradient(135deg,' + skin.felt + ',' + skin.feltDark + ')"></div>' +
          '<b>' + esc(skin.name) + '</b><span>' + esc(skin.material) +
          (owned ? (selected ? ' · equipped' : ' · owned') : ' · ' + skin.price + ' coins in Shop') +
          '</span></button>';
      }).join('');
      function row(key, name, sub) {
        return '<div class="setting-row"><div><div class="set-name">' + name + '</div>' +
          '<div class="set-sub">' + sub + '</div></div>' +
          '<button class="toggle-btn' + (s[key] ? ' on' : '') + '" data-setting="' + key + '">' +
          (s[key] ? 'ON' : 'OFF') + '</button></div>';
      }
      F.ui.showScreen(
        '<div class="panel-screen"><h2>SETTINGS</h2>' +
        '<div class="screen-sub">Table skin, sound and readability. Saved on this device.</div>' +
        '<h3 class="display" style="letter-spacing:2.5px;color:var(--accent);margin-bottom:14px">TABLE SKIN</h3>' +
        '<div class="skin-row">' + skins + '</div>' +
        '<div style="height:22px"></div>' +
        row('sound', 'Sound', 'Card foley, chips and thuds. Synthesised live, no files.') +
        row('reducedMotion', 'Reduced motion', 'No screen shake, no hitstop, calmer cards.') +
        row('suitLabels', 'Suit labels', 'Name every suit in text, for colour-blind play.') +
        row('largeText', 'Large text', 'Bigger UI type everywhere.') +
        '<button class="back-btn" id="settings-back">Back to menu</button></div>');
      currentScreen.querySelectorAll('[data-skin]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.dataset.skin;
          if (F.owns('skin:' + id)) {
            F.meta.equipped.skin = id;
            F.saveMeta();
            F.game.refreshCosmetics();
            F.sound.click();
            F.ui.showSettings();
          } else {
            F.ui.showShop('skins');
          }
        });
      });
      currentScreen.querySelectorAll('[data-setting]').forEach(function (b) {
        b.addEventListener('click', function () {
          var key = b.dataset.setting;
          F.meta.settings[key] = !F.meta.settings[key];
          F.saveMeta();
          F.game.applySettings();
          F.sound.click();
          F.ui.showSettings();
        });
      });
      el('settings-back').addEventListener('click', function () { F.ui.showMenu(); });
    },

    // ---------- shop ----------
    showShop: function (tab) {
      shopTab = tab || shopTab;
      var tabs = F.SHOP_TABS.map(function (t) {
        return '<button class="shop-tab' + (shopTab === t.id ? ' on' : '') +
          '" data-tab="' + t.id + '">' + esc(t.name) + '</button>';
      }).join('');
      var entries = F.catalog().filter(function (e) {
        if (shopTab === 'wishlist') return !!F.meta.wishlist[e.key];
        return e.tab === shopTab;
      });
      var cards = entries.map(function (e) { return F.ui.shopCard(e); }).join('');
      if (!entries.length) {
        cards = '<div class="panel" style="grid-column:1/-1;text-align:center;padding:34px">' +
          'Nothing here yet. Tap the heart on any item to wishlist it.</div>';
      }
      F.ui.showScreen(
        '<div class="panel-screen" style="max-width:1080px"><h2>SHOP</h2>' +
        '<div class="screen-sub">Cosmetics and one-shot tokens only. Skill still wins duels.</div>' +
        F.ui.coinPill() +
        '<div style="height:18px"></div>' +
        '<div id="shop-tabs">' + tabs + '</div>' +
        '<div class="card-grid">' + cards + '</div>' +
        '<button class="back-btn" id="shop-back">Back to menu</button></div>');
      currentScreen.querySelectorAll('[data-tab]').forEach(function (b) {
        b.addEventListener('click', function () { F.sound.click(); F.ui.showShop(b.dataset.tab); });
      });
      currentScreen.querySelectorAll('[data-buy]').forEach(function (b) {
        b.addEventListener('click', function () { F.ui.shopAction(b.dataset.buy); });
      });
      currentScreen.querySelectorAll('[data-wish]').forEach(function (b) {
        b.addEventListener('click', function () {
          F.toggleWishlist(b.dataset.wish);
          F.sound.click();
          F.ui.showShop(shopTab);
        });
      });
      el('shop-back').addEventListener('click', function () { F.ui.showMenu(); });
    },

    shopPreview: function (e) {
      var item = e.item;
      if (e.slot === 'skin') {
        return '<div class="swatch-big" style="background:linear-gradient(135deg,' +
          item.felt + ',' + item.feltDark + ');border-color:' + item.trim + '"></div>';
      }
      if (e.slot === 'surface' || e.slot === 'acc') {
        // Real card art: temporarily preview with this surface/accessory.
        var keepSurface = F.meta.equipped.surface;
        var keepAcc = F.meta.equipped.acc;
        if (e.slot === 'surface') F.meta.equipped.surface = e.id;
        if (e.slot === 'acc') F.meta.equipped.acc = e.id;
        var url = e.slot === 'acc' && e.id !== 'none' ? F.backPreviewURL() : F.cardPreviewURL();
        F.meta.equipped.surface = keepSurface;
        F.meta.equipped.acc = keepAcc;
        return '<img class="card-art" src="' + url + '" alt="' + esc(e.name) + ' preview">';
      }
      if (e.slot === 'buddy') return F.buddyPreviewSVG(e.id);
      if (e.slot === 'back') {
        var keepBack = F.meta.equipped.back;
        F.meta.equipped.back = e.id;
        var burl = F.backPreviewURL();
        F.meta.equipped.back = keepBack;
        return '<img class="card-art" src="' + burl + '" alt="' + esc(e.name) + ' preview">';
      }
      if (e.slot === 'chips') {
        return '<div class="chip-stack">' + item.colors.map(function (c) {
          return '<div class="chip-dot" style="background:' + c + '"></div>';
        }).join('') + '</div>';
      }
      if (e.slot === 'frame') {
        var ring = e.id === 'gold' ? '#e8c85c' : e.id === 'emerald' ? '#2fae7a' : 'rgba(255,255,255,0.3)';
        return '<img class="card-art" style="border:5px solid ' + ring + ';border-radius:14px" ' +
          'src="dealers/miette.svg" alt="Portrait frame preview">';
      }
      if (e.slot === 'tacc') return F.glyphIcon(e.id === 'none' ? 'token' : e.id);
      if (e.slot === 'token') return F.glyphIcon('token');
      if (e.slot === 'bundle') return F.glyphIcon('bundle');
      return F.glyphIcon('token');
    },

    shopCard: function (e) {
      var meta = F.meta;
      var deal = F.isDailyDeal(e);
      var wished = !!meta.wishlist[e.key];
      var btn = '';
      var held = '';
      if (e.slot === 'token') {
        var count = meta.inventory[e.id] || 0;
        if (count) held = '<div class="held-note">Holding ' + count + '</div>';
        var tp = F.priceOf(e);
        btn = '<button class="buy-btn" data-buy="' + e.key + '"' +
          (meta.coins < tp ? ' disabled' : '') + '>Buy · ' +
          (deal ? '<span class="old-price">' + e.price + '</span>' : '') + tp + ' coins</button>';
      } else if (e.slot === 'bundle') {
        if (F.bundleComplete(e)) {
          btn = '<button class="buy-btn equipped" disabled>Bundle owned</button>';
        } else {
          var bp = F.bundlePrice(e);
          btn = '<button class="buy-btn" data-buy="' + e.key + '"' +
            (meta.coins < bp ? ' disabled' : '') + '>Buy bundle · ' + bp + ' coins</button>';
          if (bp < e.price) held = '<div class="held-note">Prorated: you own part of it</div>';
        }
      } else if (F.owns(e.key)) {
        if (F.isEquipped(e)) {
          var isDefault = e.price === 0;
          btn = '<button class="buy-btn equipped" data-buy="' + e.key + '">' +
            (isDefault ? 'Equipped' : 'Equipped · tap to unequip') + '</button>';
        } else {
          btn = '<button class="buy-btn owned" data-buy="' + e.key + '">Equip</button>';
        }
      } else {
        var price = F.priceOf(e);
        btn = '<button class="buy-btn" data-buy="' + e.key + '"' +
          (meta.coins < price ? ' disabled' : '') + '>Buy and equip · ' +
          (deal ? '<span class="old-price">' + e.price + '</span>' : '') + price + ' coins</button>';
      }
      return '<div class="pick-card shop-card">' +
        (deal ? '<div class="deal-tag">DAILY DEAL -25%</div>' : '') +
        '<button class="wish-btn' + (wished ? ' on' : '') + '" data-wish="' + e.key +
          '" aria-label="Wishlist ' + esc(e.name) + '">' + F.heartIcon(wished) + '</button>' +
        '<div class="shop-preview">' + F.ui.shopPreview(e) + '</div>' +
        '<h4>' + esc(e.name) + '</h4><p>' + esc(e.desc) + '</p>' + held + btn + '</div>';
    },

    shopAction: function (key) {
      var entry = F.catalog().filter(function (e) { return e.key === key; })[0];
      if (!entry) return;
      F.sound.unlock();
      if (entry.slot !== 'token' && entry.slot !== 'bundle' && F.owns(key)) {
        var res = F.equip(entry);
        if (res.ok) {
          F.sound.click();
          F.game.refreshCosmetics();
          F.ui.toast(esc(entry.name) + (F.isEquipped(entry) ? ' equipped.' : ' unequipped.'));
        }
      } else {
        var bought = F.buy(entry);
        if (bought.ok) {
          F.sound.buy();
          F.game.refreshCosmetics();
          F.ui.toast('<b>' + esc(entry.name) + '</b> is yours.' +
            (entry.slot === 'token' ? '' : ' Equipped now, look at the table.'));
        } else {
          F.sound.error();
          F.ui.toast(esc(bought.reason) + '. Win duels to earn coins.');
        }
      }
      F.ui.refreshCoinPills();
      F.ui.showShop(shopTab);
    },

    // ---------- playbook ----------
    showPlaybook: function (run) {
      function comboSection(title, list) {
        return '<h3 class="display" style="letter-spacing:2px;color:var(--accent);margin:20px 0 8px">' +
          title + ' (' + list.length + ')</h3>' +
          '<table class="chart">' + list.map(function (c) {
            return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.desc) + '</td></tr>';
          }).join('') + '</table>';
      }
      var rows = F.HANDS.slice().reverse().map(function (h) {
        return '<tr><td>' + h.name + '</td><td class="num">' + h.chips + ' chips</td>' +
          '<td class="num">x ' + h.mult + ' mult</td></tr>';
      }).join('');
      var charmsHtml = '';
      if (run && (run.charms.length || run.relics.length)) {
        var items = run.charms.map(function (id) {
          var c = F.charmById(id);
          return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.desc) + '</td></tr>';
        }).concat(run.relics.map(function (id) {
          var r = F.relicById(id);
          return '<tr><td>' + esc(r.name) + ' (relic)</td><td>' + esc(r.desc) + '</td></tr>';
        })).join('');
        charmsHtml = '<h3 class="display" style="letter-spacing:2px;color:var(--accent);margin:20px 0 8px">YOUR CHARMS</h3>' +
          '<table class="chart">' + items + '</table>';
      }
      el('playbook-body').innerHTML =
        '<table class="chart"><tr><th>Hand</th><th style="text-align:right">Base</th>' +
        '<th style="text-align:right">Mult</th></tr>' + rows + '</table>' +
        '<div class="codex">' +
        '<p><b>Card chips:</b> number cards count their rank. Jack, Queen, King count 10. ' +
        'Ace counts 11. The Stray (wild) counts 5. Only the cards that form the hand score.</p>' +
        '<p><b>Damage</b> is Chips x Mult divided by 10, rounded up. The dealer hits for ' +
        'his score divided by 13, plus his power. His intent shows the exact number.</p>' +
        '<p><b>Hidden info:</b> his hand is face down while you think. It flips face up ' +
        'in the reveal as he strikes. Your discards sit in his stash face up, drawn first.</p>' +
        '<p><b>Combos:</b> Chain +1 Mult per rising tier (cap +3, then FULL FEAST x1.4). ' +
        'Suit Sync +1 for three of a suit. Rainbow +2, Sequence +1, Mirror +15%, ' +
        'weakness suit majority +25%. All ' + F.comboTotal() +
        ' named combos below stack on top.</p>' +
        '</div>' +
        comboSection('PATTERN COMBOS', F.COMBOS.filter(function (c) { return c.cat === 'pattern'; })) +
        comboSection('SUIT COMBOS', F.COMBOS.filter(function (c) { return c.cat === 'suit'; })) +
        comboSection('RANK COMBOS', F.COMBOS.filter(function (c) { return c.cat === 'rank'; })) +
        comboSection('FEED COMBOS', F.FEED_COMBOS) +
        comboSection('GUARD COMBOS', F.GUARD_COMBOS) +
        comboSection('CHAIN COMBOS', F.CHAIN_COMBOS) +
        comboSection('CHARM-SYNERGY COMBOS', F.SYNERGY_COMBOS) +
        comboSection('DEALER-COUNTER COMBOS', F.COUNTER_COMBOS) +
        comboSection('SYSTEM COMBOS', F.SYSTEM_COMBOS) +
        '<h3 class="display" style="letter-spacing:2px;color:var(--accent);margin:20px 0 8px">DEALER GIMMICKS</h3>' +
        '<table class="chart">' + F.GIMMICKS.map(function (c) {
          return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.desc) + '</td></tr>';
        }).join('') + '</table>' + charmsHtml;
      el('playbook').classList.add('on');
    },
    hidePlaybook: function () { el('playbook').classList.remove('on'); },
    playbookOpen: function () { return el('playbook').classList.contains('on'); },

    // ---------- reward between duels ----------
    showReward: function (opts) {
      // opts: {title, sub, eventText, picks:[{kind,id}], gold, onPick, shop:{...}, tutLock}
      var picks = opts.picks.map(function (p, i) {
        var item = p.kind === 'relic' ? F.relicById(p.id) : F.charmById(p.id);
        var tag = p.kind === 'relic' ? 'BOSS RELIC' : item.family.toUpperCase() + ' CHARM';
        var synergy = '';
        if (p.kind === 'charm') {
          F.SYNERGIES.forEach(function (syn) {
            var other = syn.a === p.id ? syn.b : syn.b === p.id ? syn.a : null;
            if (other && opts.ownedCharms.indexOf(other) >= 0) {
              synergy = '<div class="family-tag" style="margin-left:8px">SYNERGY ACTIVE</div>' +
                '<p>' + esc(syn.desc) + '</p>';
            } else if (other) {
              var otherName = F.charmById(other).name;
              synergy = '<p>Pairs with ' + esc(otherName) + '.</p>';
            }
          });
        }
        return '<button class="pick-card" data-pick="' + i + '">' +
          '<div class="pick-icon">' + F.glyphIcon(item.icon) + '</div>' +
          '<h4>' + esc(item.name) + '</h4><p>' + esc(item.desc) + '</p>' + synergy +
          '<div class="family-tag">' + tag + '</div></button>';
      }).join('');
      var s = opts.shop;
      var strip = '<div class="shop-strip' + (opts.tutLock ? ' tut-lock' : '') + '">' +
        '<div class="strip-item"><h5>Warm meal</h5><p>Heal 15 HP right now.</p>' +
          '<button class="gold-btn" id="rw-heal"' + (opts.gold < F.TUNE.shopHeal ? ' disabled' : '') +
          '>Heal · ' + F.TUNE.shopHeal + ' gold</button></div>' +
        '<div class="strip-item"><h5>Extra discard</h5><p>+1 discard next duel.</p>' +
          '<button class="gold-btn" id="rw-discard"' + (opts.gold < F.TUNE.shopDiscard ? ' disabled' : '') +
          '>Buy · ' + F.TUNE.shopDiscard + ' gold</button></div>' +
        '<div class="strip-item"><h5>Smith</h5><p>+2 chips to a suit, for good. Max +6.</p>' +
          '<button class="gold-btn" id="rw-smith"' + (opts.gold < F.TUNE.shopSmith ? ' disabled' : '') +
          '>Smith · ' + F.TUNE.shopSmith + ' gold</button><div id="smith-suits"></div></div>' +
        '<div class="strip-item"><h5>Side wager</h5><p>Stake 10 gold. Win the next duel in 4 turns, take 20.</p>' +
          '<button class="gold-btn" id="rw-wager"' + (opts.gold < F.TUNE.wagerStake || s.wager ? ' disabled' : '') +
          '>' + (s.wager ? 'Wager placed' : 'Stake 10 gold') + '</button></div>' +
        '<div class="strip-item"><h5>Deck sculpt</h5><p>Remove your lowest card, or add a foil face card. Once per visit.</p>' +
          '<button class="gold-btn" id="rw-sculpt"' + (opts.gold < F.TUNE.sculptCost || s.sculpted ? ' disabled' : '') +
          '>Sculpt · ' + F.TUNE.sculptCost + ' gold</button><div id="sculpt-choice"></div></div>' +
        '<div class="strip-item"><h5>Tip the dealer</h5><p>8 gold now, his first intent next duel drops by 2.</p>' +
          '<button class="gold-btn" id="rw-tip"' + (opts.gold < F.TUNE.tipCost || s.tipped ? ' disabled' : '') +
          '>' + (s.tipped ? 'Tipped' : 'Tip · ' + F.TUNE.tipCost + ' gold') + '</button></div>' +
        '<div class="strip-item"><h5>Bribe the stash</h5><p>Next duel: intent -3 and +1 discard.</p>' +
          '<button class="gold-btn" id="rw-bribe"' + (opts.gold < F.TUNE.bribeCost || s.bribed ? ' disabled' : '') +
          '>' + (s.bribed ? 'Bribed' : 'Bribe · ' + F.TUNE.bribeCost + ' gold') + '</button></div>' +
        '<div class="strip-item"><h5>Train</h5><p>+5 max HP and heal 5. Once per visit.</p>' +
          '<button class="gold-btn" id="rw-train"' + (opts.gold < F.TUNE.trainCost || s.trained ? ' disabled' : '') +
          '>' + (s.trained ? 'Trained' : 'Train · ' + F.TUNE.trainCost + ' gold') + '</button></div>' +
        '<div class="strip-item"><h5>Reroll</h5><p>New charm choices, same price of pride.</p>' +
          '<button class="gold-btn" id="rw-reroll"' + (opts.gold < F.TUNE.shopReroll ? ' disabled' : '') +
          '>Reroll · ' + F.TUNE.shopReroll + ' gold</button></div>' +
        '</div>';
      F.ui.showScreen(
        '<div class="panel-screen" style="max-width:1020px"><h2>' + esc(opts.title) + '</h2>' +
        '<div class="screen-sub">' + esc(opts.sub) + '</div>' +
        (opts.eventText ? '<div id="event-banner' + (opts.tutLock ? '" class="tut-lock' : '') + '">' + opts.eventText + '</div>' : '') +
        '<div class="card-grid">' + picks + '</div>' +
        '<div style="text-align:center;margin-top:20px;font-size:18px">Gold <b style="color:var(--accent)">' +
          opts.gold + '</b> · HP <b>' + opts.hp + ' / ' + opts.maxHp + '</b></div>' +
        strip + '</div>');
      currentScreen.querySelectorAll('[data-pick]').forEach(function (b) {
        b.addEventListener('click', function () { opts.onPick(opts.picks[+b.dataset.pick]); });
      });
      var wire = function (id, fn) {
        var b = el(id);
        if (b) b.addEventListener('click', fn);
      };
      wire('rw-heal', function () { s.onHeal(); });
      wire('rw-discard', function () { s.onDiscard(); });
      wire('rw-wager', function () { s.onWager(); });
      wire('rw-tip', function () { s.onTip(); });
      wire('rw-reroll', function () { s.onReroll(); });
      wire('rw-bribe', function () { s.onBribe(); });
      wire('rw-train', function () { s.onTrain(); });
      wire('rw-smith', function () {
        el('smith-suits').innerHTML = F.SUITS.map(function (suit) {
          return '<button class="tool-btn" data-smith="' + suit + '" style="margin:8px 3px 0">' +
            F.suitIcon(suit) + ' ' + F.SUIT_NAME[suit] + '</button>';
        }).join('');
        currentScreen.querySelectorAll('[data-smith]').forEach(function (b) {
          b.addEventListener('click', function () { s.onSmith(b.dataset.smith); });
        });
      });
      wire('rw-sculpt', function () {
        el('sculpt-choice').innerHTML =
          '<button class="tool-btn" id="sculpt-remove" style="margin:8px 3px 0">Remove lowest</button>' +
          '<button class="tool-btn" id="sculpt-add" style="margin:8px 3px 0">Add foil face</button>';
        el('sculpt-remove').addEventListener('click', function () { s.onSculpt('remove'); });
        el('sculpt-add').addEventListener('click', function () { s.onSculpt('add'); });
      });
    },

    // ---------- win / loss ----------
    showEnd: function (opts) {
      // opts: {win, title, sub, stats, achievementsNew, coinsEarned}
      var stats = opts.stats.map(function (st) {
        return '<div class="end-stat"><div class="stat-num">' + st.num + '</div>' +
          '<div class="stat-label">' + esc(st.label) + '</div></div>';
      }).join('');
      var ach = F.ACHIEVEMENTS.map(function (a) {
        var got = !!F.meta.achievements[a.id];
        return '<div class="ach-card' + (got ? '' : ' locked') + '">' +
          '<div class="ach-star">' + F.starIcon(got) + '</div>' +
          '<h4>' + esc(a.name) + '</h4><p>' + esc(a.desc) + '</p></div>';
      }).join('');
      var ladder = F.DEALERS.map(function (d, i) {
        var beaten = i < opts.dealersBeaten;
        return '<div class="ladder-seat' + (beaten ? ' beaten' : '') + '">' +
          '<img src="dealers/' + d.id + '.svg" alt="' + esc(d.name) + '">' +
          '<div class="seat-name">' + esc(d.name.replace(' the ', ' ')) + '</div>' +
          '<div class="seat-hp">' + (beaten ? 'beaten' : d.hp + ' HP') + '</div></div>';
      }).join('');
      F.ui.showScreen(
        '<div class="panel-screen" style="max-width:1020px"><h2>' + esc(opts.title) + '</h2>' +
        '<div class="screen-sub">' + esc(opts.sub) + '</div>' +
        '<div class="end-stats">' + stats + '</div>' +
        (opts.coinsEarned ? '<div style="text-align:center;font-size:19px;margin-bottom:6px">' +
          'Coins earned this run: <b style="color:var(--accent)">+' + opts.coinsEarned + '</b> · balance ' +
          '<b class="coin-count">' + F.meta.coins + '</b></div>' : '') +
        '<div id="ladder-strip" style="margin-top:16px">' + ladder + '</div>' +
        '<h3 class="display" style="text-align:center;letter-spacing:2.5px;color:var(--accent);margin:28px 0 16px">ACHIEVEMENTS</h3>' +
        '<div class="ach-grid">' + ach + '</div>' +
        '<div style="text-align:center;margin-top:28px">' +
        '<button class="gold-btn" id="end-again" style="font-size:18px;padding:15px 36px">Play again</button> ' +
        '<button class="gold-btn" id="end-shop" style="font-size:18px;padding:15px 36px">Shop</button> ' +
        '<button class="gold-btn" id="end-menu" style="font-size:18px;padding:15px 36px">Main menu</button>' +
        '</div></div>');
      el('end-again').addEventListener('click', function () {
        F.game.startRun(selectedMode, null, ascension);
      });
      el('end-shop').addEventListener('click', function () { F.ui.showShop('skins'); });
      el('end-menu').addEventListener('click', function () { F.ui.showMenu(); });
    },
  };
})(window.FTD);

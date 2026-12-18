// FEED THE DEALER - card rendering. Faces and backs are procedural canvas
// art in the premium-deck tradition: double foil frame with guilloche ticks,
// linen microtexture, true pip layouts, court regalia, an Ace wreath and a
// symmetric two-way back with an F medallion. Fantasy surfaces (lava stone,
// galaxy, dragon scale...) repaint face, back and the gilded 3D edge while
// rank and suit stay high-contrast. No chip value is ever printed on a card:
// points live in the Playbook. Geometry and materials are shared and cached
// so a full table stays cheap on mobile GPUs.
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  var W = 450, H = 630;
  var faceCache = {}, backCache = {};
  var sharedGeo = null, sharedPlane = null;

  F.CARD_W = 0.78;
  F.CARD_H = 1.1;

  // Theme palettes: bg gradient, ink, accent, edge colour for the 3D rim.
  var THEMES = {
    classic: { bg: ['#fdfaf2', '#f3ead6'], ink: '#23202a', red: '#b3273a',
               accent: '#c9a44a', edge: 0xc9a44a, dark: false },
    pearl:   { bg: ['#fdf6f8', '#f0e2ea'], ink: '#3a2a3a', red: '#c04a6d',
               accent: '#d89ab8', edge: 0xe8c8d8, dark: false },
    diamond: { bg: ['#f7f4ec', '#e9e2d2'], ink: '#26221c', red: '#a82a3a',
               accent: '#b89a58', edge: 0xd8c088, dark: false },
    matte:   { bg: ['#1c1c20', '#121215'], ink: '#f0ead8', red: '#ff7a8a',
               accent: '#c9a44a', edge: 0x3a3a40, dark: true },
    holo:    { bg: ['#f4f0fa', '#e2dcf2'], ink: '#2a2440', red: '#c03a6d',
               accent: '#8a6fd8', edge: 0xb8a8f0, dark: false },
    candy:   { bg: ['#fff0f4', '#ffd9e4'], ink: '#5c2440', red: '#e04a7a',
               accent: '#ff8ab0', edge: 0xffa8c4, dark: false },
    sakura:  { bg: ['#fdf2f2', '#f6dede'], ink: '#4a2a30', red: '#c04a5c',
               accent: '#e8a8b0', edge: 0xf0c4cc, dark: false },
    ice:     { bg: ['#eaf6fc', '#c8e4f4'], ink: '#16324a', red: '#c03a5c',
               accent: '#6fb8d8', edge: 0xa8dcf4, dark: false },
    lava:    { bg: ['#221a18', '#120d0c'], ink: '#ffe8d8', red: '#ff9a5c',
               accent: '#ff7a2a', edge: 0xff7a2a, dark: true },
    galaxy:  { bg: ['#1a1430', '#0c0820'], ink: '#f0eaff', red: '#ff8ab0',
               accent: '#9a7af0', edge: 0x8a6ff0, dark: true },
    dragon:  { bg: ['#0f2e22', '#081c14'], ink: '#eafff2', red: '#ffb08a',
               accent: '#3fd8a0', edge: 0x3fd8a0, dark: true },
  };
  F.themeFor = function (surfaceId) {
    var s = F.surfaceById(surfaceId);
    return THEMES[s.theme || 'classic'] || THEMES.classic;
  };

  function rngFor(str) { return F.makeRng(F.hashSeed(str)); }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- theme background painters (face + back share them) ----
  function paintTheme(ctx, themeId, seedStr) {
    var t = THEMES[themeId || 'classic'] || THEMES.classic;
    var grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, t.bg[0]);
    grad.addColorStop(1, t.bg[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    var rng = rngFor(seedStr + themeId);
    var i, x, y;
    if (themeId === 'pearl') {
      var sheen = ctx.createLinearGradient(0, 0, W, H);
      sheen.addColorStop(0, 'rgba(255,220,240,0)');
      sheen.addColorStop(0.45, 'rgba(255,230,245,0.55)');
      sheen.addColorStop(0.6, 'rgba(210,230,255,0.4)');
      sheen.addColorStop(1, 'rgba(255,220,240,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, W, H);
    } else if (themeId === 'diamond') {
      ctx.strokeStyle = 'rgba(150,125,80,0.28)';
      ctx.lineWidth = 2;
      var step = 46;
      for (x = -H; x < W + H; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + H, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(201,164,74,0.5)';
      for (x = step / 2; x < W; x += step) {
        for (y = step / 2; y < H; y += step) {
          ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
          ctx.fillRect(-4, -4, 8, 8); ctx.restore();
        }
      }
    } else if (themeId === 'holo') {
      var bands = ['rgba(255,150,200,0.30)', 'rgba(150,220,255,0.30)',
                   'rgba(190,255,190,0.28)', 'rgba(255,230,150,0.30)'];
      bands.forEach(function (col, bi) {
        ctx.fillStyle = col;
        ctx.beginPath();
        var off = bi * 130 - 120;
        ctx.moveTo(off, H); ctx.lineTo(off + 220, 0);
        ctx.lineTo(off + 330, 0); ctx.lineTo(off + 110, H);
        ctx.closePath(); ctx.fill();
      });
    } else if (themeId === 'candy') {
      ctx.save();
      ctx.translate(W / 2, H / 2); ctx.rotate(-0.5);
      for (i = -8; i < 9; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,120,165,0.35)' : 'rgba(255,255,255,0.5)';
        ctx.fillRect(i * 64, -H, 32, H * 2);
      }
      ctx.restore();
      var sprinkle = ['#ff5c8a', '#5cc8ff', '#ffd75c', '#7ae08a', '#b88aff'];
      for (i = 0; i < 90; i++) {
        ctx.save();
        ctx.translate(rng() * W, rng() * H);
        ctx.rotate(rng() * Math.PI);
        ctx.fillStyle = sprinkle[Math.floor(rng() * sprinkle.length)];
        roundRect(ctx, -9, -3, 18, 6, 3); ctx.fill();
        ctx.restore();
      }
    } else if (themeId === 'sakura') {
      for (i = 0; i < 26; i++) {
        x = rng() * W; y = rng() * H;
        var s = 10 + rng() * 22;
        ctx.save();
        ctx.translate(x, y); ctx.rotate(rng() * Math.PI * 2);
        ctx.fillStyle = 'rgba(244,168,188,' + (0.35 + rng() * 0.4) + ')';
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.bezierCurveTo(s * 0.8, -s * 0.4, s * 0.6, s * 0.7, 0, s);
        ctx.bezierCurveTo(-s * 0.6, s * 0.7, -s * 0.8, -s * 0.4, 0, -s);
        ctx.fill();
        ctx.restore();
      }
      // branch sweeping from the top corner
      ctx.strokeStyle = 'rgba(90,50,50,0.55)';
      ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, 60);
      ctx.bezierCurveTo(120, 40, 220, 90, 330, 30);
      ctx.stroke();
    } else if (themeId === 'ice') {
      for (i = 0; i < 34; i++) {
        x = rng() * W; y = rng() * H;
        var r = 30 + rng() * 90;
        ctx.fillStyle = 'rgba(255,255,255,' + (0.05 + rng() * 0.13) + ')';
        ctx.beginPath();
        var sides = 5 + Math.floor(rng() * 3);
        for (var k = 0; k < sides; k++) {
          var a = (k / sides) * Math.PI * 2 + rng() * 0.5;
          var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(140,200,235,0.35)';
        ctx.lineWidth = 1.5; ctx.stroke();
      }
      for (i = 0; i < 60; i++) { // frost sparkle
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillRect(rng() * W, rng() * H, 2.5, 2.5);
      }
    } else if (themeId === 'lava') {
      // dark stone plates
      for (i = 0; i < 22; i++) {
        x = rng() * W; y = rng() * H;
        var rr = 50 + rng() * 110;
        ctx.fillStyle = 'rgba(' + (30 + rng() * 26) + ',' + (22 + rng() * 16) + ',20,0.85)';
        ctx.beginPath();
        var sd = 6;
        for (var m = 0; m < sd; m++) {
          var ang = (m / sd) * Math.PI * 2 + rng() * 0.6;
          var qx = x + Math.cos(ang) * rr, qy = y + Math.sin(ang) * rr;
          if (m === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
        }
        ctx.closePath(); ctx.fill();
      }
      // glowing cracks: bright core, orange halo
      for (i = 0; i < 9; i++) {
        var cx = rng() * W, cy = rng() * H;
        var pts = [[cx, cy]];
        for (var j = 0; j < 6; j++) {
          cx += (rng() - 0.5) * 150; cy += (rng() - 0.35) * 130;
          pts.push([cx, cy]);
        }
        [['rgba(255,90,20,0.35)', 9], ['rgba(255,140,40,0.8)', 4],
         ['rgba(255,220,150,0.95)', 1.8]].forEach(function (pass) {
          ctx.strokeStyle = pass[0]; ctx.lineWidth = pass[1];
          ctx.lineJoin = 'round'; ctx.lineCap = 'round';
          ctx.beginPath();
          pts.forEach(function (p, pi) {
            if (pi === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
          });
          ctx.stroke();
        });
      }
    } else if (themeId === 'galaxy') {
      var neb = [['rgba(138,90,240,0.5)', 0.3, 0.25], ['rgba(240,90,180,0.35)', 0.75, 0.6],
                 ['rgba(70,140,255,0.4)', 0.55, 0.85], ['rgba(255,180,90,0.22)', 0.2, 0.75]];
      neb.forEach(function (n) {
        var g = ctx.createRadialGradient(W * n[1], H * n[2], 10, W * n[1], H * n[2], 240);
        g.addColorStop(0, n[0]);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      });
      for (i = 0; i < 190; i++) {
        var sr = rng() * 2.2 + 0.4;
        ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + rng() * 0.65) + ')';
        ctx.beginPath();
        ctx.arc(rng() * W, rng() * H, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (themeId === 'dragon') {
      var scaleR = 44;
      for (y = -1; y < H / (scaleR * 0.62) + 1; y++) {
        for (x = -1; x < W / scaleR + 1; x++) {
          var sx = x * scaleR + (y % 2 ? scaleR / 2 : 0);
          var sy = y * scaleR * 0.62;
          var sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, scaleR);
          sg.addColorStop(0, 'rgba(90,220,170,0.5)');
          sg.addColorStop(0.75, 'rgba(24,90,64,0.55)');
          sg.addColorStop(1, 'rgba(6,30,20,0.9)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(sx, sy, scaleR, 0, Math.PI);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(63,216,160,0.4)';
          ctx.lineWidth = 1.6; ctx.stroke();
        }
      }
    } else {
      // classic linen crosshatch
      ctx.strokeStyle = t.dark ? 'rgba(255,255,255,0.05)' : 'rgba(120,100,60,0.07)';
      ctx.lineWidth = 1;
      for (x = 0; x < W; x += 5) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (y = 0; y < H; y += 5) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
    }
    return t;
  }

  function foilFrame(ctx, t) {
    var grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, t.accent);
    grad.addColorStop(0.5, t.dark ? '#fff2d8' : '#8a6a2a');
    grad.addColorStop(1, t.accent);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5;
    roundRect(ctx, 14, 14, W - 28, H - 28, 26); ctx.stroke();
    ctx.lineWidth = 1.6;
    roundRect(ctx, 26, 26, W - 52, H - 52, 20); ctx.stroke();
    // guilloche ticks along the inner frame
    ctx.fillStyle = t.accent;
    var tick = function (x, y) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3.4, -3.4, 6.8, 6.8); ctx.restore();
    };
    for (var x = 52; x < W - 40; x += 26) { tick(x, 20); tick(x, H - 20); }
    for (var y = 52; y < H - 40; y += 26) { tick(20, y); tick(W - 20, y); }
  }

  function suitPath(ctx, suit, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 50, s / 50);
    ctx.beginPath();
    if (suit === 'hearts') {
      ctx.moveTo(0, 34);
      ctx.bezierCurveTo(-46, 2, -30, -36, -13, -36);
      ctx.bezierCurveTo(-4, -36, 0, -28, 0, -20);
      ctx.bezierCurveTo(0, -28, 4, -36, 13, -36);
      ctx.bezierCurveTo(30, -36, 46, 2, 0, 34);
    } else if (suit === 'diamonds') {
      ctx.moveTo(0, -40); ctx.lineTo(27, 0); ctx.lineTo(0, 40); ctx.lineTo(-27, 0);
      ctx.closePath();
    } else if (suit === 'spades') {
      ctx.moveTo(0, -42);
      ctx.bezierCurveTo(34, -6, 44, 8, 32, 22);
      ctx.bezierCurveTo(22, 33, 8, 30, 4, 22);
      ctx.lineTo(10, 40); ctx.lineTo(-10, 40); ctx.lineTo(-4, 22);
      ctx.bezierCurveTo(-8, 30, -22, 33, -32, 22);
      ctx.bezierCurveTo(-44, 8, -34, -6, 0, -42);
    } else { // clubs
      ctx.arc(0, -20, 19, 0, Math.PI * 2);
      ctx.moveTo(19, 12);
      ctx.arc(0, 12, 0.1, 0, Math.PI * 2);
      ctx.moveTo(-19 + 0, 14);
      ctx.arc(-19, 14, 19, 0, Math.PI * 2);
      ctx.moveTo(19 + 19, 14);
      ctx.arc(19, 14, 19, 0, Math.PI * 2);
      ctx.moveTo(4, 20); ctx.lineTo(10, 42); ctx.lineTo(-10, 42); ctx.lineTo(-4, 20);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  // Pip layouts on a 3-col grid (x: 0.30/0.50/0.70, rows mirrored).
  var PIP_LAYOUT = {
    2: [[.5,.16],[.5,.84]],
    3: [[.5,.16],[.5,.5],[.5,.84]],
    4: [[.3,.16],[.7,.16],[.3,.84],[.7,.84]],
    5: [[.3,.16],[.7,.16],[.5,.5],[.3,.84],[.7,.84]],
    6: [[.3,.16],[.7,.16],[.3,.5],[.7,.5],[.3,.84],[.7,.84]],
    7: [[.3,.14],[.7,.14],[.5,.32],[.3,.5],[.7,.5],[.3,.86],[.7,.86]],
    8: [[.3,.14],[.7,.14],[.5,.32],[.3,.5],[.7,.5],[.5,.68],[.3,.86],[.7,.86]],
    9: [[.3,.13],[.7,.13],[.3,.38],[.7,.38],[.5,.5],[.3,.62],[.7,.62],[.3,.87],[.7,.87]],
    10:[[.3,.12],[.7,.12],[.5,.25],[.3,.38],[.7,.38],[.3,.62],[.7,.62],[.5,.75],[.3,.88],[.7,.88]],
  };

  function cornerIndex(ctx, card, t, flip) {
    var color = (card.suit === 'hearts' || card.suit === 'diamonds') ? t.red : t.ink;
    ctx.save();
    if (flip) { ctx.translate(W, H); ctx.rotate(Math.PI); }
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.font = '800 64px Cinzel, Georgia, serif';
    ctx.fillText(card.joker ? 'J' : F.rankLabel(card.rank), 58, 82);
    suitPath(ctx, card.suit, 58, 128, 34);
    ctx.restore();
  }

  function courtPanel(ctx, card, t) {
    var cx = W / 2, cy = H / 2;
    var color = (card.suit === 'hearts' || card.suit === 'diamonds') ? t.red : t.ink;
    // arched panel with lattice
    ctx.save();
    roundRect(ctx, cx - 118, cy - 208, 236, 416, 110);
    ctx.clip();
    var g = ctx.createLinearGradient(cx, cy - 208, cx, cy + 208);
    g.addColorStop(0, t.dark ? 'rgba(255,255,255,0.14)' : 'rgba(201,164,74,0.18)');
    g.addColorStop(1, t.dark ? 'rgba(0,0,0,0.25)' : 'rgba(120,80,30,0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 118, cy - 208, 236, 416);
    ctx.strokeStyle = 'rgba(201,164,74,0.35)';
    ctx.lineWidth = 1.4;
    for (var i = -8; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 30 - 200, cy - 220);
      ctx.lineTo(cx + i * 30 + 200, cy + 220);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + i * 30 + 200, cy - 220);
      ctx.lineTo(cx + i * 30 - 200, cy + 220);
      ctx.stroke();
    }
    // robe chevrons
    ctx.fillStyle = color;
    for (var r = 0; r < 4; r++) {
      ctx.beginPath();
      var ry = cy + 60 + r * 38;
      ctx.moveTo(cx - 92, ry + 34);
      ctx.lineTo(cx, ry - 16);
      ctx.lineTo(cx + 92, ry + 34);
      ctx.lineTo(cx + 92, ry + 52);
      ctx.lineTo(cx, ry + 4);
      ctx.lineTo(cx - 92, ry + 52);
      ctx.closePath();
      ctx.globalAlpha = 0.75 - r * 0.13;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // face disc
    ctx.fillStyle = t.dark ? '#e8dcc8' : '#f6e8d4';
    ctx.beginPath(); ctx.arc(cx, cy - 62, 58, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = t.accent; ctx.lineWidth = 4; ctx.stroke();
    // simple serene face
    ctx.fillStyle = '#3a2c22';
    ctx.beginPath(); ctx.arc(cx - 20, cy - 70, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 20, cy - 70, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy - 44, 16, 0.25, Math.PI - 0.25); ctx.stroke();
    ctx.fillStyle = 'rgba(240,150,160,0.55)';
    ctx.beginPath(); ctx.arc(cx - 36, cy - 50, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 36, cy - 50, 10, 0, Math.PI * 2); ctx.fill();
    // regalia per rank: K crown, Q tiara, J cap
    ctx.fillStyle = t.accent;
    if (card.rank === 13) {
      ctx.beginPath();
      ctx.moveTo(cx - 52, cy - 108);
      ctx.lineTo(cx - 52, cy - 158); ctx.lineTo(cx - 26, cy - 126);
      ctx.lineTo(cx, cy - 168); ctx.lineTo(cx + 26, cy - 126);
      ctx.lineTo(cx + 52, cy - 158); ctx.lineTo(cx + 52, cy - 108);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = color;
      [-32, 0, 32].forEach(function (dx) {
        ctx.beginPath(); ctx.arc(cx + dx, cy - 122, 7, 0, Math.PI * 2); ctx.fill();
      });
    } else if (card.rank === 12) {
      ctx.beginPath();
      ctx.moveTo(cx - 46, cy - 104);
      ctx.quadraticCurveTo(cx, cy - 162, cx + 46, cy - 104);
      ctx.quadraticCurveTo(cx, cy - 128, cx - 46, cy - 104);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(cx, cy - 140, 10, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - 50, cy - 100);
      ctx.quadraticCurveTo(cx - 58, cy - 160, cx - 6, cy - 150);
      ctx.quadraticCurveTo(cx + 40, cy - 168, cx + 34, cy - 118);
      ctx.quadraticCurveTo(cx + 54, cy - 104, cx + 50, cy - 96);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(cx + 40, cy - 126, 11, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 4;
    roundRect(ctx, cx - 118, cy - 208, 236, 416, 110); ctx.stroke();
    // big suit under the panel
    ctx.fillStyle = color;
    suitPath(ctx, card.suit, cx, cy + 262, 40);
  }

  function aceWreath(ctx, card, t) {
    var cx = W / 2, cy = H / 2;
    var color = (card.suit === 'hearts' || card.suit === 'diamonds') ? t.red : t.ink;
    // laurel wreath: two arcs of leaves
    ctx.fillStyle = t.accent;
    for (var side = -1; side <= 1; side += 2) {
      for (var i = 0; i < 9; i++) {
        var a = Math.PI * 0.5 + side * (0.35 + i * 0.26);
        var x = cx + Math.cos(a) * 128;
        var y = cy + Math.sin(a) * 158;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a + Math.PI / 2 + side * 0.5);
        ctx.beginPath();
        ctx.ellipse(0, 0, 11, 26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.fillStyle = color;
    suitPath(ctx, card.suit, cx, cy - 6, 150);
    ctx.font = '800 44px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = t.accent;
    ctx.fillText('A', cx, cy + 208);
  }

  function jokerFace(ctx, t) {
    var cx = W / 2, cy = H / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = t.accent;
    ctx.font = '800 58px Cinzel, Georgia, serif';
    ctx.fillText('THE STRAY', cx, cy - 190);
    // jester cap with bells
    var cols = ['#c0392b', '#2471a3', '#c9a44a'];
    [-1, 0, 1].forEach(function (k, i) {
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.moveTo(cx + k * 30 - 34, cy - 84);
      ctx.quadraticCurveTo(cx + k * 118, cy - 190, cx + k * 132, cy - 96);
      ctx.quadraticCurveTo(cx + k * 70, cy - 120, cx + k * 30 + 34, cy - 84);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8c85c';
      ctx.beginPath();
      ctx.arc(cx + k * 132, cy - 92, 14, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#f6e8d4';
    ctx.beginPath(); ctx.arc(cx, cy - 20, 72, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = t.accent; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#3a2c22';
    ctx.beginPath(); ctx.arc(cx - 24, cy - 34, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 24, cy - 34, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy + 2, 30, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = 'rgba(240,120,140,0.6)';
    ctx.beginPath(); ctx.arc(cx - 44, cy - 8, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 44, cy - 8, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.ink;
    ctx.font = '600 34px Fraunces, Georgia, serif';
    ctx.fillText('wild - copies your best', cx, cy + 128);
    ctx.fillStyle = t.accent;
    ctx.font = '800 40px Cinzel, Georgia, serif';
    ctx.fillText('WILD', cx, cy + 196);
  }

  function cursedFace(ctx, card, t) {
    var cx = W / 2, cy = H / 2;
    // a sad little crumb with a curse swirl
    ctx.fillStyle = '#8a6a4a';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 30, 86, 66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a8845c';
    ctx.beginPath();
    ctx.ellipse(cx - 24, cy + 6, 52, 40, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2c22';
    ctx.beginPath(); ctx.arc(cx - 26, cy + 22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 26, cy + 22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy + 66, 20, Math.PI + 0.4, -0.4); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,70,200,0.85)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (var a = 0; a < Math.PI * 5; a += 0.2) {
      var r = 8 + a * 9;
      var x = cx + Math.cos(a) * r;
      var y = cy - 110 + Math.sin(a) * r * 0.62;
      if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7a4ac8';
    ctx.font = '800 46px Cinzel, Georgia, serif';
    ctx.fillText('CURSED', cx, cy + 168);
    ctx.font = '600 30px Fraunces, Georgia, serif';
    ctx.fillStyle = t.ink;
    ctx.fillText('feed it, do not play it', cx, cy + 212);
  }

  // Accessories drawn small on the face, large on the back.
  function drawAccessory(ctx, accId, big) {
    var cx = W / 2, cy = big ? H / 2 : H - 86;
    var s = big ? 1 : 0.42;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    if (accId === 'wax') {
      ctx.fillStyle = '#8e1f2f';
      ctx.beginPath();
      for (var i = 0; i < 14; i++) {
        var a = (i / 14) * Math.PI * 2;
        var r = 74 + Math.sin(i * 2.7) * 9;
        var x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a82a3c';
      ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,200,190,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#f4d8c8';
      ctx.font = '800 64px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('F', 0, 24);
    } else if (accId === 'ribbon') {
      ctx.fillStyle = '#a82a4a';
      ctx.fillRect(-W / 2, -26, W, 52);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-W / 2, -26, W, 12);
      // bow
      ctx.fillStyle = '#c03a5c';
      [-1, 1].forEach(function (k) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(k * 92, -62, k * 104, 0);
        ctx.quadraticCurveTo(k * 92, 62, 0, 0);
        ctx.fill();
      });
      ctx.fillStyle = '#8e1f3c';
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
    } else if (accId === 'corners') {
      ctx.restore();
      var pts = [[16, 16, 1, 1], [W - 16, 16, -1, 1], [16, H - 16, 1, -1], [W - 16, H - 16, -1, -1]];
      pts.forEach(function (p) {
        ctx.save();
        ctx.translate(p[0], p[1]);
        ctx.scale(p[2], p[3]);
        var g = ctx.createLinearGradient(0, 0, 90, 90);
        g.addColorStop(0, '#e8c85c'); g.addColorStop(1, '#8a6a2a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 96); ctx.lineTo(0, 24);
        ctx.quadraticCurveTo(0, 0, 24, 0);
        ctx.lineTo(96, 0); ctx.lineTo(96, 30);
        ctx.quadraticCurveTo(48, 34, 34, 48);
        ctx.lineTo(30, 96);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#6a4e1c';
        ctx.beginPath(); ctx.arc(30, 30, 6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      return;
    } else if (accId === 'gem') {
      var gems = ['#e04a6d', '#4ac8e0', '#7ae08a', '#b88aff', '#ffd75c'];
      for (var gi = 0; gi < 5; gi++) {
        var gx = (gi - 2) * 76;
        ctx.save();
        ctx.translate(gx, 0);
        ctx.fillStyle = gems[gi];
        ctx.beginPath();
        ctx.moveTo(0, -34); ctx.lineTo(26, -8); ctx.lineTo(0, 38); ctx.lineTo(-26, -8);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.moveTo(0, -34); ctx.lineTo(26, -8); ctx.lineTo(-26, -8);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#c9a44a'; ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, -34); ctx.lineTo(26, -8); ctx.lineTo(0, 38); ctx.lineTo(-26, -8);
        ctx.closePath(); ctx.stroke();
        ctx.restore();
      }
    } else if (accId === 'chain') {
      ctx.strokeStyle = '#c9a44a';
      ctx.lineWidth = 7;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.moveTo(-W / 2 + 20, -120);
      ctx.quadraticCurveTo(0, 90, W / 2 - 20, -120);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e8c85c';
      ctx.beginPath(); ctx.arc(0, 42, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a6a2a';
      ctx.font = '800 36px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('F', 0, 55);
    }
    ctx.restore();
  }

  F.faceTexture = function (card) {
    var surface = F.meta.equipped.surface;
    var acc = F.meta.equipped.acc;
    var key = [card.rank, card.suit, card.joker ? 'j' : '', card.cursed ? 'c' : '',
               card.foil ? 'f' : '', card.signature ? 's' : '', surface, acc].join('|');
    if (faceCache[key]) return faceCache[key];
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var surf = F.surfaceById(surface);
    var t = paintTheme(ctx, surf.theme || 'classic', 'face' + card.rank + card.suit);
    foilFrame(ctx, t);
    if (card.joker) {
      jokerFace(ctx, t);
    } else if (card.cursed) {
      cursedFace(ctx, card, t);
      cornerIndex(ctx, card, t, false);
      cornerIndex(ctx, card, t, true);
    } else if (card.rank === 14) {
      aceWreath(ctx, card, t);
      cornerIndex(ctx, card, t, false);
      cornerIndex(ctx, card, t, true);
    } else if (card.rank >= 11) {
      courtPanel(ctx, card, t);
      cornerIndex(ctx, card, t, false);
      cornerIndex(ctx, card, t, true);
    } else {
      var color = (card.suit === 'hearts' || card.suit === 'diamonds') ? t.red : t.ink;
      ctx.fillStyle = color;
      var layout = PIP_LAYOUT[card.rank] || [];
      layout.forEach(function (p) {
        var flip = p[1] > 0.55;
        ctx.save();
        ctx.translate(p[0] * W, 60 + p[1] * (H - 120));
        if (flip) ctx.rotate(Math.PI);
        ctx.translate(-p[0] * W, -(60 + p[1] * (H - 120)));
        // foil shadow under pip
        ctx.save();
        ctx.translate(2.5, 3.5);
        ctx.fillStyle = 'rgba(201,164,74,0.45)';
        suitPath(ctx, card.suit, p[0] * W, 60 + p[1] * (H - 120), 62);
        ctx.restore();
        ctx.fillStyle = color;
        suitPath(ctx, card.suit, p[0] * W, 60 + p[1] * (H - 120), 62);
        ctx.restore();
      });
      cornerIndex(ctx, card, t, false);
      cornerIndex(ctx, card, t, true);
    }
    if (card.foil) {
      var fg = ctx.createLinearGradient(0, 0, W, H);
      fg.addColorStop(0, 'rgba(190,140,255,0.20)');
      fg.addColorStop(0.5, 'rgba(255,220,150,0.10)');
      fg.addColorStop(1, 'rgba(140,220,255,0.20)');
      ctx.fillStyle = fg;
      roundRect(ctx, 8, 8, W - 16, H - 16, 30); ctx.fill();
      ctx.fillStyle = t.accent;
      ctx.font = '800 30px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('FOIL', W / 2, 58);
    }
    if (card.signature) {
      ctx.fillStyle = t.accent;
      ctx.font = '800 28px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('SIGNATURE', W / 2, H - 44);
    }
    if (acc && acc !== 'none') drawAccessory(ctx, acc, false);
    var tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    faceCache[key] = tex;
    return tex;
  };

  F.backTexture = function () {
    var skin = F.skinById(F.meta.equipped.skin);
    var surface = F.meta.equipped.surface;
    var acc = F.meta.equipped.acc;
    var back = F.meta.equipped.back;
    var key = [skin.id, surface, acc, back].join('|');
    if (backCache[key]) return backCache[key];
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var surf = F.surfaceById(surface);
    var t;
    if (surf.theme) {
      t = paintTheme(ctx, surf.theme, 'back');
    } else {
      // skin-coloured back with lattice
      var grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, skin.back);
      grad.addColorStop(1, skin.feltDark);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      t = { accent: skin.backInk, ink: skin.backInk, red: skin.backInk, dark: true };
      ctx.strokeStyle = skin.backInk;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 2;
      for (var x = -H; x < W + H; x += 34) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + H, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    foilFrame(ctx, t);
    var cx = W / 2, cy = H / 2;
    if (back === 'rosette') {
      // guilloche rosette: many rotated ellipses
      ctx.strokeStyle = t.accent;
      for (var i = 0; i < 24; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i / 24) * Math.PI * 2);
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, -92, 42, 96, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    // medallion + wreath (two-way symmetric)
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, 104, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 88, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = t.accent;
    for (var side = -1; side <= 1; side += 2) {
      for (var li = 0; li < 7; li++) {
        var a = Math.PI * 0.5 + side * (0.4 + li * 0.3);
        ctx.save();
        ctx.translate(cx + Math.cos(a) * 128, cy + Math.sin(a) * 128);
        ctx.rotate(a + Math.PI / 2 + side * 0.5);
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = t.accent;
    ctx.font = '800 ' + (back === 'monogram' ? 170 : 120) + 'px Cinzel, Georgia, serif';
    ctx.fillText('F', cx, cy + (back === 'monogram' ? 62 : 44));
    ctx.font = '800 30px Cinzel, Georgia, serif';
    ctx.fillText('FEED THE DEALER', cx, 84);
    ctx.save();
    ctx.translate(cx, H - 84);
    ctx.rotate(Math.PI);
    ctx.fillText('FEED THE DEALER', 0, 10);
    ctx.restore();
    if (acc && acc !== 'none') drawAccessory(ctx, acc, true);
    var tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    backCache[key] = tex;
    return tex;
  };

  F.clearTextureCaches = function () {
    Object.keys(faceCache).forEach(function (k) { faceCache[k].dispose(); });
    Object.keys(backCache).forEach(function (k) { backCache[k].dispose(); });
    faceCache = {};
    backCache = {};
  };

  // ---- 3D card mesh: extruded core with gilded edge + face/back planes ----
  function cardGeometry() {
    if (sharedGeo) return sharedGeo;
    var w = F.CARD_W, h = F.CARD_H, r = 0.07;
    var shape = new THREE.Shape();
    var x = -w / 2, y = -h / 2;
    shape.moveTo(x + r, y);
    shape.lineTo(x + w - r, y);
    shape.quadraticCurveTo(x + w, y, x + w, y + r);
    shape.lineTo(x + w, y + h - r);
    shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    shape.lineTo(x + r, y + h);
    shape.quadraticCurveTo(x, y + h, x, y + h - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
    sharedGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.016, bevelEnabled: true,
      bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2,
      curveSegments: 6,
    });
    sharedGeo.translate(0, 0, -0.008);
    sharedPlane = new THREE.PlaneGeometry(w - 0.012, h - 0.012);
    return sharedGeo;
  }

  var edgeMats = {};
  function edgeMaterial() {
    var surface = F.meta.equipped.surface;
    var skin = F.skinById(F.meta.equipped.skin);
    var key = surface + '|' + skin.id;
    if (edgeMats[key]) return edgeMats[key];
    var theme = F.themeFor(surface);
    var color = surface === 'linen' ? new THREE.Color(skin.trim).getHex() : theme.edge;
    var mat = new THREE.MeshStandardMaterial({
      color: color, metalness: 0.72, roughness: 0.3,
    });
    if (surface === 'lava' || surface === 'galaxy' || surface === 'dragon') {
      mat.emissive = new THREE.Color(color);
      mat.emissiveIntensity = 0.35;
    }
    edgeMats[key] = mat;
    return mat;
  }

  // Build one card group. userData: {card, faceMat, backMat, core}
  F.makeCardMesh = function (card) {
    cardGeometry();
    var group = new THREE.Group();
    var core = new THREE.Mesh(sharedGeo, edgeMaterial());
    core.castShadow = true;
    group.add(core);
    var faceMat = new THREE.MeshStandardMaterial({
      map: F.faceTexture(card), roughness: card.foil ? 0.2 : 0.38,
      metalness: card.foil ? 0.42 : 0.05,
    });
    if (card.foil) {
      faceMat.emissive = new THREE.Color(0x2a1a4a);
      faceMat.emissiveIntensity = 0.35;
    }
    var face = new THREE.Mesh(sharedPlane, faceMat);
    face.position.z = 0.0165;
    group.add(face);
    var backTex = F.backTexture();
    var backMat = new THREE.MeshStandardMaterial({
      map: backTex, roughness: 0.34, metalness: 0.08,
      emissive: 0xffffff, emissiveMap: backTex, emissiveIntensity: 0.28,
    });
    var back = new THREE.Mesh(sharedPlane, backMat);
    back.position.z = -0.0165;
    back.rotation.y = Math.PI;
    group.add(back);
    group.userData = { card: card, faceMat: faceMat, backMat: backMat, core: core };
    return group;
  };

  // Re-skin every live card after a shop equip (textures + edge material).
  F.refreshCardMesh = function (group) {
    var ud = group.userData;
    ud.faceMat.map = F.faceTexture(ud.card);
    ud.faceMat.needsUpdate = true;
    ud.backMat.map = F.backTexture();
    ud.backMat.emissiveMap = ud.backMat.map;
    ud.backMat.needsUpdate = true;
    ud.core.material = edgeMaterial();
  };

  // Small 2D preview data-URL for shop cards (real card art, mini).
  F.cardPreviewURL = function () {
    var sample = { rank: 14, suit: 'hearts', foil: false, cursed: false, joker: false };
    var tex = F.faceTexture(sample);
    return tex.image.toDataURL('image/png');
  };
  F.backPreviewURL = function () {
    return F.backTexture().image.toDataURL('image/png');
  };
})(window.FTD);

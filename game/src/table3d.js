// FEED THE DEALER - the 3D room: oval casino table with material skins
// (velvet nap, pebbled leather, suede, pearl, silk, veined marble, walnut
// grain, carbon twill - procedural canvas textures, not colour swaps),
// chip stacks, deck and stash piles, table props, warm lamp light with
// soft shadows, fog and vignette mood. Performance rules for phones:
// pixel-ratio cap 1.5 with adaptive resolution, 512px shadows on mobile,
// shared geometry everywhere, mouse-only throttled raycasts (in main.js).
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  var renderer, scene, camera, clock;
  var feltMesh, railMesh, trimMesh, lampLight, rimLight, keyLight;
  var chipGroup, propGroup, deckPile, stashPile;
  var particles = [];
  var baseCamPos = new THREE.Vector3(0, 7.4, 8.8);
  var camLook = new THREE.Vector3(0, -0.2, -0.5);
  var trauma = 0, hitstopUntil = 0, timeScale = 1;
  var reducedMotion = false;
  var adaptive = { ema: 16, scale: 1, cap: 1.5, cooldown: 0 };

  F.table = {
    get scene() { return scene; },
    get camera() { return camera; },
    get renderer() { return renderer; },
  };

  function isMobile() {
    return Math.min(window.innerWidth, window.innerHeight) < 760 ||
      ('ontouchstart' in window && window.innerWidth < 1100);
  }

  F.initTable = function (canvas) {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    var lowFx = /[?&]lowfx/.test(window.location.search);
    renderer.shadowMap.enabled = !lowFx;
    renderer.shadowMap.type = isMobile() ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    adaptive.cap = lowFx ? 0.75 : isMobile() ? 1.5 : 2;
    F.resizeTable();

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 80);
    camera.position.copy(baseCamPos);
    camera.lookAt(camLook);
    clock = new THREE.Clock();

    // Lighting: warm key, hanging lamp pool, gold rim from behind.
    scene.add(new THREE.AmbientLight(0x40382c, 0.85));
    keyLight = new THREE.DirectionalLight(0xffe2b8, 1.5);
    keyLight.position.set(4, 9, 5);
    keyLight.castShadow = true;
    var shadowSize = isMobile() ? 512 : 1024;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.left = -8; keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8; keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);
    lampLight = new THREE.PointLight(0xffd9a0, 60, 26, 1.8);
    lampLight.position.set(0, 5.6, -0.6);
    scene.add(lampLight);
    rimLight = new THREE.PointLight(0xe8c85c, 26, 22, 1.9);
    rimLight.position.set(0, 3.4, -6.5);
    scene.add(rimLight);

    buildTable();
    buildChips();
    buildPiles();
    propGroup = new THREE.Group();
    scene.add(propGroup);
    F.applySkin();
    F.applyChipSet();
    F.applyTableProp();
    return { renderer: renderer, scene: scene, camera: camera };
  };

  F.resizeTable = function () {
    if (!renderer) return;
    var w = window.innerWidth, h = window.innerHeight;
    var pr = Math.min(window.devicePixelRatio || 1, adaptive.cap) * adaptive.scale;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    if (camera) {
      camera.aspect = w / h;
      // Portrait phones pull back so both hands stay in frame.
      var pull = camera.aspect < 1 ? 1.45 : camera.aspect < 1.35 ? 1.18 : 1;
      baseCamPos.set(0, 7.4 * pull, 8.8 * pull);
      camera.updateProjectionMatrix();
    }
  };

  // ---- procedural felt textures per material ----
  function feltTexture(skin) {
    var S = 512;
    var canvas = document.createElement('canvas');
    canvas.width = S; canvas.height = S;
    var ctx = canvas.getContext('2d');
    var rng = F.makeRng(F.hashSeed('felt-' + skin.id));
    ctx.fillStyle = skin.felt;
    ctx.fillRect(0, 0, S, S);
    var i, x, y;
    if (skin.nap === 'velvet' || skin.nap === 'suede') {
      // dense short nap strokes, direction shifts in patches
      for (i = 0; i < 15000; i++) {
        x = rng() * S; y = rng() * S;
        var a = Math.sin(x * 0.02) + Math.cos(y * 0.017);
        ctx.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
        ctx.stroke();
      }
      if (skin.nap === 'velvet') { // brass inlay ring printed on felt
        ctx.strokeStyle = 'rgba(201,164,74,0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.335, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (skin.nap === 'pebble') {
      // pebbled leather cells with highlight crescents + silver studs ring
      for (i = 0; i < 2600; i++) {
        x = rng() * S; y = rng() * S;
        var r = 3 + rng() * 7;
        ctx.fillStyle = 'rgba(255,255,255,' + (0.03 + rng() * 0.06) + ')';
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      }
      for (i = 0; i < 28; i++) {
        var sa = (i / 28) * Math.PI * 2;
        var sx = S / 2 + Math.cos(sa) * S * 0.44;
        var sy = S / 2 + Math.sin(sa) * S * 0.44;
        var g = ctx.createRadialGradient(sx - 2, sy - 2, 1, sx, sy, 7);
        g.addColorStop(0, '#f4f6fa'); g.addColorStop(1, '#6a707c');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
      }
    } else if (skin.nap === 'pearl' || skin.nap === 'silk') {
      // sheen bands sweeping diagonally + fine weave
      for (i = 0; i < 7; i++) {
        var grad = ctx.createLinearGradient(i * 90 - 120, 0, i * 90 + 60, S);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, skin.nap === 'pearl' ? 'rgba(255,240,230,0.28)' : 'rgba(170,200,255,0.22)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, S, S);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.05)';
      ctx.lineWidth = 1;
      for (x = 0; x < S; x += 3) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 40, S); ctx.stroke();
      }
    } else if (skin.nap === 'marble') {
      // stone veins: branching random walks, grey + gold seams
      for (i = 0; i < 26; i++) {
        var vx = rng() * S, vy = rng() * S;
        var gold = i % 5 === 0;
        ctx.strokeStyle = gold ? 'rgba(180,140,70,0.75)' : 'rgba(110,108,100,' + (0.25 + rng() * 0.4) + ')';
        ctx.lineWidth = gold ? 2.4 : 1 + rng() * 2.4;
        ctx.beginPath(); ctx.moveTo(vx, vy);
        var steps = 14 + Math.floor(rng() * 16);
        var dir = rng() * Math.PI * 2;
        for (var st = 0; st < steps; st++) {
          dir += (rng() - 0.5) * 0.9;
          vx += Math.cos(dir) * (12 + rng() * 26);
          vy += Math.sin(dir) * (12 + rng() * 26);
          ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }
      for (i = 0; i < 500; i++) { // mineral speckle
        ctx.fillStyle = 'rgba(120,115,105,' + rng() * 0.16 + ')';
        ctx.fillRect(rng() * S, rng() * S, 2, 2);
      }
    } else if (skin.nap === 'walnut') {
      // wood grain: long wavy bands + mother-of-pearl dots
      for (y = 0; y < S; y += 4) {
        var wave = Math.sin(y * 0.045) * 14 + Math.sin(y * 0.013 + 2) * 26;
        var shade = 0.5 + 0.5 * Math.sin(y * 0.11 + wave * 0.05);
        ctx.strokeStyle = 'rgba(' + Math.floor(28 + shade * 52) + ',' +
          Math.floor(17 + shade * 34) + ',' + Math.floor(8 + shade * 18) + ',0.85)';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        for (x = 0; x <= S; x += 16) {
          var yy = y + Math.sin(x * 0.012 + y * 0.05) * 5;
          if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      for (i = 0; i < 40; i++) {
        x = rng() * S; y = rng() * S;
        var pg = ctx.createRadialGradient(x - 1, y - 1, 0.5, x, y, 5);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.6, '#e8dcc8');
        pg.addColorStop(1, 'rgba(200,180,150,0.2)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(x, y, 4.4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (skin.nap === 'carbon') {
      // 2x2 twill weave cells with directional sheen + neon edge ring
      var cell = 16;
      for (y = 0; y < S / cell; y++) {
        for (x = 0; x < S / cell; x++) {
          var horiz = (x + y) % 2 === 0;
          var cg = horiz
            ? ctx.createLinearGradient(x * cell, y * cell, x * cell, (y + 1) * cell)
            : ctx.createLinearGradient(x * cell, y * cell, (x + 1) * cell, y * cell);
          cg.addColorStop(0, '#0c0d10');
          cg.addColorStop(0.5, '#2c2e36');
          cg.addColorStop(1, '#0c0d10');
          ctx.fillStyle = cg;
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
      ctx.strokeStyle = 'rgba(63,232,216,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.455, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(63,232,216,0.25)';
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.455, 0, Math.PI * 2); ctx.stroke();
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function buildTable() {
    // Felt: flattened oval disc.
    var feltGeo = new THREE.CylinderGeometry(1, 1, 0.16, 64);
    feltMesh = new THREE.Mesh(feltGeo, new THREE.MeshStandardMaterial({ roughness: 0.92 }));
    feltMesh.scale.set(5.9, 1, 3.55);
    feltMesh.position.y = -0.08;
    feltMesh.receiveShadow = true;
    scene.add(feltMesh);
    // Rail: torus squashed to the same oval, material follows the skin.
    var railGeo = new THREE.TorusGeometry(1, 0.085, 14, 72);
    railMesh = new THREE.Mesh(railGeo, new THREE.MeshStandardMaterial({ roughness: 0.5 }));
    railMesh.rotation.x = Math.PI / 2;
    railMesh.scale.set(5.95, 3.6, 1.6);
    railMesh.position.y = 0.02;
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    scene.add(railMesh);
    // Gold trim line inside the rail.
    var trimGeo = new THREE.TorusGeometry(1, 0.018, 8, 72);
    trimMesh = new THREE.Mesh(trimGeo, new THREE.MeshStandardMaterial({
      metalness: 0.85, roughness: 0.3,
    }));
    trimMesh.rotation.x = Math.PI / 2;
    trimMesh.scale.set(5.62, 3.32, 1);
    trimMesh.position.y = 0.045;
    scene.add(trimMesh);
    // Pedestal + floor disc fading into fog.
    var ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 2.1, 2.6, 28),
      new THREE.MeshStandardMaterial({ color: 0x2a1c10, roughness: 0.7 }));
    ped.position.y = -1.45;
    scene.add(ped);
    var floor = new THREE.Mesh(
      new THREE.CircleGeometry(26, 40),
      new THREE.MeshStandardMaterial({ color: 0x0d0b09, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.75;
    floor.receiveShadow = true;
    scene.add(floor);
  }

  F.applySkin = function () {
    var skin = F.skinById(F.meta.equipped.skin);
    scene.background = new THREE.Color(skin.bg);
    scene.fog = new THREE.Fog(new THREE.Color(skin.bg), 16, 34);
    if (feltMesh.material.map) feltMesh.material.map.dispose();
    feltMesh.material.map = feltTexture(skin);
    feltMesh.material.roughness =
      skin.material === 'marble' ? 0.32 :
      skin.material === 'pearl' || skin.material === 'silk' ? 0.45 :
      skin.material === 'leather' ? 0.55 : 0.92;
    feltMesh.material.needsUpdate = true;
    railMesh.material.color = new THREE.Color(skin.rail);
    railMesh.material.metalness = skin.railMetal;
    railMesh.material.roughness = skin.railRough;
    trimMesh.material.color = new THREE.Color(skin.trim);
    lampLight.color = new THREE.Color(skin.lamp);
    rimLight.color = new THREE.Color(skin.trim);
    document.documentElement.style.setProperty('--accent', skin.accent);
  };

  // ---- chip stacks ----
  var chipGeo = null;
  function chipTexture(color) {
    var S = 128;
    var canvas = document.createElement('canvas');
    canvas.width = S; canvas.height = S;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      ctx.save();
      ctx.translate(S / 2 + Math.cos(a) * S * 0.42, S / 2 + Math.sin(a) * S * 0.42);
      ctx.rotate(a);
      ctx.fillRect(-7, -11, 14, 22);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.3, 0, Math.PI * 2); ctx.stroke();
    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  function buildChips() {
    chipGroup = new THREE.Group();
    scene.add(chipGroup);
    chipGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.045, 26);
  }
  F.applyChipSet = function () {
    while (chipGroup.children.length) {
      var old = chipGroup.children.pop();
      chipGroup.remove(old);
    }
    var set = F.CHIPSETS.filter(function (c) { return c.id === F.meta.equipped.chips; })[0] ||
      F.CHIPSETS[0];
    var stacks = [
      { x: -4.5, z: -1.5, n: 9 }, { x: -4.05, z: -1.75, n: 6 },
      { x: 4.5, z: -1.5, n: 8 }, { x: 4.05, z: -1.78, n: 5 },
      { x: -4.7, z: 1.35, n: 7 }, { x: 4.7, z: 1.35, n: 10 },
      { x: 4.25, z: 1.62, n: 4 },
    ];
    var mats = set.colors.map(function (color) {
      return new THREE.MeshStandardMaterial({
        map: chipTexture(color), roughness: 0.42, metalness: 0.08,
      });
    });
    var rng = F.makeRng(777);
    stacks.forEach(function (st, si) {
      for (var i = 0; i < st.n; i++) {
        var chip = new THREE.Mesh(chipGeo, mats[(si + i) % mats.length]);
        chip.position.set(
          st.x + (rng() - 0.5) * 0.03,
          0.045 + i * 0.047,
          st.z + (rng() - 0.5) * 0.03);
        chip.rotation.y = rng() * Math.PI;
        chip.castShadow = true;
        chipGroup.add(chip);
      }
    });
  };

  // Deck + stash piles: simple stacked card slabs with a back on top.
  function buildPiles() {
    deckPile = makePile(-3.1, -0.55);
    stashPile = makePile(3.1, -0.55);
    scene.add(deckPile);
    scene.add(stashPile);
  }
  function makePile(x, z) {
    var g = new THREE.Group();
    var slab = new THREE.Mesh(
      new THREE.BoxGeometry(F.CARD_W, 0.16, F.CARD_H),
      new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.6 }));
    slab.position.y = 0.08;
    slab.castShadow = true;
    g.add(slab);
    var top = new THREE.Mesh(
      new THREE.PlaneGeometry(F.CARD_W - 0.01, F.CARD_H - 0.01),
      new THREE.MeshStandardMaterial({ roughness: 0.34 }));
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.165;
    g.add(top);
    g.position.set(x, 0, z);
    g.rotation.y = x < 0 ? 0.18 : -0.18;
    g.userData.top = top;
    g.userData.slab = slab;
    return g;
  }
  F.refreshPiles = function (deckCount, stashCount) {
    [deckPile, stashPile].forEach(function (pile) {
      pile.userData.top.material.map = F.backTexture();
      pile.userData.top.material.needsUpdate = true;
    });
    deckPile.visible = deckCount > 0;
    deckPile.userData.slab.scale.y = Math.max(0.15, Math.min(1, deckCount / 40));
    stashPile.visible = stashCount > 5;
    stashPile.userData.slab.scale.y = Math.max(0.15, Math.min(1, stashCount / 30));
  };

  // ---- table props (one equipped, no extra lights) ----
  F.applyTableProp = function () {
    while (propGroup.children.length) propGroup.remove(propGroup.children.pop());
    var id = F.meta.equipped.tacc;
    if (!id || id === 'none') return;
    var wood = new THREE.MeshStandardMaterial({ color: 0x4a2e1a, roughness: 0.55 });
    var brass = new THREE.MeshStandardMaterial({ color: 0xc9a44a, metalness: 0.85, roughness: 0.3 });
    var g = new THREE.Group();
    if (id === 'tray') {
      var base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.62), wood);
      base.position.y = 0.05; base.castShadow = true; g.add(base);
      [-0.72, 0.72].forEach(function (dx) {
        var wall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.62), wood);
        wall.position.set(dx, 0.14, 0); g.add(wall);
      });
      var cols = [0xc0392b, 0x1e8449, 0x2471a3, 0x1b1b1b];
      cols.forEach(function (col, ci) {
        for (var i = 0; i < 5; i++) {
          var chip = new THREE.Mesh(chipGeo,
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.42 }));
          chip.position.set(-0.52 + ci * 0.35, 0.13 + i * 0.047, 0);
          chip.castShadow = true;
          g.add(chip);
        }
      });
      g.position.set(-3.6, 0, 0.75);
      g.rotation.y = 0.35;
    } else if (id === 'bell') {
      var dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), brass);
      dome.position.y = 0.06; dome.castShadow = true; g.add(dome);
      var skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.07, 28), brass);
      skirt.position.y = 0.035; g.add(skirt);
      var knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 18, 14), brass);
      knob.position.y = 0.42; g.add(knob);
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 12), brass);
      stem.position.y = 0.36; g.add(stem);
      g.position.set(3.65, 0, 0.8);
      g.userData.bell = true;
    } else if (id === 'shoe') {
      var body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 1.35),
        new THREE.MeshStandardMaterial({ color: 0x2c2c34, roughness: 0.35, metalness: 0.3 }));
      body.position.y = 0.27; body.castShadow = true; g.add(body);
      var slope = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 1.1), brass);
      slope.position.set(0, 0.55, -0.05);
      slope.rotation.x = -0.42;
      g.add(slope);
      var cardIn = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.34, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.5 }));
      cardIn.position.set(0, 0.42, 0.62);
      cardIn.rotation.x = 0.5;
      g.add(cardIn);
      g.position.set(-3.75, 0, -0.5);
      g.rotation.y = 0.5;
    } else if (id === 'lamp') {
      var stemL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.09, 0.55, 16), brass);
      stemL.position.y = 0.28; stemL.castShadow = true; g.add(stemL);
      var dish = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.07, 24), brass);
      dish.position.y = 0.58; g.add(dish);
      var candle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.42, 20),
        new THREE.MeshStandardMaterial({ color: 0xf6ecd8, roughness: 0.55 }));
      candle.position.y = 0.82; candle.castShadow = true; g.add(candle);
      var flame = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12),
        new THREE.MeshStandardMaterial({
          color: 0xffc46a, emissive: 0xff9a2a, emissiveIntensity: 2.4, roughness: 0.4,
        }));
      flame.scale.set(0.75, 1.7, 0.75);
      flame.position.y = 1.12;
      flame.name = 'flame';
      g.add(flame);
      var halo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14),
        new THREE.MeshBasicMaterial({
          color: 0xffb85c, transparent: true, opacity: 0.13,
          blending: THREE.AdditiveBlending, depthWrite: false,
        }));
      halo.position.y = 1.12;
      g.add(halo);
      g.position.set(3.8, 0, -1.15);
    }
    propGroup.add(g);
  };
  F.ringBell = function () {
    if (F.meta.equipped.tacc !== 'bell') return;
    F.sound.bell();
    var g = propGroup.children[0];
    if (!g) return;
    var t0 = performance.now();
    var tick = function () {
      var t = (performance.now() - t0) / 450;
      if (t >= 1) { g.rotation.z = 0; return; }
      g.rotation.z = Math.sin(t * Math.PI * 6) * 0.14 * (1 - t);
      requestAnimationFrame(tick);
    };
    tick();
  };

  // ---- chip burst particles (shared geometry, pooled) ----
  var burstGeo = null;
  F.chipBurst = function (origin, count, colors) {
    if (!burstGeo) burstGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.022, 14);
    var cols = colors || [0xe8c85c, 0xc0392b, 0x1e8449, 0x2471a3, 0xf3ead6];
    for (var i = 0; i < count; i++) {
      var m = new THREE.Mesh(burstGeo, new THREE.MeshStandardMaterial({
        color: cols[i % cols.length], roughness: 0.4, metalness: 0.25,
      }));
      m.position.copy(origin);
      var a = Math.random() * Math.PI * 2;
      var speed = 1.4 + Math.random() * 2.2;
      particles.push({
        mesh: m, life: 0, ttl: 0.75 + Math.random() * 0.45,
        vel: new THREE.Vector3(Math.cos(a) * speed, 2.6 + Math.random() * 2.2, Math.sin(a) * speed),
        spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
      });
      scene.add(m);
    }
  };

  // ---- game feel: trauma shake + hitstop ----
  F.addTrauma = function (amount) {
    if (reducedMotion) return;
    trauma = Math.min(1, trauma + amount);
  };
  F.hitstop = function (ms) {
    if (reducedMotion) return;
    hitstopUntil = Math.max(hitstopUntil, performance.now() + ms);
  };
  F.setReducedMotion = function (v) { reducedMotion = v; if (v) trauma = 0; };

  var camPush = 0; // finisher camera push-in 0..1
  F.cameraPush = function (v) { camPush = v; };

  // Main render tick. update(dt, t) runs game animation with scaled dt.
  F.renderLoop = function (update) {
    var last = performance.now();
    var frame = function (now) {
      requestAnimationFrame(frame);
      var rawDt = Math.min(0.34, (now - last) / 1000);
      last = now;
      // Adaptive resolution: EMA frame time drives pixel-ratio scale.
      adaptive.ema = adaptive.ema * 0.92 + rawDt * 1000 * 0.08;
      adaptive.cooldown -= rawDt;
      if (adaptive.cooldown <= 0) {
        if (adaptive.ema > 26 && adaptive.scale > 0.66) {
          adaptive.scale = Math.max(0.66, adaptive.scale - 0.17);
          F.resizeTable();
          adaptive.cooldown = 1.2;
        } else if (adaptive.ema < 13 && adaptive.scale < 1) {
          adaptive.scale = Math.min(1, adaptive.scale + 0.17);
          F.resizeTable();
          adaptive.cooldown = 2.5;
        }
      }
      timeScale = now < hitstopUntil ? 0.06 : 1;
      var dt = rawDt * timeScale;
      var t = clock.getElapsedTime();
      if (update) update(dt, t, rawDt);
      // Particles integrate on scaled time (hitstop freezes the burst too).
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life += dt;
        if (p.life >= p.ttl) {
          scene.remove(p.mesh);
          p.mesh.material.dispose();
          particles.splice(i, 1);
          continue;
        }
        p.vel.y -= 7.5 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.y < 0.05) {
          p.mesh.position.y = 0.05;
          p.vel.y *= -0.35;
          p.vel.x *= 0.7; p.vel.z *= 0.7;
        }
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        p.mesh.rotation.z += p.spin.z * dt;
      }
      // Candle flame flicker.
      var flame = propGroup.getObjectByName('flame');
      if (flame) {
        var f = 1 + Math.sin(t * 11) * 0.09 + Math.sin(t * 23 + 1.7) * 0.06;
        flame.scale.set(0.75 * (2 - f) * 0.92, 1.7 * f, 0.75);
        flame.rotation.z = Math.sin(t * 7.3) * 0.08;
      }
      // Trauma shake: offset ~ trauma^2, decays in real time.
      trauma = Math.max(0, trauma - rawDt * 1.6);
      var sh = trauma * trauma;
      var push = camPush;
      camera.position.set(
        baseCamPos.x + (Math.random() * 2 - 1) * sh * 0.34,
        baseCamPos.y - push * 0.7 + (Math.random() * 2 - 1) * sh * 0.26,
        baseCamPos.z - push * 1.5 + (Math.random() * 2 - 1) * sh * 0.2);
      camera.lookAt(camLook);
      camera.rotation.z += (Math.random() * 2 - 1) * sh * 0.012;
      renderer.render(scene, camera);
    };
    requestAnimationFrame(frame);
  };

  // Slot layouts on the table (world positions for card groups).
  F.slots = {
    playerHand: function (i, n) {
      var spread = Math.min(0.72, 5.0 / Math.max(n, 1));
      var x = (i - (n - 1) / 2) * spread - 0.72;
      var arc = Math.abs(i - (n - 1) / 2);
      return { pos: new THREE.Vector3(x, 0.62 - arc * 0.035, 2.62 + arc * 0.07),
               rotX: -0.42, rotZ: (i - (n - 1) / 2) * -0.028 };
    },
    dealerHand: function (i, n) {
      var spread = 0.8;
      var x = (i - (n - 1) / 2) * spread;
      return { pos: new THREE.Vector3(x, 0.55, -2.42),
               rotX: -0.5, rotZ: (i - (n - 1) / 2) * 0.02 };
    },
    stashFan: function (i, n) {
      return { pos: new THREE.Vector3(3.05 + (i - (n - 1) / 2) * 0.34, 0.34, -0.55),
               rotX: -0.85, rotZ: (i - (n - 1) / 2) * -0.09 };
    },
    playZone: function (i, n) {
      var spread = 0.84;
      var x = (i - (n - 1) / 2) * spread;
      return { pos: new THREE.Vector3(x, 0.5, 0.72), rotX: -0.62, rotZ: 0 };
    },
    deckPos: new THREE.Vector3(-3.1, 0.3, -0.55),
    dealerDeckPos: new THREE.Vector3(-3.1, 0.3, -1.7),
    stashPos: new THREE.Vector3(3.1, 0.3, -0.55),
  };
})(window.FTD);

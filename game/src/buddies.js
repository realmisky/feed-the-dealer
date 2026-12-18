// FEED THE DEALER - chibi corner buddies. Small 3D mascots that perch on
// the top-right corner of each of your cards (rank stays readable top-left),
// bobbing and swaying with the card. Craft rules: the head is ~60% of the
// silhouette, every form is a smooth sphere or capsule (no sharp cones, no
// angular low-poly), big glossy eyes with white highlights, blush cheeks, a
// tiny mouth, pastel palette, matte plush material. Geometry and materials
// are shared and parts are merged per material, so a buddy costs a handful
// of draw calls even on a phone.
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  var geoCache = {};
  var matCache = {};

  function geo(kind, a, b, c) {
    var key = kind + '|' + a + '|' + b + '|' + c;
    if (geoCache[key]) return geoCache[key];
    var g;
    if (kind === 'sphere') g = new THREE.SphereGeometry(a, 28, 22);
    else if (kind === 'capsule') g = new THREE.CapsuleGeometry(a, b, 8, 20);
    else if (kind === 'torus') g = new THREE.TorusGeometry(a, b, 14, 32);
    else if (kind === 'cylinder') g = new THREE.CylinderGeometry(a, b, c, 28);
    else if (kind === 'box') g = new THREE.BoxGeometry(a, b, c);
    geoCache[key] = g;
    return g;
  }
  function mat(color, rough, metal) {
    var key = color + '|' + (rough || 0.85) + '|' + (metal || 0);
    if (matCache[key]) return matCache[key];
    var m = new THREE.MeshStandardMaterial({
      color: color, roughness: rough === undefined ? 0.85 : rough,
      metalness: metal || 0,
    });
    matCache[key] = m;
    return m;
  }

  // Part list builder: each part is {geo, mat, pos, rot, scale}.
  function Parts() { this.list = []; }
  Parts.prototype.add = function (g, m, x, y, z, rx, ry, rz, sx, sy, sz) {
    this.list.push({ geo: g, mat: m, pos: [x || 0, y || 0, z || 0],
      rot: [rx || 0, ry || 0, rz || 0],
      scale: [sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz] });
    return this;
  };
  Parts.prototype.ball = function (color, r, x, y, z, sx, sy, sz, rough) {
    return this.add(geo('sphere', r), mat(color, rough), x, y, z, 0, 0, 0, sx, sy, sz);
  };
  Parts.prototype.capsule = function (color, r, len, x, y, z, rx, ry, rz) {
    return this.add(geo('capsule', r, len), mat(color), x, y, z, rx, ry, rz);
  };

  // Merge parts sharing a material into one geometry (position/normal/uv).
  function mergeParts(parts) {
    var byMat = new Map();
    parts.list.forEach(function (p) {
      if (!byMat.has(p.mat)) byMat.set(p.mat, []);
      byMat.get(p.mat).push(p);
    });
    var group = new THREE.Group();
    byMat.forEach(function (list, material) {
      var pos = [], norm = [], uv = [];
      list.forEach(function (p) {
        var g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
        var m = new THREE.Matrix4();
        var q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(p.rot[0], p.rot[1], p.rot[2]));
        m.compose(new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]), q,
          new THREE.Vector3(p.scale[0], p.scale[1], p.scale[2]));
        g.applyMatrix4(m);
        var pa = g.attributes.position.array;
        var na = g.attributes.normal.array;
        var ua = g.attributes.uv ? g.attributes.uv.array : new Float32Array(pa.length / 3 * 2);
        for (var i = 0; i < pa.length; i++) { pos.push(pa[i]); norm.push(na[i]); }
        for (var j = 0; j < ua.length; j++) uv.push(ua[j]);
        g.dispose();
      });
      var merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      var mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = false;
      group.add(mesh);
    });
    return group;
  }

  // The chibi face kit: big glossy eyes, highlights, blush, tiny mouth.
  function face(p, opts) {
    opts = opts || {};
    var z = opts.z || 0.145;
    var eyeY = opts.eyeY || 0.01;
    var eyeX = opts.eyeX || 0.062;
    var eyeR = opts.eyeR || 0.03;
    [-1, 1].forEach(function (k) {
      p.ball(0x2a2026, eyeR, k * eyeX, eyeY, z, 0.82, 1.18, 0.55, 0.25);
      p.ball(0xffffff, eyeR * 0.38, k * eyeX - 0.01, eyeY + eyeR * 0.45, z + 0.016, 1, 1, 0.5, 0.2);
      p.ball(0xffffff, eyeR * 0.18, k * eyeX + 0.012, eyeY - eyeR * 0.4, z + 0.016, 1, 1, 0.5, 0.2);
      // blush
      p.ball(0xf6a8b8, 0.026, k * (eyeX + 0.055), eyeY - 0.045, z - 0.018, 1.25, 0.7, 0.4, 0.95);
    });
    // tiny mouth: small dark capsule arc substitute
    p.capsule(0x8a4a52, 0.0075, 0.016, 0, eyeY - 0.052, z + 0.004, 0, 0, Math.PI / 2);
  }

  var BUILDERS = {
    cat: function () {
      var p = new Parts();
      var fur = 0xf6e3c8, cream = 0xfff6e8, pink = 0xf6a8b8;
      // head dominant
      p.ball(fur, 0.165, 0, 0.02, 0, 1.08, 0.94, 0.92);
      // muzzle
      p.ball(cream, 0.085, 0, -0.055, 0.1, 1.25, 0.72, 0.7);
      // ears: rounded triangles from squashed spheres + pink inner
      [-1, 1].forEach(function (k) {
        p.ball(fur, 0.062, k * 0.115, 0.155, -0.01, 0.95, 1.25, 0.55);
        p.ball(pink, 0.036, k * 0.115, 0.15, 0.028, 0.8, 1.15, 0.4);
      });
      // stripes on forehead
      [-0.05, 0, 0.05].forEach(function (dx) {
        p.capsule(0xd8b088, 0.011, 0.03, dx, 0.155, 0.105, 0.5, 0, dx * 2);
      });
      face(p, { z: 0.148, eyeY: 0.035 });
      // nose + whiskers
      p.ball(pink, 0.014, 0, -0.028, 0.168, 1.3, 0.8, 0.6, 0.5);
      [-1, 1].forEach(function (k) {
        [0.02, -0.015].forEach(function (dy) {
          p.capsule(0xffffff, 0.0035, 0.07, k * 0.16, -0.03 + dy, 0.12, 0, k * 0.35, Math.PI / 2 + dy * 3);
        });
      });
      // little body + paws with toe beans, curled tail
      p.ball(fur, 0.105, 0, -0.155, -0.02, 1.05, 0.8, 0.9);
      p.ball(cream, 0.07, 0, -0.16, 0.055, 1, 0.85, 0.6);
      [-1, 1].forEach(function (k) {
        p.ball(fur, 0.042, k * 0.085, -0.205, 0.07, 1, 0.75, 1.15);
        [-0.018, 0, 0.018].forEach(function (dx) {
          p.ball(pink, 0.009, k * 0.085 + dx, -0.218, 0.112, 1, 0.8, 0.5, 0.6);
        });
      });
      p.add(geo('torus', 0.085, 0.026), mat(fur), 0.13, -0.17, -0.03, 1.2, 0.4, 0.6);
      p.ball(cream, 0.03, 0.195, -0.11, 0.01, 1, 1, 1);
      return p;
    },
    dog: function () {
      var p = new Parts();
      var fur = 0xf2d8b0, cream = 0xfff4e0, brown = 0xa8763e;
      p.ball(fur, 0.165, 0, 0.02, 0, 1.05, 0.95, 0.92);
      // eye patch
      p.ball(brown, 0.075, 0.075, 0.045, 0.105, 1, 1.05, 0.55);
      // muzzle + nose + tongue
      p.ball(cream, 0.09, 0, -0.06, 0.1, 1.2, 0.75, 0.72);
      p.ball(0x3a2c2c, 0.026, 0, -0.028, 0.172, 1.35, 0.85, 0.7, 0.35);
      p.capsule(0xf68aa8, 0.026, 0.035, 0.02, -0.115, 0.13, 0.5, 0, 0.15);
      // floppy capsule ears
      [-1, 1].forEach(function (k) {
        p.capsule(brown, 0.052, 0.11, k * 0.165, 0.02, -0.01, 0.15, 0, k * 0.35);
        p.capsule(0xc89858, 0.034, 0.08, k * 0.168, 0.0, 0.032, 0.15, 0, k * 0.35);
      });
      face(p, { z: 0.15, eyeY: 0.04 });
      // body, collar + bell, paws, wag tail
      p.ball(fur, 0.105, 0, -0.155, -0.02, 1.05, 0.8, 0.9);
      p.ball(cream, 0.07, 0, -0.16, 0.055, 1, 0.85, 0.6);
      p.add(geo('torus', 0.095, 0.022), mat(0xc04a5c, 0.7), 0, -0.105, 0.01, Math.PI / 2 - 0.25, 0, 0);
      p.ball(0xe8c85c, 0.028, 0, -0.155, 0.105, 1, 1, 1, 0.3);
      [-1, 1].forEach(function (k) {
        p.ball(fur, 0.042, k * 0.085, -0.205, 0.07, 1, 0.75, 1.15);
      });
      p.capsule(brown, 0.028, 0.09, -0.14, -0.12, -0.05, 0.6, 0, -0.9);
      return p;
    },
    bunny: function () {
      var p = new Parts();
      var fur = 0xf6f0fa, pink = 0xf6a8c8, cream = 0xffffff;
      p.ball(fur, 0.16, 0, 0.0, 0, 1.05, 0.95, 0.92);
      // long capsule ears + pink inner
      [-1, 1].forEach(function (k) {
        p.capsule(fur, 0.048, 0.17, k * 0.085, 0.24, -0.02, -0.12, 0, k * -0.16);
        p.capsule(pink, 0.028, 0.13, k * 0.082, 0.24, 0.022, -0.12, 0, k * -0.16);
      });
      // bow on one ear
      p.ball(0xe86a9a, 0.032, 0.13, 0.14, 0.07, 1.5, 0.8, 0.6);
      p.ball(0xe86a9a, 0.032, 0.2, 0.14, 0.07, 1.5, 0.8, 0.6);
      p.ball(0xc04a7a, 0.02, 0.165, 0.14, 0.085, 1, 1, 0.7);
      face(p, { z: 0.145, eyeY: 0.02 });
      // nose + buck tooth
      p.ball(pink, 0.013, 0, -0.038, 0.155, 1.3, 0.8, 0.6, 0.5);
      p.add(geo('box', 0.03, 0.038, 0.012), mat(cream, 0.5), 0, -0.085, 0.14, 0.15, 0, 0);
      // body + feet
      p.ball(fur, 0.1, 0, -0.165, -0.02, 1.05, 0.8, 0.9);
      p.ball(cream, 0.065, 0, -0.17, 0.05, 1, 0.85, 0.6);
      [-1, 1].forEach(function (k) {
        p.ball(fur, 0.045, k * 0.085, -0.215, 0.08, 0.9, 0.65, 1.35);
        p.ball(pink, 0.02, k * 0.085, -0.222, 0.135, 1, 0.7, 0.4, 0.6);
      });
      p.ball(cream, 0.045, 0, -0.16, -0.115, 1, 1, 1); // tail puff
      return p;
    },
    tophat: function () {
      var p = new Parts();
      var plum = 0x4a2e5c, band = 0xc04a7a, cream = 0xfff2dc;
      // brim + tall rounded crown
      p.add(geo('cylinder', 0.21, 0.22, 0.035), mat(plum, 0.8), 0, -0.14, 0);
      p.add(geo('cylinder', 0.135, 0.15, 0.3), mat(plum, 0.8), 0, 0.02, 0);
      p.ball(plum, 0.135, 0, 0.17, 0, 1, 0.45, 1);
      // band + bow
      p.add(geo('cylinder', 0.153, 0.158, 0.075), mat(band, 0.75), 0, -0.085, 0);
      p.ball(band, 0.035, 0.15, -0.085, 0.05, 1.4, 0.8, 0.6);
      p.ball(band, 0.035, 0.21, -0.085, 0.05, 1.4, 0.8, 0.6);
      // cream face patch with a cute face
      p.ball(cream, 0.105, 0, 0.03, 0.085, 1.05, 1.15, 0.62);
      face(p, { z: 0.168, eyeY: 0.055, eyeX: 0.048, eyeR: 0.026 });
      // star charm dangling
      p.capsule(0xe8c85c, 0.006, 0.05, -0.16, -0.19, 0.06, 0, 0, 0.2);
      p.ball(0xe8c85c, 0.032, -0.175, -0.26, 0.06, 1, 1, 0.45, 0.35);
      p.ball(0xfff2b8, 0.014, -0.175, -0.26, 0.078, 1, 1, 0.4, 0.3);
      return p;
    },
    crown: function () {
      var p = new Parts();
      var gold = 0xe8b84a, velvet = 0x8e1f3c;
      // velvet cushion base
      p.ball(velvet, 0.16, 0, -0.17, 0, 1.25, 0.55, 1.05);
      [-1, 1].forEach(function (k) {
        p.ball(0xe8c85c, 0.026, k * 0.19, -0.17, 0.05, 1, 1, 1, 0.35);
      });
      // rounded band
      p.add(geo('cylinder', 0.155, 0.165, 0.13), mat(gold, 0.38, 0.55), 0, -0.03, 0);
      p.add(geo('torus', 0.16, 0.02), mat(0xf6d47c, 0.32, 0.6), 0, 0.035, 0, Math.PI / 2, 0, 0);
      // capsule points with pastel gems (no sharp cones)
      for (var i = 0; i < 6; i++) {
        var a = (i / 6) * Math.PI * 2 + 0.26;
        var x = Math.cos(a) * 0.145, z = Math.sin(a) * 0.145;
        p.capsule(gold, 0.034, 0.075, x, 0.1, z, Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28);
        var gemCols = [0xf68aa8, 0x8ad8f6, 0xb8f68a, 0xd8a8f6, 0xf6d47c, 0xf68a6a];
        p.ball(gemCols[i], 0.03, x * 1.12, 0.175, z * 1.12, 1, 1.15, 1, 0.25);
      }
      // big front gem + face on the band
      p.ball(0xe04a6d, 0.045, 0, 0.06, 0.15, 1, 1.25, 0.6, 0.2);
      face(p, { z: 0.158, eyeY: -0.045, eyeX: 0.055, eyeR: 0.024 });
      return p;
    },
    halo: function () {
      var p = new Parts();
      var cloud = 0xfdfdff, shade = 0xdfe8fa;
      // puffy cloud body from clustered spheres
      p.ball(cloud, 0.145, 0, -0.02, 0, 1.15, 0.9, 0.95);
      p.ball(cloud, 0.095, -0.12, -0.06, 0.02, 1, 0.85, 0.9);
      p.ball(cloud, 0.095, 0.12, -0.06, 0.02, 1, 0.85, 0.9);
      p.ball(shade, 0.11, 0, -0.11, -0.01, 1.3, 0.6, 0.95);
      p.ball(cloud, 0.08, -0.05, 0.08, -0.02, 1, 0.9, 0.9);
      // sleepy face
      face(p, { z: 0.135, eyeY: 0.0, eyeX: 0.055, eyeR: 0.026 });
      // little wings: layered flattened spheres
      [-1, 1].forEach(function (k) {
        p.ball(0xffffff, 0.085, k * 0.19, 0.02, -0.05, 1.35, 0.55, 0.35);
        p.ball(0xeaf2ff, 0.065, k * 0.21, -0.045, -0.05, 1.3, 0.5, 0.32);
      });
      // golden halo ring, tilted, with sparkles
      p.add(geo('torus', 0.105, 0.016), mat(0xe8c85c, 0.3, 0.65), 0, 0.21, 0, Math.PI / 2 - 0.32, 0, 0.12);
      [[-0.15, 0.16], [0.16, 0.2], [0.05, 0.3]].forEach(function (pt) {
        p.ball(0xffe89a, 0.016, pt[0], pt[1], 0.05, 1, 1, 0.5, 0.3);
      });
      return p;
    },
  };

  var buddyCache = {};
  // Returns a fresh Group for the equipped buddy (or null for none).
  // Caller positions it at the card's top-right corner and animates bob.
  F.makeBuddy = function (id) {
    if (!id || id === 'none' || !BUILDERS[id]) return null;
    if (!buddyCache[id]) buddyCache[id] = BUILDERS[id]();
    var group = mergeParts(buddyCache[id]);
    group.scale.setScalar(0.92);
    group.userData.buddyId = id;
    return group;
  };

  // SVG preview for the shop: same chibi proportions, drawn flat.
  F.buddyPreviewSVG = function (id) {
    var faces = {
      cat:  { bg: '#f6e3c8', ear: '#f6e3c8', inner: '#f6a8b8', muzzle: '#fff6e8' },
      dog:  { bg: '#f2d8b0', ear: '#a8763e', inner: '#c89858', muzzle: '#fff4e0' },
      bunny:{ bg: '#f6f0fa', ear: '#f6f0fa', inner: '#f6a8c8', muzzle: '#ffffff' },
    };
    if (faces[id]) {
      var c = faces[id];
      var ears = id === 'bunny'
        ? '<ellipse cx="38" cy="26" rx="11" ry="26" fill="' + c.ear + '"/><ellipse cx="38" cy="28" rx="6" ry="18" fill="' + c.inner + '"/>' +
          '<ellipse cx="82" cy="26" rx="11" ry="26" fill="' + c.ear + '"/><ellipse cx="82" cy="28" rx="6" ry="18" fill="' + c.inner + '"/>'
        : id === 'dog'
        ? '<ellipse cx="20" cy="62" rx="13" ry="30" fill="' + c.ear + '"/><ellipse cx="100" cy="62" rx="13" ry="30" fill="' + c.ear + '"/>'
        : '<path d="M28 44 L34 14 L56 34 Z" fill="' + c.ear + '"/><path d="M92 44 L86 14 L64 34 Z" fill="' + c.ear + '"/>' +
          '<path d="M34 38 L37 22 L49 33 Z" fill="' + c.inner + '"/><path d="M86 38 L83 22 L71 33 Z" fill="' + c.inner + '"/>';
      return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">' + ears +
        '<circle cx="60" cy="66" r="40" fill="' + c.bg + '"/>' +
        '<ellipse cx="60" cy="84" rx="24" ry="16" fill="' + c.muzzle + '"/>' +
        '<ellipse cx="45" cy="62" rx="6" ry="8.5" fill="#2a2026"/><ellipse cx="75" cy="62" rx="6" ry="8.5" fill="#2a2026"/>' +
        '<circle cx="43" cy="58" r="2.4" fill="#fff"/><circle cx="73" cy="58" r="2.4" fill="#fff"/>' +
        '<ellipse cx="32" cy="76" rx="8" ry="5" fill="#f6a8b8" opacity="0.8"/>' +
        '<ellipse cx="88" cy="76" rx="8" ry="5" fill="#f6a8b8" opacity="0.8"/>' +
        '<path d="M54 82 Q60 88 66 82" stroke="#8a4a52" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';
    }
    if (id === 'tophat') {
      return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">' +
        '<ellipse cx="60" cy="96" rx="48" ry="10" fill="#4a2e5c"/>' +
        '<rect x="32" y="18" width="56" height="78" rx="14" fill="#4a2e5c"/>' +
        '<rect x="32" y="76" width="56" height="16" fill="#c04a7a"/>' +
        '<circle cx="60" cy="52" r="22" fill="#fff2dc"/>' +
        '<ellipse cx="52" cy="50" rx="4" ry="6" fill="#2a2026"/><ellipse cx="68" cy="50" rx="4" ry="6" fill="#2a2026"/>' +
        '<circle cx="50.5" cy="47" r="1.6" fill="#fff"/><circle cx="66.5" cy="47" r="1.6" fill="#fff"/>' +
        '<ellipse cx="44" cy="60" rx="6" ry="4" fill="#f6a8b8"/><ellipse cx="76" cy="60" rx="6" ry="4" fill="#f6a8b8"/>' +
        '<path d="M55 60 Q60 65 65 60" stroke="#8a4a52" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>';
    }
    if (id === 'crown') {
      return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">' +
        '<ellipse cx="60" cy="100" rx="46" ry="14" fill="#8e1f3c"/>' +
        '<path d="M22 92 L22 44 Q36 66 46 40 Q56 64 60 34 Q64 64 74 40 Q84 66 98 44 L98 92 Z" fill="#e8b84a"/>' +
        '<circle cx="22" cy="40" r="8" fill="#f68aa8"/><circle cx="46" cy="34" r="8" fill="#8ad8f6"/>' +
        '<circle cx="60" cy="28" r="9" fill="#e04a6d"/><circle cx="74" cy="34" r="8" fill="#b8f68a"/>' +
        '<circle cx="98" cy="40" r="8" fill="#d8a8f6"/>' +
        '<ellipse cx="48" cy="74" rx="4.5" ry="6.5" fill="#2a2026"/><ellipse cx="72" cy="74" rx="4.5" ry="6.5" fill="#2a2026"/>' +
        '<circle cx="46.5" cy="71" r="1.8" fill="#fff"/><circle cx="70.5" cy="71" r="1.8" fill="#fff"/>' +
        '<ellipse cx="38" cy="84" rx="7" ry="4.5" fill="#f6a8b8"/><ellipse cx="82" cy="84" rx="7" ry="4.5" fill="#f6a8b8"/>' +
        '<path d="M54 84 Q60 90 66 84" stroke="#8a4a52" stroke-width="2.8" fill="none" stroke-linecap="round"/></svg>';
    }
    if (id === 'halo') {
      return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">' +
        '<ellipse cx="60" cy="30" rx="26" ry="8" fill="none" stroke="#e8c85c" stroke-width="6"/>' +
        '<ellipse cx="16" cy="72" rx="20" ry="10" fill="#ffffff" transform="rotate(-24 16 72)"/>' +
        '<ellipse cx="104" cy="72" rx="20" ry="10" fill="#ffffff" transform="rotate(24 104 72)"/>' +
        '<circle cx="60" cy="76" r="34" fill="#fdfdff"/>' +
        '<circle cx="34" cy="84" r="20" fill="#fdfdff"/><circle cx="86" cy="84" r="20" fill="#fdfdff"/>' +
        '<ellipse cx="48" cy="74" rx="4.5" ry="6.5" fill="#2a2026"/><ellipse cx="72" cy="74" rx="4.5" ry="6.5" fill="#2a2026"/>' +
        '<circle cx="46.5" cy="71" r="1.8" fill="#fff"/><circle cx="70.5" cy="71" r="1.8" fill="#fff"/>' +
        '<ellipse cx="38" cy="86" rx="7" ry="4.5" fill="#f6a8b8"/><ellipse cx="82" cy="86" rx="7" ry="4.5" fill="#f6a8b8"/>' +
        '<path d="M54 86 Q60 92 66 86" stroke="#8a4a52" stroke-width="2.8" fill="none" stroke-linecap="round"/></svg>';
    }
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="60" cy="60" r="34" fill="none" stroke="#c9a44a" stroke-width="4" stroke-dasharray="8 8"/></svg>';
  };
})(window.FTD);

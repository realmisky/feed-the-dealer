// FEED THE DEALER - procedural foley sound. No audio assets, no library:
// every sound is layered transient + body + tail, the way real card foley
// works (friction noise for slides, inharmonic modes for clay chips,
// pitch-drop thuds you can hear on a phone speaker). One mix bus:
// highpass -> compressor -> limiter -> soft clip, plus a short synthetic
// room reverb. Sounds pan with the card's table position and vary a
// little each time so repeats never sound like a beep loop.
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  var ctx = null, master = null, verb = null, verbGain = null;
  var muted = false, ambienceOn = false, ambienceTimer = null;
  var lastPlay = {}; // anti pile-up gate per sound name

  function ensure() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 35;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    comp.attack.value = 0.003; comp.release.value = 0.18;
    var clip = ctx.createWaveShaper();
    var curve = new Float32Array(512);
    for (var i = 0; i < 512; i++) {
      var x = i / 256 - 1;
      curve[i] = Math.tanh(x * 1.6);
    }
    clip.curve = curve;
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(hp); hp.connect(comp); comp.connect(clip);
    clip.connect(ctx.destination);
    // Short synthetic room: decaying noise impulse, wet 0.12.
    verb = ctx.createConvolver();
    var len = Math.floor(ctx.sampleRate * 0.5);
    var ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = ir.getChannelData(ch);
      for (var j = 0; j < len; j++) {
        d[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / len, 2.6);
      }
    }
    verb.buffer = ir;
    verbGain = ctx.createGain();
    verbGain.gain.value = 0.12;
    verb.connect(verbGain); verbGain.connect(master);
    return true;
  }

  function noiseBuffer() {
    if (noiseBuffer.buf) return noiseBuffer.buf;
    var len = ctx.sampleRate;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    noiseBuffer.buf = buf;
    return buf;
  }
  function out(pan) {
    var g = ctx.createGain();
    if (ctx.createStereoPanner && pan) {
      var p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p); p.connect(master);
    } else {
      g.connect(master);
    }
    g.connect(verb);
    return g;
  }
  function gate(name, minGapMs) {
    var now = performance.now();
    if (lastPlay[name] && now - lastPlay[name] < minGapMs) return false;
    lastPlay[name] = now;
    return true;
  }
  function vary(v, amt) { return v * (1 + (Math.random() * 2 - 1) * amt); }

  // Filtered noise burst: the friction layer of every card sound.
  function friction(dur, f0, f1, q, gain, pan, type) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    src.playbackRate.value = vary(1, 0.08);
    var flt = ctx.createBiquadFilter();
    flt.type = type || 'bandpass';
    flt.Q.value = q;
    var t = ctx.currentTime;
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(out(pan));
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }
  // Modal knock: a few decaying sine partials, like felt + wood.
  function knock(freq, gain, dur, pan) {
    var t = ctx.currentTime;
    [1, 2.76, 5.4].forEach(function (m, i) {
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = vary(freq * m, 0.02);
      var g = ctx.createGain();
      var peak = gain / (i + 1);
      g.gain.setValueAtTime(peak, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (i + 1));
      o.connect(g); g.connect(out(pan));
      o.start(t); o.stop(t + dur + 0.05);
    });
  }
  // Clay chip clink: inharmonic partials, fast decay - never a coin ring.
  function clink(gain, pan) {
    var base = vary(2150, 0.05);
    var t = ctx.currentTime;
    [1, 1.47, 2.43, 3.32, 4.38].forEach(function (m, i) {
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = base * m;
      var g = ctx.createGain();
      g.gain.setValueAtTime(gain / (i * 1.6 + 1), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09 / (i * 0.7 + 1));
      o.connect(g); g.connect(out(pan));
      o.start(t); o.stop(t + 0.15);
    });
    friction(0.02, 6000, 3000, 1.2, gain * 0.5, pan, 'highpass');
  }
  // Impact thud: transient + pitch-drop body + knock, phone-speaker safe.
  function thud(power, pan) {
    var t = ctx.currentTime;
    var o = ctx.createOscillator();
    o.type = 'sine';
    var f0 = 150 + power * 2.2;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.16);
    var g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.85, 0.3 + power * 0.012), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g); g.connect(out(pan));
    o.start(t); o.stop(t + 0.3);
    friction(0.05, 900, 300, 0.8, 0.16, pan, 'lowpass');
    knock(180, 0.1, 0.12, pan);
  }
  // Mallet sting: soft arp + root pad, for feast / perfect guard / wins.
  function sting(notes, gain) {
    var t = ctx.currentTime;
    notes.forEach(function (f, i) {
      var o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      var g = ctx.createGain();
      var start = t + i * 0.07;
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(gain, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      o.connect(g); g.connect(out(0));
      o.start(start); o.stop(start + 0.6);
    });
  }

  var S = {
    unlock: function () {
      if (!ensure()) return;
      if (ctx.state === 'suspended' && !muted) ctx.resume();
    },
    setMuted: function (m) {
      muted = m;
      if (!ctx) return;
      if (m) ctx.suspend();
      else ctx.resume();
    },
    isMuted: function () { return muted; },

    slide: function (pan) { // card gliding over felt
      if (!ensure() || muted || !gate('slide', 40)) return;
      friction(0.16, vary(1100, 0.15), 2600, 1.1, 0.1, pan);
      friction(0.1, 4200, 6000, 0.7, 0.03, pan, 'highpass');
    },
    flip: function (pan) { // lift, air, land tap
      if (!ensure() || muted || !gate('flip', 30)) return;
      friction(0.09, 900, 3400, 1.4, 0.12, pan);
      setTimeout(function () { if (!muted) knock(vary(320, 0.1), 0.07, 0.07, pan); }, 70);
    },
    deal: function (pan) {
      if (!ensure() || muted) return;
      S.slide(pan);
      setTimeout(function () { if (!muted) knock(vary(280, 0.1), 0.09, 0.08, pan); }, 110);
    },
    select: function (pan) { // crisp snap up
      if (!ensure() || muted || !gate('select', 35)) return;
      friction(0.045, 2400, 5200, 2.2, 0.14, pan);
      knock(vary(640, 0.06), 0.05, 0.05, pan);
    },
    deselect: function (pan) { // softer snap down
      if (!ensure() || muted || !gate('deselect', 35)) return;
      friction(0.05, 1800, 900, 2.0, 0.09, pan);
      knock(vary(420, 0.06), 0.04, 0.05, pan);
    },
    play: function (pan, power) {
      if (!ensure() || muted) return;
      friction(0.12, 1300, 3800, 1.3, 0.16, pan);
      setTimeout(function () { if (!muted) thud(power || 10, pan); }, 90);
    },
    discard: function (pan) { // slide away, dealer catches: clink
      if (!ensure() || muted) return;
      friction(0.2, 1000, 2400, 1.1, 0.11, pan);
      setTimeout(function () { if (!muted) clink(0.06, pan); }, 180);
    },
    guard: function (pan) {
      if (!ensure() || muted) return;
      friction(0.1, 800, 1600, 1.2, 0.12, pan);
      setTimeout(function () { if (!muted) knock(220, 0.12, 0.14, pan); }, 80);
    },
    block: function (pan) { clinkSafe(0.14, pan); knockSafe(300, 0.08, pan); },
    chip: function (pan) { clinkSafe(0.12, pan); },
    chips: function (n, pan) {
      if (!ensure() || muted) return;
      for (var i = 0; i < Math.min(n, 6); i++) {
        (function (i) {
          setTimeout(function () { if (!muted) clink(0.1, pan); }, i * 55);
        })(i);
      }
    },
    hit: function (power, pan) {
      if (!ensure() || muted) return;
      thud(power, pan);
      if (power >= 18) setTimeout(function () { if (!muted) clink(0.08, pan); }, 60);
    },
    hurt: function (power) {
      if (!ensure() || muted) return;
      thud(power, 0);
      friction(0.14, 500, 180, 0.9, 0.14, 0, 'lowpass');
    },
    feast: function () {
      if (!ensure() || muted) return;
      sting([659, 880, 1175, 1568], 0.16);
      S.chips(5, 0);
      thud(30, 0);
    },
    perfect: function () {
      if (!ensure() || muted) return;
      sting([880, 1175, 1568], 0.13);
      clink(0.12, 0);
    },
    poison: function () {
      if (!ensure() || muted) return;
      friction(0.3, 700, 240, 3.5, 0.1, 0.3);
    },
    buy: function () { S.chips(4, 0); },
    error: function () {
      if (!ensure() || muted || !gate('error', 120)) return;
      knock(160, 0.12, 0.16, 0);
      setTimeout(function () { if (!muted) knock(140, 0.1, 0.16, 0); }, 90);
    },
    click: function () {
      if (!ensure() || muted || !gate('click', 30)) return;
      friction(0.03, 3000, 2000, 2.5, 0.07, 0);
      knock(vary(900, 0.05), 0.03, 0.04, 0);
    },
    win: function () {
      if (!ensure() || muted) return;
      sting([523, 659, 784, 1047, 1319], 0.16);
      S.chips(6, 0);
    },
    lose: function () {
      if (!ensure() || muted) return;
      sting([392, 330, 262, 196], 0.14);
    },
    bell: function () {
      if (!ensure() || muted) return;
      var t = ctx.currentTime;
      [1568, 2093, 2637].forEach(function (f, i) {
        var o = ctx.createOscillator();
        o.type = 'sine'; o.frequency.value = f;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.12 / (i + 1), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7 / (i + 1));
        o.connect(g); g.connect(out(0.4));
        o.start(t); o.stop(t + 0.8);
      });
    },
    // Thin casino ambience: room tone + distant chips/cards, ducked under play.
    ambience: function (on) {
      if (on === ambienceOn) return;
      ambienceOn = on;
      if (!on) { clearTimeout(ambienceTimer); return; }
      if (!ensure() || muted) return;
      var tick = function () {
        if (!ambienceOn || muted) return;
        var r = Math.random();
        if (r < 0.45) clink(0.02, Math.random() * 1.6 - 0.8);
        else if (r < 0.8) friction(0.25, 900, 2000, 1.0, 0.015, Math.random() * 1.6 - 0.8);
        else knock(240, 0.015, 0.1, Math.random() * 1.6 - 0.8);
        ambienceTimer = setTimeout(tick, 2600 + Math.random() * 4200);
      };
      ambienceTimer = setTimeout(tick, 1500);
    },
  };
  function clinkSafe(g, pan) { if (ensure() && !muted) clink(g, pan); }
  function knockSafe(f, g, pan) { if (ensure() && !muted) knock(f, g, 0.1, pan); }

  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (!muted) ctx.resume();
  });

  F.sound = S;
})(window.FTD);

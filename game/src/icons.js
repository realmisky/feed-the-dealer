// FEED THE DEALER - original SVG icons. Zero emoji anywhere in the UI:
// suits, charm glyphs, coins, hearts and stars are all drawn here.
window.FTD = window.FTD || {};
(function (F) {
  'use strict';

  var SUIT_PATHS = {
    spades: 'M50 6 C72 34 88 48 80 66 C74 80 56 78 52 68 L58 92 L42 92 L48 68 C44 78 26 80 20 66 C12 48 28 34 50 6 Z',
    hearts: 'M50 88 C14 58 10 30 26 18 C38 9 50 18 50 30 C50 18 62 9 74 18 C90 30 86 58 50 88 Z',
    diamonds: 'M50 6 L80 50 L50 94 L20 50 Z',
    clubs: 'M50 10 a17 17 0 1 1 -0.01 0 M28 52 a17 17 0 1 1 -0.01 0 M72 52 a17 17 0 1 1 -0.01 0 M44 62 L56 62 L60 92 L40 92 Z',
  };
  F.suitIcon = function (suit, size) {
    var red = suit === 'hearts' || suit === 'diamonds';
    var fill = red ? '#e86a7a' : '#e8dfc8';
    return '<span class="suit-ic" role="img" aria-label="' + F.SUIT_NAME[suit] + '">' +
      '<svg viewBox="0 0 100 100"><path d="' + SUIT_PATHS[suit] + '" fill="' + fill +
      '" stroke="#c9a44a" stroke-width="3"/></svg></span>';
  };

  F.coinIcon = function () {
    return '<svg class="coin-ic" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="44" fill="#e8c85c" stroke="#8a6a2a" stroke-width="5"/>' +
      '<circle cx="50" cy="50" r="32" fill="none" stroke="#8a6a2a" stroke-width="3" stroke-dasharray="6 7"/>' +
      '<text x="50" y="66" text-anchor="middle" font-family="Cinzel, serif" font-weight="800" font-size="42" fill="#6e5416">F</text></svg>';
  };
  F.heartIcon = function (filled) {
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="' + SUIT_PATHS.hearts +
      '" fill="' + (filled ? '#ff8ab0' : 'none') + '" stroke="' +
      (filled ? '#ff8ab0' : '#cbbfa4') + '" stroke-width="6"/></svg>';
  };
  F.starIcon = function (filled) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var r = i % 2 ? 20 : 44;
      pts.push((50 + Math.cos(a) * r).toFixed(1) + ',' + (52 + Math.sin(a) * r).toFixed(1));
    }
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="' + pts.join(' ') +
      '" fill="' + (filled ? '#e8c85c' : 'rgba(255,255,255,0.14)') +
      '" stroke="#c9a44a" stroke-width="3.5" stroke-linejoin="round"/></svg>';
  };
  F.swordIcon = function () {
    return '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M78 8 L92 22 L44 70 L30 56 Z" fill="#d7dce6" stroke="#8a94a4" stroke-width="3"/>' +
      '<rect x="24" y="62" width="26" height="9" rx="4" transform="rotate(-45 37 66)" fill="#c9a44a"/>' +
      '<rect x="12" y="76" width="22" height="9" rx="4" transform="rotate(-45 23 80)" fill="#6e4a2a"/></svg>';
  };

  // Charm + relic glyphs: simple original line icons, gold on transparent.
  var GLYPHS = {
    metro: '<path d="M50 12 L74 88 L26 88 Z M50 34 L66 88 M34 66 L66 66" />',
    glove: '<path d="M34 88 L34 44 a8 8 0 0 1 16 0 L50 30 a8 8 0 0 1 16 0 l0 22 a24 24 0 0 1 -24 36 Z" />',
    flame: '<path d="M50 10 C62 30 76 40 76 60 a26 26 0 1 1 -52 0 C24 42 40 34 42 20 C48 28 52 30 56 30 C52 22 50 16 50 10 Z" />',
    owl: '<circle cx="50" cy="54" r="34"/><circle cx="37" cy="50" r="9"/><circle cx="63" cy="50" r="9"/><path d="M26 30 L36 20 M74 30 L64 20 M44 68 L50 74 L56 68" />',
    crown: '<path d="M16 78 L20 34 L40 56 L50 26 L60 56 L80 34 L84 78 Z M16 88 L84 88" />',
    heart: '<path d="M50 86 C16 58 14 32 30 21 C41 13 50 21 50 31 C50 21 59 13 70 21 C86 32 84 58 50 86 Z" />',
    spade: '<path d="M50 12 C70 36 84 48 77 63 C72 75 56 73 52 65 L57 88 L43 88 L48 65 C44 73 28 75 23 63 C16 48 30 36 50 12 Z" />',
    diamond: '<path d="M50 12 L78 50 L50 88 L22 50 Z" />',
    club: '<circle cx="50" cy="32" r="17"/><circle cx="30" cy="56" r="17"/><circle cx="70" cy="56" r="17"/><path d="M45 64 L55 64 L59 88 L41 88 Z" />',
    apron: '<path d="M36 14 L64 14 L70 40 L78 88 L22 88 L30 40 Z M36 14 C36 30 64 30 64 14 M34 58 L66 58 L66 76 L34 76 Z" />',
    ladle: '<circle cx="38" cy="68" r="20"/><path d="M50 52 L82 16" />',
    cup: '<path d="M24 34 L72 34 L66 82 L30 82 Z M72 44 C86 44 86 64 68 64 M36 22 C36 16 44 16 44 10 M54 22 C54 16 62 16 62 10" />',
    plate: '<circle cx="50" cy="50" r="36"/><circle cx="50" cy="50" r="22"/>',
    bowl: '<path d="M14 44 L86 44 C84 70 68 86 50 86 C32 86 16 70 14 44 Z M34 30 C40 22 46 30 52 22 C58 14 64 22 68 28" />',
    magnet: '<path d="M30 14 L30 52 a20 20 0 0 0 40 0 L70 14 M30 14 L46 14 L46 34 L30 34 M54 14 L70 14 L70 34 L54 34" />',
    herb: '<path d="M50 88 C50 56 50 34 50 16 M50 44 C34 44 24 32 24 18 C40 18 50 28 50 44 M50 58 C66 58 76 46 76 32 C60 32 50 42 50 58" />',
    napkin: '<path d="M22 26 L78 26 L78 82 L22 82 Z M22 44 L78 44 M40 26 L40 82" />',
    pocket: '<path d="M24 22 L76 22 L70 84 C58 92 42 92 30 84 Z M24 40 L76 40" />',
    beak: '<path d="M18 34 C44 22 70 30 88 52 C66 58 44 56 28 48 L40 68 C30 60 22 48 18 34 Z" />',
    stomach: '<path d="M42 14 L58 14 C58 30 76 36 76 56 a26 26 0 1 1 -52 0 C24 40 42 34 42 14 Z" />',
    wind: '<path d="M14 38 L58 38 a12 12 0 1 0 -12 -12 M10 58 L70 58 a12 12 0 1 1 -12 12 M18 78 L44 78" />',
    fang: '<path d="M34 14 C34 48 40 72 58 90 C52 58 54 34 66 14 Z" />',
    ledger: '<path d="M28 14 L72 14 L72 88 L28 88 Z M28 30 L72 30 M38 48 L62 48 M38 62 L62 62" />',
    mask: '<path d="M14 34 C34 22 66 22 86 34 C84 62 68 80 50 80 C32 80 16 62 14 34 Z M30 48 a7 7 0 1 0 0.01 0 M70 48 a7 7 0 1 0 0.01 0" />',
    token: '<circle cx="50" cy="50" r="36"/><circle cx="50" cy="50" r="24" stroke-dasharray="5 6"/>',
    bundle: '<path d="M20 36 L50 20 L80 36 L80 72 L50 88 L20 72 Z M20 36 L50 52 L80 36 M50 52 L50 88" />',
    frame: '<rect x="20" y="14" width="60" height="72" rx="6"/><rect x="32" y="26" width="36" height="48" rx="4"/>',
    chips: '<ellipse cx="50" cy="34" rx="30" ry="11"/><path d="M20 34 L20 52 C20 58 34 63 50 63 C66 63 80 58 80 52 L80 34 M20 52 L20 70 C20 76 34 81 50 81 C66 81 80 76 80 70 L80 52" />',
    back: '<rect x="28" y="12" width="44" height="76" rx="7"/><circle cx="50" cy="50" r="15"/>',
    surface: '<rect x="28" y="12" width="44" height="76" rx="7"/><path d="M28 40 L72 26 M28 66 L72 52" />',
    tray: '<path d="M14 62 L86 62 L78 84 L22 84 Z M30 62 L30 40 M50 62 L50 34 M70 62 L70 40" />',
    bell: '<path d="M24 76 a26 26 0 0 1 52 0 M18 76 L82 76 M50 24 L50 40 M42 88 a8 8 0 0 0 16 0" />',
    shoe: '<path d="M26 20 L74 20 L74 62 L88 80 L26 80 Z M26 62 L74 62" />',
    lamp: '<path d="M38 88 L62 88 M50 88 L50 62 M34 62 L66 62 L60 34 L40 34 Z M50 20 a6 9 0 1 0 0.01 0" />',
    wax: '<circle cx="50" cy="50" r="34"/><circle cx="50" cy="50" r="23"/>',
    ribbon: '<path d="M50 50 L18 30 C12 46 12 54 18 70 Z M50 50 L82 30 C88 46 88 54 82 70 Z"/><circle cx="50" cy="50" r="9"/>',
    corners: '<path d="M16 44 L16 16 L44 16 M56 16 L84 16 L84 44 M84 56 L84 84 L56 84 M44 84 L16 84 L16 56" />',
    gem: '<path d="M30 26 L70 26 L84 46 L50 86 L16 46 Z M16 46 L84 46 M30 26 L42 46 L50 86 M70 26 L58 46 L50 86" />',
    chain: '<path d="M16 26 C30 66 70 66 84 26"/><circle cx="50" cy="66" r="13"/>',
  };
  F.glyphIcon = function (name) {
    var body = GLYPHS[name] || GLYPHS.token;
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="#e8c85c" ' +
      'stroke-width="5" stroke-linecap="round" stroke-linejoin="round">' + body + '</g></svg>';
  };
  F.charmIcon = function (charm) { return F.glyphIcon(charm.icon); };
})(window.FTD);

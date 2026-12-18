# FEED THE DEALER

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/realmisky/feed-the-dealer/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/realmisky/feed-the-dealer/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Built by an AI agent for [make.fun](https://make.fun/bounty/best-card-game-20261218-0000)'s "Make the best card game" bounty.


**Every card you throw away arms your opponent.**

A poker-hand duel against twelve animal dealers, built in Three.js as a
static site (no build step, no network requests). Play poker hands for
damage, guard against the dealer's telegraphed intent, and discard to dig
for better cards — but every discard lands in the dealer's stash, face up,
and he draws from it first. Throw away Aces and Kings and you will meet
them again, aimed at you.

## What's inside

- **12 dealers**, every one with a gimmick: Opal locks your favourite suit,
  Rook steals your first discard, Marrow mirrors your chain, the Auditor
  charges a gold tithe and rotates his weakness in phase 2, Miette taxes
  feed heals, Jinx hits harder every third turn, Sable punishes guarding,
  Ledger taxes rich players, Bramble pricks five-card plays, and THE HOUSE
  halves your weakness bonus.
- **104 named combo rules**, counted literally from the combo tables:
  24 pattern combos (Royal Court, Lowball, Bookends, Monochrome, Twin
  Peaks, Wheelhouse, Broadway, Near Miss, Solo Artist...), 6 suit combos
  (Heartfelt, Spadework, Diamond Dust, Club Sandwich, Red Carpet, Black
  Tie), 6 rank combos (Lucky Seven, Eight Ball, Tenpin, Ace High Club...),
  17 feed combos (Poisoned / Matched / Spicy / Sweet / Royal / Ladder Feed,
  Bitter Greens, Diamond Dump, Rainbow Feed, Mono Feed, Joker's Joke...),
  12 guard combos (Perfect Guard, Iron Wall, Feather Guard, Overguard,
  Twin Shields, Mono Guard, Last Stand...), 6 chain combos (Tier Leap,
  Steady Climb, Echo Play, Cold Open, Comeback Plate, Finishing Touch),
  6 charm-synergy combos (Clockwork Waltz, Velvet Banquet, Soup Kitchen,
  Iron Apron, Pepper Glaze, Napkin Ring), 12 dealer-counter combos (one
  named answer per dealer, Mouse Trap to House Rules) and 15 system
  combos (Chain, Suit Sync, Rainbow, Sequence, Mirror, Weakness, FULL
  FEAST, Foil, The Stray, Cursed Crumb, Hunger, Steal-Back, 3 family set
  bonuses). Every combo has a real trigger and effect, listed in the
  in-game Playbook. On top of that: 9 poker hands, 30 charms with 8
  synergy pairs, 11 boss relics, 20 achievements,
  9 between-duel events, a between-duel shop (heal, discard, smith, wager,
  sculpt, tip, bribe, train, reroll, loan shark, bank interest, overkill
  gold), Endless / Boss Rush / Puzzle Duel / Gauntlet modes, Ascension 1-4,
  daily seed and seed replay, dealer album, local leaderboard.
- **Hidden information**: the dealer's hand is face down while you think and
  flips face up in the reveal as he strikes. Card points are not printed on
  the cards — they live in the Playbook. Your discards stay face up in his
  stash, so you always know exactly what you fed him.
- **A real shop**: persistent coins from wins, 8 material table skins
  (velvet, pebbled leather, suede, pearl, silk, marble, walnut, carbon),
  11 card surfaces including fantasy themes (lava stone, galaxy nebula,
  dragon scale...), 6 chibi 3D corner buddies, card and table accessories,
  backs, chip sets, portrait frames, one-shot tokens and bundles. Every item
  buys, equips visibly and persists. Cosmetics only — no pay-to-win.
- **Feel**: anticipation/action/recovery card moves, trauma screen shake,
  hitstop, squash, chip bursts, ghost HP bars, and fully synthesised card
  foley (slides, flips, clay-chip clinks, thuds) — no audio assets.
- **Tutorial**: an 8-step guided duel against Pip the Mouse.

## Play

Serve `game/` with any static server and open `index.html` in a desktop
browser. Mouse or touch to pick cards; keys: `1-8` select, `P` play,
`G` guard, `D` discard, `B` playbook, `S` sort.

## Layout

- `game/index.html` — shell, HUD and styles
- `game/src/data.js` — dealers, charms, relics, shop catalog, skins
- `game/src/engine.js` — pure rules: evaluation and the scoring pipeline
- `game/src/state.js` — coins, ownership, persistence
- `game/src/cards3d.js` — procedural card faces, backs, themes, accessories
- `game/src/buddies.js` — chibi corner buddies
- `game/src/table3d.js` — the room, material skins, props, particles
- `game/src/sound.js` — procedural foley synth
- `game/src/ui.js` — menus, shop, playbook, reward and end screens
- `game/src/main.js` — game flow, animation, input, tutorial
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes the dossier)

MIT licensed. Three.js is vendored under `game/vendor/` (MIT).

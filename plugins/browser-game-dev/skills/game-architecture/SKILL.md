---
name: game-architecture
description: Structures browser games so the rules run without graphics, can be tested, and can go online later. Use when starting or restructuring a game in Three.js, canvas or plain JavaScript, adding physics, AI, saving, replays or multiplayer, or splitting a game between several agents.
---

# Game architecture

## Keep the rules apart from the picture

```
shared/   rules, physics, AI, state. No DOM, no Three.js, no Date.now, no Math.random
render/   reads the state and draws it. Never changes it
input/    turns keys, mouse and touch into the same few actions
net/      optional. Sends actions, receives state
tools/    runs whole matches without a screen
```

If `node tools/simulate.mjs` can play a full match, you can test it, balance it and run it on a server. If it can't, find what pulled the browser in and move it out.

## The loop

Step the rules at a fixed rate and draw as often as the screen allows:

```js
const STEP = 1 / 60;
let last = performance.now(), behind = 0;
function frame(now) {
  behind += Math.min((now - last) / 1000, 0.25); // after a pause, don't try to catch up on minutes
  last = now;
  while (behind >= STEP) { previous = snapshot(game); game.step(STEP, input.take()); behind -= STEP; }
  render(previous, game, behind / STEP); // blend between the last two steps
  requestAnimationFrame(frame);
}
```

- Take randomness from one seeded generator that belongs to the game state. The same seed and inputs must give the same match, and then every bug can be replayed.
- Send each press as a numbered action. A press must work once, even if it falls between two steps or a network packet is lost.
- Pause when the tab is hidden, and release all held keys when the window loses focus.
- Browsers start sound only after a tap or a key press.

## Touch and desktop

Decide on both at the start. Every action needs a key and a thumb-sized button of at least 44 pixels. Use pointer events, set `touch-action: none` on the play area, and keep controls clear of the notch with `env(safe-area-inset-*)`.

## Online

- The server runs the same `shared/` code and decides. Clients send actions, never results.
- Clients draw the server's state slightly in the past and predict only their own player.
- Refuse malformed packets, and give a dropped player time to come back.
- If one player's browser is the host, that player can cheat. Say so in the README.

## Several agents on one game

Write `CONTRACTS.md` before anyone starts: units, which way is up, what angle zero faces, the update order, who owns each file, and the exact fields that each part offers the others. Agents change their own files only. A change to a contract goes into the document first.

## Test

Cover the rules one by one, then run full matches from many seeds. Fail on `NaN`, on a match that never ends, and on two different results from one seed. Print averages such as goals per match, so that a balance change is visible.

---
name: game-performance
description: Measures and fixes slow, stuttering or memory-hungry browser games, especially Three.js and WebGL. Use when a game lags, drops frames, heats up a phone, gets slower the longer it runs, or takes too long to load.
---

# Game performance

Measure, change one thing, measure again. Do not optimize from a guess.

## Measure

From a project with Playwright installed, while the game is running:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/frame-probe.mjs" http://localhost:5173 --click "#play" --hold KeyW --seconds 10
```

It prints frame times, stutters, memory growth, page errors and what did the drawing. Add `--headed` to use the real graphics card, and `--phone` for a small touch screen. If it says "software", the numbers are only good for comparing before and after on that machine. Never present them as the speed on a real device.

At 60 frames a second there are 16.7 ms for everything. Look at the 95% and 99% values, because players feel stutters and not averages.

## Find the side that is slow

Halve the resolution. If it gets much faster, the graphics card is the limit. If nothing changes, the limit is JavaScript or the number of draw calls.

**Graphics card**

- Cap the pixel ratio: 1 to 1.5 on phones, 2 at most on desktops. This is usually the biggest win.
- Lower shadow map size and distance, or update shadows every second frame.
- Run bloom and similar effects at half or quarter size.
- Cut down on large transparent layers that lie on top of each other.

**JavaScript and draw calls**

- Read `renderer.info.render.calls`. Merge static meshes that share a material, and use `InstancedMesh` for grass, trees and crowds.
- Create no objects inside the loop. Reuse vectors, arrays and particles.
- Give distant AI fewer updates, and spread the heavy ones over several frames.
- Move long work, such as path finding or an engine search, into a worker.

**Slower over time**

- Three.js does not free graphics memory by itself. Call `dispose()` on geometries, materials, textures and render targets that you remove. Watch `renderer.info.memory` across several rounds.
- Remove event listeners and stop sounds when a round ends.

**Stutter on first use**

- Compile shaders while the loading screen is up (`renderer.compileAsync`), and show every effect once off screen.

## Quality levels

Offer low, medium and high, and choose one from a short measurement, not from the device's name. Start phones on medium. If frames get slow during play, lower the resolution first and the details second. Wait a few seconds between changes, and do not jump back up at once.

## Report

Give the numbers before and after from the same machine and scene, what you changed, and what it cost in looks. Say that it still needs a real phone if nobody has tried one.

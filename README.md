# Afterimage

A small, dependency-free perception typing game in the browser. A row of glyphs appears — each with a color, a shape, and a printed word that often lies. Name what you saw, fast enough that the afterimage still holds.

This is a rebuild of an older single-page prototype. The concept is the same; the implementation has shared game logic, keyboard-friendly controls, and no third-party services.

## Play

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

1. Pick a trial and press **Begin**.
2. Read the prompt. Type the color, shape, word, or count, then Enter.
3. Prefixes count: `tri` is triangle, `vio` is purple. Chips work on a phone.
4. Escape leaves the run. A short review follows.

Safelight and daylight palettes, sound, last-used mode, and records stay in `localStorage` on that browser. Nothing is sent anywhere.

## Trials

- **Warmup** — eight untimed glances, legend on the desk
- **Trial** — twenty prompts, seven seconds, three misses
- **Flash** — the field vanishes; type the afterimage
- **Drift** — the board grows, the clock shrinks, interference ramps until three misses
- **Daily** — today’s twenty, seeded from the calendar date so every machine sees the same sequence

The printed word is often a conflicting color or shape name. When the prompt says **Ink of RED**, answer the paint, not the letters. Fills also carry a texture, so color is not the only cue.

## Files

```
index.html      Menu, trial, and summary views
app.js          UI and session flow
game.js         Boards, prompts, matching, and scoring
styles.css      Layout and darkroom theme
favicon.svg     App icon
test/           Node tests for game.js
```

## Tests

Node 18+ is enough. No install step.

```bash
npm test
```

## License

MIT License. Copyright (c) 2025-2026 JD Jones. See [LICENSE](LICENSE).

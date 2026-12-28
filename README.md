# CLAWD RUN: RAM RUSH — Sky & Volumetric Edition

A fast, lane-switching 3D endless runner built with Three.js. Outrun Sam Altman as Clawd in **Escape Mode**, or chase runaway AI Clawd as Sam in **Policeman Mode**.

## Play now

**[Play CLAWD RUN: RAM RUSH on GitHub Pages](https://system32crowdstrikewin11.github.io/clawd-run-ram-rush/)**

No install or build step is needed. The game runs directly in a modern desktop or mobile browser.

## Game modes

- **Escape Mode** — Play as Clawd, dodge server trains and bugs, collect RAM and GPUs, hop on the NVMe SSD hoverboard, or take to the skies with a scooter or jetpack to grab Sky RAM.
- **Policeman Mode** — Play as Sam Altman and chase AI Clawd, build Overdrive, deploy SSD Pursuit, and seize its RAM before it escapes.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Change lane | `A` / `D` or `←` / `→` | Swipe left / right |
| Jump | `W` or `↑` | Swipe up |
| Roll / fast-fall | `S` or `↓` | Swipe down |
| NVMe SSD / Overdrive | `Space`, `Shift`, `E` | Double-tap |
| +5x Score Booster | `B` | On-screen button |
| Pause / resume | `P` or `Esc` | On-screen pause button |
| Toggle fullscreen | `F` | On-screen fullscreen button |

## Features

- Two playable modes with separate objectives, HUDs, and best scores
- Raymarched volumetric clouds, sky dome, bloom, PBR lighting, adaptive resolution, and multiple quality presets
- Procedural models, particles, and sound effects
- Scooter and jetpack flights with aerial Sky RAM
- Balanced flight power-up rarity: Scooter is uncommon and Jetpack is rare, with cooldown windows between spawns
- GC Magnet, 2x Clock, Overclock, boosters, and mystery boxes
- Hardware shop with persistent RAM, SSDs, GPUs, boosters, and upgrades
- Custom cop-face image upload
- Audio Studio with music/SFX/voice toggles, volume sliders, a collectible SFX test pad, and custom BGM or voice-clip uploads saved locally in the browser
- Built-in megaphone voice clip, plus System TTS as an alternative voice mode
- Fullscreen mode with mobile safe-area and viewport support
- Responsive HUD and scrollable menus for phones, tablets, and short landscape screens, with touch-friendly controls and proper canvas swipe handling

## Run locally

Serve the repository root with any static file server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/`. Opening `index.html` directly from disk may work in some browsers, but a local server is recommended for consistent audio and storage behavior.

## Standalone build

`clawd_run_v4.html` is a single-file bundle of the game with the CSS and JavaScript inlined. To rebuild it after editing the source files:

```bash
python3 bundle.py
```

The bundle still loads Three.js and Google Fonts from their CDNs.

## Project structure

```text
.
├── index.html            # Main game page (served by GitHub Pages)
├── styles.css            # UI and HUD styles
├── js/
│   ├── icons.js          # Inline SVG icon set
│   ├── default_voice.js  # Bundled megaphone voice clip
│   ├── audio.js          # Web Audio music, SFX, voice, and audio UI
│   ├── gfx.js            # Renderer, post-processing, settings, adaptive DRS
│   ├── models.js         # Procedural 3D characters and props
│   ├── audio_ui.js       # Audio Studio controls and custom audio uploads
│   └── game.js           # Gameplay, spawning, modes, HUD, and persistence
├── clawd_run_v4.html     # Generated single-file standalone build
├── bundle.py             # Builds the standalone file
├── gen_voice.py          # Generates the bundled default voice clip
├── favicon.svg           # Browser tab icon
└── .nojekyll             # Tells GitHub Pages to serve files as-is
```

## Tech

- [Three.js](https://threejs.org/) r128
- Web Audio API, Canvas 2D, IndexedDB, and `localStorage`
- Google Fonts: Orbitron and JetBrains Mono
- No framework, bundler, or backend

## Hosting

The game is hosted with **GitHub Pages** from the `main` branch root of this repository. Pushing to `main` updates the live site automatically.

# Solstice Archive: Chapter Zero

A 3D tactical solar-beam and adaptive-AI restoration puzzle game built for **Tripothon S1.5 Game Jam: Chapter Zero** by **Pixelcraft Labs**.

- **Primary Track:** Puzzle & Strategy
- **Target Special Awards:** Best Solo Developer, Best AI-native Gameplay, Best Use of Tripo, Better World Award
- **Playtime:** 3–5 minutes (3 handcrafted 3D Chambers + End of Chapter Zero finale)
- **Tech Stack:** Three.js, Vite, TypeScript, Web Audio API, Vitest

## Core Gameplay
Awaken **AURA-0**, the last restoration drone inside a sunken Seed & Memory Vault.
1. **Channel Sunlight:** Move across the ancient 3D stone diorama and rotate bronze **Prism Mirrors** (and route beams through the **Quartz Beam Splitter**) to power dormant **Seed Monoliths** and unseal the **Archive Gate**.
2. **Outsmart the Adaptive Archivist AI:** The vault's **Archivist Sentinel** tracks your behavior in real time via a live belief-state & utility model. It investigates **Acoustic Decoy Pulses** (`Space`), habituates to repeated lures by shortening its investigation window, and expands its holographic optic sweep when alerted.
3. **Consult LYRA-AI:** Press `H` (or click **Ask LYRA**) to invoke an on-board symbolic tactical solver that analyzes the live 3D board and highlights the optimal prism alignment.
4. **Restore the Vault:** Every powered Seed Monolith blooms the surrounding dead stone into lush moss and luminous saplings.

## Controls
- **Left-Click Tile / WASD / Arrow Keys:** Move AURA-0
- **Left-Click Prism / R:** Rotate adjacent Prism Mirror 90°
- **Space:** Emit Acoustic Decoy Pulse (lures Sentinel; has cooldown & AI habituation)
- **H:** Ask LYRA-AI for live tactical prism hint
- **Right-Drag / Q & E / Scroll:** Orbit and zoom 3D camera
- **Esc / P:** Pause & Chamber Select

## Tripo Studio 3D Asset Pipeline
All 9 hero 3D models are loaded through `src/assets/manifest.ts` from `public/models/*.glb` via Three.js `GLTFLoader`, with automatic bounding-box height normalization, grounding, and shadow casting.
- See [TRIPO_ASSETS.md](./TRIPO_ASSETS.md) for the exact 9 Tripo Studio prompts and drop-in instructions.
- When `.glb` files are registered in `public/models/manifest.json`, they load automatically; otherwise, stylized procedural Three.js meshes render with zero console errors.

## Local Development & Packaging
```bash
npm install
npm test            # Run Vitest unit tests (beam ray-tracing, all 3 chambers, Sentinel AI, LYRA solver)
npm run dev         # Start local Vite dev server
npm run build       # Type-check & build production bundle (relative ./ paths)
npm run package:zip # Build & package playable HTML5 ZIP under release/
```

## AI Tools & Third-Party Disclosure
In accordance with Tripothon S1.5 Game Jam rules:
- **3D Assets:** Built to integrate 3D `.glb` models generated with **Tripo Studio** (see `TRIPO_ASSETS.md`), paired with custom procedural Three.js fallback geometry.
- **Code & Design Assistance:** AI coding assistants were used to accelerate TypeScript/Three.js scaffolding, shader/lighting iteration, and automated unit test creation. All game design, chamber layouts, adaptive AI mechanics, and final verification were directed and reviewed by Pixelcraft Labs.
- **Audio:** 100% procedural Web Audio API synthesis (no third-party audio files).
- **Frameworks:** Three.js (MIT), Vite (MIT), TypeScript (Apache-2.0), Vitest (MIT).

## Contact
Pixelcraft Labs — `swbt0r8x@mail.grokbot.com` · X: `@pixelcraftapps`

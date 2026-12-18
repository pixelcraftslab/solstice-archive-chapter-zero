# Tripo Studio 3D Asset Plan — Solstice Archive: Chapter Zero

Once you register on [studio.tripo3d.ai/event/gamejam-2027](https://studio.tripo3d.ai/event/gamejam-2027) and claim the **25,000 free Tripo Studio / API credits**, generate the 9 hero `.glb` models below, place them in `public/models/`, and add their IDs to `public/models/manifest.json`.

## Recommended Tripo Studio Export Settings
- **Format:** GLB (`.glb`) with embedded PBR textures
- **Target Polycount:** 8,000 – 18,000 triangles per hero model (keeps total HTML5 ZIP well under 30 MB, far below the 100 MB jam limit)
- **PBR:** Enabled (Metallic/Roughness)
- **Orientation:** Front facing `+Z`, upright `+Y` (the game's `normalizeModel()` in `src/assets/manifest.ts` automatically scales to `targetHeight` and grounds the bounding box to `y = 0`)

## Hero Asset Checklist (9 Models)

| # | Asset ID & Filename | Role in Game | Tripo Studio Prompt |
|---|---|---|---|
| 1 | `aura_drone.glb` | Player hover drone | "Stylized sci-fi botanical restoration hover drone, smooth ivory ceramic shell with weathered antique bronze ring and glowing cyan-teal core lens, clean geometric silhouette, Monument Valley meets ancient relic aesthetic, game-ready PBR 3D asset" |
| 2 | `sentinel_archivist.glb` | Adaptive Sentinel AI | "Floating ancient automaton guardian sentinel, dark obsidian slate and brushed bronze hexagonal spire, single glowing crimson sensor eye in front, hovering geometric ring, menacing yet sculptural, game-ready PBR 3D asset" |
| 3 | `solar_emitter.glb` | Solar beam launcher | "Ancient carved sandstone and bronze sun-dial pedestal holding a radiant golden-amber crystal orb emitter, recessed runes, ornate mechanical cradle, stylized 3D game prop, PBR" |
| 4 | `prism_mirror.glb` | Rotatable mirror plinth | "Stylized antique bronze optical mirror frame mounted on an octagonal stone plinth, holding a faceted luminous cyan-white crystal mirror plate, clean game-ready 3D puzzle prop, PBR" |
| 5 | `beam_splitter.glb` | Quartz splitter obelisk | "Tall twin-faceted violet-quartz crystal obelisk floating above a carved stone and bronze hexagonal pedestal, arcane optical relic, stylized 3D game asset, PBR" |
| 6 | `seed_monolith.glb` | Botanical relic shrine | "Ancient weathered stone hexagonal monolith shrine with carved botanical leaf reliefs and a floating emerald-teal crystal seed at the crown, mossy crevices, stylized 3D game prop, PBR" |
| 7 | `archive_gate.glb` | Exit portal arch | "Ornate sunken sanctuary stone archway gate with carved bronze lintel and glowing teal rune pillars, ancient sci-fi temple architecture, stylized 3D game environment asset, PBR" |
| 8 | `ruin_pillar.glb` | Line-of-sight cover column | "Weathered ancient stone temple column with cracked sandstone shaft, square plinth base, and lush green moss cap on top, stylized low-to-mid poly 3D game environment prop, PBR" |
| 9 | `bloom_tree.glb` | Environmental restoration sapling | "Stylized small luminous botanical sapling tree with gnarled warm bark trunk and glowing emerald-teal crystalline foliage canopy, magical restoration plant, game-ready 3D asset, PBR" |

## How to Activate Models in the Game
1. Export each model from Tripo Studio as `<id>.glb` and save it to `public/models/<id>.glb`.
2. Update `public/models/manifest.json`:
   ```json
   {
     "available": [
       "aura_drone",
       "sentinel_archivist",
       "solar_emitter",
       "prism_mirror",
       "beam_splitter",
       "seed_monolith",
       "archive_gate",
       "ruin_pillar",
       "bloom_tree"
     ]
   }
   ```
3. Run `npm run package:zip` to rebuild `dist/` and regenerate `release/solstice-archive-chapter-zero.zip`.
4. Save screenshots of your Tripo Studio asset library / generation history for the mandatory **Tripo Usage Proof** upload on the submission portal!

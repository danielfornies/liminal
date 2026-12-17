# Liminal

A walking simulator through an endless Soviet-era thermal spa that leaks into endless offices. Built with three.js and TypeScript.

```sh
pnpm install
pnpm develop        # http://localhost:5173
pnpm test           # unit tests (Vitest)
pnpm type-check
pnpm lint:fix       # Biome
pnpm build
```

## Controls

| Key | Action |
| --- | --- |
| WASD / Shift | walk / run |
| M | map |
| G | graphics quality (high → medium → low) |
| Tab | architect mode |
| Esc | pause |

In **architect mode**, these edits apply to the chunk you stand in or the edge you face. Changes are saved and the area rebuilds in place.

| Key | Edit |
| --- | --- |
| Z / Shift+Z | cycle zone |
| [ / ] | cycle archetype |
| R | reroll the variant |
| E / Shift+E | cycle the faced edge (wall, door, wide, open) |
| Backspace | hand this chunk back to the seeded rules |
| X / I | export / import the world as JSON |

## URL parameters

- `?seed=anything`: the world seed. The same seed always gives the same world.
- `?quality=high|medium|low`
- `?view=x,z,yawDegrees,pitchDegrees`: pins the camera and skips the title screen. Use it for screenshots.

## How the world stays stable

The world is a grid of 16 m chunks. `WorldLayout` answers two questions: what each chunk is (zone, archetype, variant), and what each shared edge between two chunks is (wall, door, wide opening or open). It checks three sources in order:

1. **The save** (`localStorage`, per seed).
2. **Fixed chunks** in `design/worldConfig.ts`.
3. **Seeded rules**: zone noise, archetype weights, edge rules per zone pair.

When a chunk is built, its answers are committed to the save. Places you have visited never change, even if you edit the rules later; only unvisited places pick up new rules. Architect edits write straight to the save.

## Designing the world

Everything you would tune lives in `src/design/`:

- `worldConfig.ts`: chunk size, zone regions, door and opening sizes, how likely each kind of edge is between two zones, and hand-placed chunks.
- `zones.ts`: each zone's height, materials, archetype odds, footsteps and atmosphere (fog, light, exposure, reflections, grade).
- `archetypes/*.ts`: room recipes. An archetype is `{ zone, label, build(context) }`. `build` places elements and props through the `ChunkContext`, using the `SeededRandom` it is given, so the same variant always builds the same room. Shared layout helpers are in `archetypes/recipes.ts`. To add an archetype, export it from a zone file and give it a weight in `zones.ts`.

Materials are recipes in `materials/materialCatalog.ts`, with textures generated procedurally at load time.

## Layout

```
src/
  types/          shared types (geometry, world, chunk, zones)
  shared/         pure helpers: seeded random, math, rects
  design/         world rules, zones, archetypes
  world/          WorldLayout (the plan), saves, ChunkStreamer, physics
  construction/   chunk building: MeshBatcher, shell, walls, elements, props
  materials/      catalog, procedural textures, GLSL patches, water
  rendering/      atmosphere, planar reflection, fixture lights, post-processing
  player/         input and controller
  audio/          procedural ambience and footsteps
  ui/             title, HUD, minimap, architect tools
  App.ts          composition root
```

Each chunk merges into one mesh per material, so draw calls stay low however cluttered a room gets. Floors share one planar reflection, and only the nearest ceiling fixtures get real point lights.

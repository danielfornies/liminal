# src/player: the body

The player as a body: how it moves, tires, gets wet, rests and falls asleep. What stops it is in `src/world/`
([`../world/AGENTS.md`](../world/AGENTS.md)), and what it sounds like in [`../audio/AGENTS.md`](../audio/AGENTS.md) § The player's body.

| File | What it does |
| --- | --- |
| `PlayerController.ts` | Walking in the first person: smoothed movement, collisions, stairs, crouching, stepping into water and out of it |
| `PlayerInput.ts`, `touch.ts`, `pad.ts` | The hands on the game: keys and a mouse, thumbs, or a gamepad, whichever was used last |
| `Stamina.ts` | The strength to run, and how it comes back |
| `wading.ts`, `PoolClimb.ts`, `WetFeet.ts` | How water slows a stride, climbing out of a pool over its edge, and how long feet stay wet |
| `Repose.ts` | Sitting, lying, leaning or holding a hand, and getting up again |
| `Drowsiness.ts`, `sleep.ts` | Growing sleepy, and the eye's way out of a bed and into it |
| `tremor.ts` | The ground shaking underfoot |
| `motion.ts` | A curve through poses that never swings past one |

## Rules

- **Only the eye moves.** Resting, waking and climbing play the eye through poses (`motion.ts`) and hand the player the last one,
  so nothing they do leaves the body somewhere it does not fit.
- **Move by seconds, never by frames.** Speed and height ease by `dampFactor` (`shared/math.ts`), so a slow machine walks as far as a fast
  one.
- **The body never steps where it does not fit** ([`../world/AGENTS.md`](../world/AGENTS.md) § Nobody is held).

# src/player: the body

The player as a body: how it moves, tires, gets wet, rests and falls asleep. What stops it is in `src/world/`
([`../world/AGENTS.md`](../world/AGENTS.md)), and what it sounds like in [`../audio/AGENTS.md`](../audio/AGENTS.md) § The player's body.

| File | What it does |
| --- | --- |
| `PlayerController.ts` | Walking in the first person: smoothed movement, collisions, stairs, crouching, stepping into water and out of it |
| `PlayerInput.ts`, `touch.ts`, `pad.ts` | The hands on the game: keys and a mouse, thumbs, or a gamepad, whichever was used last |
| `RunKey.ts` | The one key for two gaits: tapped to jog, held to sprint |
| `Stamina.ts` | The strength to run, and how it comes back |
| `slopes.ts` | What a way up or down does to the pace and the strength |
| `wading.ts`, `PoolClimb.ts`, `WetFeet.ts` | How water slows a stride, climbing out of a pool over its edge, and how long feet stay wet |
| `Repose.ts` | Sitting, lying, leaning or holding a hand, and getting up again |
| `Drowsiness.ts`, `sleep.ts` | Growing sleepy, and the eye's way out of a bed and into it |
| `tremor.ts` | The ground shaking underfoot |
| `neck.ts` | How far down the head bends on foot, and how it grows heavy near the end of its reach |
| `motion.ts` | A curve through poses that never swings past one |

## Gaits

A body walks, jogs or sprints (`types/gait.ts`). The speeds are in `movement` in `PlayerController.ts`.

- **A walk** is how the game is meant to be walked. It never tires, and it gives strength back.
- **A jog** is for the long streets and the wide outdoors. It lasts about a minute and a half, then eases into a walk, and
  takes itself up again once it is walked off. It never stops anyone.
- **A sprint** is for getting away. It is over in ten seconds, and then the body stands and gets its breath back.

Uphill all of them are slower and a run tires sooner, and a walk up gives nothing back. An easy way down carries the body
along, and a steep one makes it careful. Stairs are steep slopes. In water, the water sets the pace (`wading.ts`).

| Hands | Jog | Sprint |
| --- | --- | --- |
| Keys | A tap of Shift, until the next, a crouch or a stop | Shift held |
| Thumb | Drawn past the inner ring (`jogging` in `thumbStick`) | Drawn to the outer ring (`sprinting`) |
| Gamepad | A press of the left stick, until the next, a crouch or a stop | A trigger or a shoulder button held |

A crouched body told to jog by a thumb goes on creeping. A sprint stands it up, and so does a tap of the key.

## Rules

- **Only the eye moves.** Resting, waking and climbing play the eye through poses (`motion.ts`) and hand the player the last one,
  so nothing they do leaves the body somewhere it does not fit.
- **Move by seconds, never by frames.** Speed and height ease by `dampFactor` (`shared/math.ts`), so a slow machine walks as far as a fast
  one.
- **Nobody sees where their feet should be.** On foot, upright or crouched, the head stops where the lower edge of the view would
  come to them (`lowestOnFoot`): about 54° down on a wide screen, and 45° on a phone held upright. It bends on, as far as leaning on a
  rail does, only for someone standing still over an open drop (`neckConfig.drop`) or falling.
- **At rest the head is heavy** (`headed` in `Repose.ts`): it turns less than it is asked to and comes round a little late, lying down
  most of all. How far it turns is each rest's own (`world/restingPlaces.ts`).
- **The body never steps where it does not fit** ([`../world/AGENTS.md`](../world/AGENTS.md) § Nobody is held).

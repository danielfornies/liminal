import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { furnishWays, layWays, terraceSpot } from './skyway';

/** How far off the upright every lance flies, in radians. */
const slant = 0.36;

/** A lance with its point at `tip`, flying down away from `from`: a long blade with edges, a guard of spikes, and the shaft. */
const lance = ({ mesh }: ChunkContext, tip: Vec3, from: number, length: number, burning: boolean): void => {
    const [dx, dz] = [Math.cos(from) * Math.sin(slant), Math.sin(from) * Math.sin(slant)];
    const at = (up: number, aside = 0, ahead = 0): Vec3 => [
        tip[0] + dx * up - Math.sin(from) * aside + Math.cos(from) * ahead,
        tip[1] + Math.cos(slant) * up,
        tip[2] + dz * up + Math.cos(from) * aside + Math.sin(from) * ahead,
    ];
    mesh.taperedTube('spireGoldDeep', at(0), at(0.95), [0.004, 0.15], 4);
    mesh.taperedTube('spireGoldDeep', at(0.95), at(1.6), [0.15, 0.035], 4);
    mesh.taperedTube('spireGoldDeep', at(1.5), at(length), [0.045, 0.022], 6);
    for (const [aside, ahead] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ])
        mesh.taperedTube('spireGoldDeep', at(1.72), at(1.36, aside * 0.42, ahead * 0.42), [0.05, 0.003], 4);
    if (burning) mesh.taperedTube('amberGlowDim', at(1.75), at(length * 0.94), [0.05, 0.03], 5);
};

/**
 * A terrace that was being rained on with lances when everything stopped. The first of them are in the stone, dark, all at
 * one slant. The rest are still on their way down, each held where it was, and burning, as far up as you can see.
 */
const stoppedLances: Archetype = {
    zone: 'fallenSky',
    label: 'The lances that stopped',
    weight: 2.1,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const ways = layWays(context, { hub: 3.7 });
        const { hub } = ways;
        if (hub) {
            const from = random.range(0, Math.PI * 2);
            ways.spots.push(rectAround(hub.center, 0.8));
            mesh.withoutRefinement(() => {
                for (let landed = 0; landed < 9; landed++) {
                    const spot = terraceSpot(context, ways, 0.3);
                    if (!spot) continue;

                    lance(context, [spot[0], -random.range(0.25, 0.8), spot[1]], from, random.range(4.6, 6), false);
                    context.addCircleCollider(spot, 0.2, { top: 1.8 });
                }
                // Those that will miss the terrace, some of them already below it.
                for (let missing = 0; missing < 12; missing++) {
                    const [x, z] = polar(hub.center, random.range(0, Math.PI * 2), random.range(hub.radius + 1.4, 8));
                    lance(context, [x, random.range(-7, 3), z], from, random.range(4.6, 6), true);
                }
                for (let flying = 0; flying < 34; flying++) {
                    // Nearest over the terrace, thinner the higher they are.
                    const tip = 3.1 + 24 * (flying / 34) ** 1.5 + random.range(0, 1.2);
                    const over: Vec2 = [random.range(0.8, size - 0.8), random.range(0.8, size - 0.8)];
                    lance(context, [over[0], tip, over[1]], from, random.range(4.6, 6), true);
                }
            });
            context.addLight([hub.center[0], 4.6, hub.center[1]], {
                color: 0xffa050,
                candela: 16,
                behavior: { kind: 'steady' },
            });
            context.addSight(hub.center, 2.6, 'dreadful');
        }
        furnishWays(context, ways);
    },
};

export const stoppedLancesArchetypes = { stoppedLances } satisfies Record<string, Archetype>;

import { type Landform, shapeGround } from '../../construction/elements/relief';
import { polar } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import { hash } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { underGlass } from './gardenKit';
import { scatterTrees } from './openLand';
import { axisFrame, nearMiddle, preferredAxis } from './recipes';

/** Ground that something was done to, and nothing since: the round a ride stood on, ridges of slag, a house dug over. */

/** The round of a ride, in metres: how far it is bare, the footing its track ran on, the block at its middle, and its bolts. */
const round = { bare: 5.3, track: [4.1, 4.55], hub: 0.8, bolts: 18 } as const;

/** Where a ride stood: a bare round in the birches that nothing has grown on, its footing, and the bolts that held it down. */
const whereARideStood: Archetype = {
    zone: 'ghostPark',
    label: 'Where a ride stood',
    weight: 1.6,
    holdsOddities: false,
    build: (context) => {
        const { mesh } = context;
        const center = nearMiddle(context, 0.8);
        const [cx, cz] = center;
        const at = (turn: number, out: number): Vec2 => polar([cx, cz], turn * Math.PI * 2, out);
        const ground = rectAround(center, round.bare + 0.4);
        context.flatten(ground);
        context.placement.reserve(ground);
        context.keptClear.push(ground);
        context.bareGround({
            soil: 'gravel',
            outline: Array.from({ length: 48 }, (_, step) => at(step / 48, round.bare)),
        });
        mesh.disc('fieldRender', center, [...round.track], 0.014);
        mesh.disc('fieldRender', center, [0, round.hub], 0.014);
        for (let bolt = 0; bolt < round.bolts; bolt++) {
            const [x, z] = at(bolt / round.bolts, middleOfSpan(round.track));
            mesh.box('metalRust', [x - 0.12, 0.01, z - 0.12], [x + 0.12, 0.035, z + 0.12], ['bottom']);
            mesh.cylinder('metalRust', [x, z], 0.022, [0.03, 0.13], { segments: 6 });
        }
        const birches = { birch: 5, aspen: 1.5, dead: 0.5 };
        scatterTrees(context, { attempts: 26, kinds: birches, height: [6, 12], spacing: 0.4 });
        scatterTrees(context, { attempts: 14, kinds: { birch: 3, aspen: 1 }, height: [1.6, 3.4], spacing: 0.2 });
        context.addSight(center, 2, 'nostalgic');
    },
};

/** The ridges of slag: how many lie across a chunk, which has them meet the next chunk's, and how high they stand in metres. */
const ridges = { across: 2, height: 1.9 } as const;

/** Slag tipped in long ridges, all one way over the whole of the yards, and left. Between them there is only the sky. */
const slagRidges: Archetype = {
    zone: 'gasworks',
    label: 'Ridges of slag',
    weight: 1.3,
    holdsOddities: false,
    build: (context) => {
        const { size, info } = context;
        const isAlongX = hash(info.worldSeed, 'slag ridges') % 2 === 0;
        const lie: Landform = ([x, z]) => {
            const share = ((isAlongX ? z : x) / size) * ridges.across;
            return ridges.height * (0.5 - 0.5 * Math.cos(share * Math.PI * 2)) ** 1.3;
        };
        shapeGround(context, [lie], [0, 1.2]);
    },
};

/** The bed of the house dug over, in metres: the paving left round it, its kerb, and from one ridge to the next. */
const bed = { inset: 1.6, kerb: 0.12, ridge: 0.8, high: 0.17 } as const;

/** A glasshouse dug over from wall to wall, ridge after straight ridge of dark earth, and nothing planted in it. */
const fallowHouse: Archetype = underGlass({
    zone: 'winterGarden',
    label: 'The house dug over',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, info } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const half = size / 2 - bed.inset;
        const { axis } = axisFrame(preferredAxis(context));
        context.keptClear.push(rectAround(middle, half));
        context.placement.reserve(rectAround(middle, half));
        context.withFrame({ position: middle, turns: axis === 'x' ? 0 : 1, decay: 'whole' }, () => {
            const count = Math.round((half * 2) / bed.ridge);
            const wide = (half * 2) / count;
            for (let ridge = 0; ridge < count; ridge++) {
                const low = -half + ridge * wide;
                const [furrow, crest]: [number, number] = [0.012, bed.high];
                const slope = (from: number, to: number, heights: Vec2): void => {
                    const corners: [Vec3, Vec3, Vec3, Vec3] = [
                        [-half, heights[0], from],
                        [half, heights[0], from],
                        [half, heights[1], to],
                        [-half, heights[1], to],
                    ];
                    mesh.quad('plotSoil', corners, [0, to - from, heights[0] - heights[1]]);
                };
                slope(low, low + wide / 2, [furrow, crest]);
                slope(low + wide / 2, low + wide, [crest, furrow]);
            }
            const out = half + bed.kerb;
            for (const side of [-1, 1]) {
                mesh.box(info.zone.materials.wallLower, [-out, 0, side * half], [out, 0.2, side * out], ['bottom']);
                mesh.box(info.zone.materials.wallLower, [side * half, 0, -half], [side * out, 0.2, half], ['bottom']);
            }
        });
        context.addSight(middle, 1, 'sombre');
    },
});

export const leftGroundArchetypes = { whereARideStood, slagRidges, fallowHouse } satisfies Record<string, Archetype>;

import { Vector3 } from 'three';
import type { ChunkContext } from '../../construction/ChunkContext';
import { addSpray } from '../../construction/elements/nature';
import { archBandOutline } from '../../construction/elements/ruins';
import { addLeafMass, hangCurtain } from '../../construction/elements/vines';
import { addUmbrellaPine } from '../../construction/props/estateProps';
import { addBoulder, addFern } from '../../construction/props/forestProps';
import { addFallenDrum, addLedgerStone, addRubbleHeap } from '../../construction/props/sacredProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp, smoothstep } from '../../shared/math';
import { hash, hashUnit, valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { Arrival } from '../arrivals';
import { wayToSea } from '../coast';
import { alongShore } from '../coastLand';
import type { Archetype } from './archetype';
import { type Ground, layOver, on, seaFrame, worldOf } from './arrivalGround';
import { layTerraceWays, letSunThrough } from './cliffKit';
import { layTown } from './cliffTown';
import { nearMiddle } from './recipes';

/**
 * What anyone comes through on the way out to the convent's cliff (`design/arrivals.ts`): each a room of the walk, and the same laid
 * on over the strip of land behind the brink, room after room as one place. Nothing in them is wide open, and through each the
 * sea is a few bright gaps ahead until it is all there is.
 */

// ── the wood ─────────────────────────────────────────────────────────────────

/**
 * The wood, in metres: how far apart its pines stand at about, how high its roof of needles lies over the ground, and how far
 * apart the clear ways through it to the sea are, each this `half` its width.
 */
const wood = { apart: 3.7, roof: [8.2, 9.8], views: { apart: 8.5, half: 1.5 } } as const;

/** How open the roof of the wood is at a point of the world, below 0 where it is whole. */
const openingAt = (seed: number, [x, z]: Vec2): number => valueNoise(x / 4.6, z / 4.6, hash(seed, 'canopy')) - 0.42;

/**
 * Whether a point of the world lies in one of the clear ways through the wood, straight out to sea and one every so often along
 * the cliff: nothing in them stands higher than a knee, so the water is in sight between the trunks from well inside.
 */
const isInView = (context: ChunkContext, at: Vec2): boolean => {
    const { info } = context;
    const { apart, half } = wood.views;
    const point = worldOf(context, at);
    const along = alongShore(point, wayToSea(info.worldSeed, info.landForm)) / apart;
    const strays = (hashUnit(hash(info.worldSeed, 'view'), Math.round(along)) - 0.5) * 0.3;
    return Math.abs(along - Math.round(along) - strays) * apart < half;
};

/** Pines close together, one roof of needles over all of them with holes that the sun comes down through, and thickets between. */
const layWood = (ground: Ground): void => {
    const { context, isFree } = ground;
    const { random, size, info, origin } = context;
    const seed = info.worldSeed;
    layOver(ground, 'forestFloor', (_, [x, z]) => 0.95 + 0.5 * valueNoise(x / 3.4, z / 3.4, hash(seed, 'needles')));

    const first = origin.map((each) => Math.floor(each / wood.apart));
    const count = Math.ceil(size / wood.apart) + 1;
    for (let row = 0; row < count; row++)
        for (let column = 0; column < count; column++) {
            const cell = [first[0] + column, first[1] + row] as const;
            const roll = (what: string) => hashUnit(hash(seed, 'pine'), cell[0], cell[1], what);
            const at: Vec2 = [
                (cell[0] + 0.12 + roll('x') * 0.76) * wood.apart - origin[0],
                (cell[1] + 0.12 + roll('z') * 0.76) * wood.apart - origin[1],
            ];
            if (at.some((each) => each < 0.4 || each > size - 0.4) || !isFree(at, 0.4) || isInView(context, at))
                continue;
            if (!context.placement.claim(rectAround(at, 0.45), { borderMargin: 0 })) continue;

            addUmbrellaPine(context, { position: at, turns: 0 }, lerp(8.6, 11.8, roll('height')));
        }

    // One roof over all the trunks, which is what makes it dark under them.
    context.outOfReach(() =>
        context.mesh.withoutRefinement(() => {
            const step = 1.05;
            for (let x = step / 2; x < size; x += step)
                for (let z = step / 2; z < size; z += step) {
                    const at: Vec2 = [x + random.range(-0.4, 0.4), z + random.range(-0.4, 0.4)];
                    const isHole = openingAt(seed, worldOf(context, at)) > 0;
                    if (isHole || !isFree(at, 1.2)) continue;

                    const facing = new Vector3(random.range(-0.5, 0.5), 1, random.range(-0.5, 0.5)).normalize();
                    addSpray(
                        context,
                        random.chance(0.7) ? 'pineRoof' : 'leafDark',
                        new Vector3(...on(context, at, random.range(...wood.roof))),
                        {
                            facing,
                            lit: new Vector3(0, 1, 0),
                            half: random.range(0.72, 1.05),
                            turn: random.range(0, Math.PI),
                        },
                    );
                }
        }),
    );
    let beams = 0;
    for (let tries = 0; tries < 60 && beams < 5; tries++) {
        const at: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
        if (openingAt(seed, worldOf(context, at)) < 0.06 || !isFree(at, 0.5)) continue;

        beams++;
        letSunThrough(context, at, wood.roof[1]);
    }

    // Mastic and laurel as high as a head, so that nobody sees far between the trunks but along the clear ways.
    const thicket = (tries: number, [least, most]: Vec2) => {
        for (let bush = 0; bush < tries; bush++) {
            const at: Vec2 = [random.range(0.6, size - 0.6), random.range(0.6, size - 0.6)];
            const wide = random.range(least, most);
            if (!isFree(at, wide) || (wide > 0.45 && isInView(context, at))) continue;
            if (!context.placement.claim(rectAround(at, wide * 0.8), { borderMargin: 0 })) continue;

            addLeafMass(context, random.weighted({ olive: 3, cypress: 2.4, vine: 1.6 }), on(context, at, wide * 0.72), {
                radii: [wide, wide * 0.95, wide],
                sprays: Math.round(14 + wide * 62),
                leaf: 0.22,
                heart: on(context, at),
            });
            if (wide > 0.75) context.addCircleCollider(at, wide * 0.55, { top: context.groundHeight(at) + 1.4 });
        }
    };
    thicket(34, [0.8, 1.35]);
    thicket(46, [0.3, 0.7]);
    for (let fern = 0; fern < 26; fern++) {
        const at: Vec2 = [random.range(0.5, size - 0.5), random.range(0.5, size - 0.5)];
        if (isFree(at, 0.4) && context.placement.claim(rectAround(at, 0.35), { borderMargin: 0 }))
            addFern(context, { position: at, turns: 0 }, random.range(0.45, 0.8));
    }
    for (let stone = 0; stone < 3; stone++) {
        const at: Vec2 = [random.range(1.4, size - 1.4), random.range(1.4, size - 1.4)];
        const wide = random.range(0.4, 0.9);
        if (isFree(at, 1) && context.placement.claim(rectAround(at, wide), { borderMargin: 0 }))
            addBoulder(context, at, wide);
    }
};

// ── the cathedral ────────────────────────────────────────────────────────────

/**
 * The cathedral, in metres: the arcades run out to the sea at `rows` across every room, a pier to every `bay`; how high a pier
 * goes to its capital, how high the arcade's wall stands over its arches, and where the great arches over the nave spring from.
 */
const nave = { rows: [4, 12], bay: 4, pier: 6.4, wall: 10.4, spring: 9.2, radius: 0.46 } as const;

const stone: MaterialKey = 'naveStone';

/** A clustered pier: a drum with four shafts on it, its capital if it is whole, or broken off in a splintered crown. */
const addPier = (context: ChunkContext, at: Vec2, height: number, isWhole: boolean): void =>
    context.withFrame({ position: at, turns: 0, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const { radius } = nave;
        const top = height - (isWhole ? 0.5 : random.range(0, 0.4));
        mesh.lathe(
            stone,
            [0, -0.4, 0],
            [
                [radius + 0.3, 0],
                [radius + 0.3, 0.62],
                [radius + 0.12, 0.74],
                [radius + 0.14, 0.86],
                [radius, 1],
            ],
            14,
        );
        mesh.cylinder(stone, [0, 0], radius, [0.55, top], { segments: 14 });
        for (let shaft = 0; shaft < 4; shaft++) {
            const angle = (shaft / 4) * Math.PI * 2;
            const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
            mesh.cylinder(stone, [x, z], 0.13, [0.3, isWhole ? top : top * random.range(0.6, 1)], { segments: 8 });
        }
        if (isWhole)
            mesh.lathe(
                stone,
                [0, top - 0.12, 0],
                [
                    [radius + 0.1, 0],
                    [radius + 0.16, 0.14],
                    [radius + 0.12, 0.2],
                    [radius + 0.34, 0.5],
                    [radius + 0.34, 0.64],
                    [0, 0.64],
                ],
                14,
            );
        else mesh.ellipsoid(stone, [0.06, top, 0], [radius, 0.22, radius * 0.9], [random.range(-0.3, 0.3), 1, 0], 0, 6);
        context.addCircleCollider([0, 0], radius + 0.18);
    });

/** Half of a wall over an arch, from its springing up to a broken top: `side` says which half. */
const archWall = (
    half: number,
    { span, spring, top, thick }: { span: number; spring: number; top: (across: number) => number; thick: number },
    side: 1 | -1,
    context: ChunkContext,
    material: MaterialKey,
): void => {
    // The edge of the opening from its springing to its point, as an equilateral arch has it.
    const edge = Array.from({ length: 9 }, (_, step): Vec2 => {
        const angle = (step / 8) * (Math.PI / 3);
        return [side * (Math.cos(angle) * span - span / 2), spring + Math.sin(angle) * span];
    });
    const steps = 6;
    const crown = Array.from({ length: steps + 1 }, (_, step): Vec2 => {
        const across = side * lerp(0, half, step / steps);
        return [across, Math.max(top(across), spring + span * 0.866 + 0.25)];
    });
    context.mesh.extrudeSide(material, [...edge, ...crown, [side * half, spring]], [-thick / 2, thick / 2]);
};

/** Whatever is left of the arcade between one pier and the next, its wall standing ragged over the arch. */
const addArcadeBay = (context: ChunkContext, at: Vec2, yaw: number, seed: number, isWhole: boolean): void =>
    context.withFrame(
        { position: at, turns: 0, decay: 'whole', elevation: context.groundHeight(at), pose: { yaw } },
        () => {
            const { mesh } = context;
            const span = nave.bay - 1.35;
            const spring = nave.pier;
            const top = (across: number) =>
                nave.wall + 1.5 * valueNoise(across / 1.3, 0.5, seed) + 0.7 * valueNoise(across / 0.45, 2.5, seed);
            if (isWhole)
                for (const side of [-1, 1] as const)
                    archWall(nave.bay / 2, { span, spring, top, thick: 0.62 }, side, context, stone);
            else
                archWall(
                    nave.bay / 2,
                    { span, spring, top, thick: 0.62 },
                    valueNoise(0.5, 0.5, seed) > 0 ? 1 : -1,
                    context,
                    stone,
                );
            if (isWhole) mesh.extrudeSide(stone, archBandOutline(span, spring, 0.22), [-0.4, 0.4]);
        },
    );

/** One of the great arches over the nave, from pier to pier, whole or with the end of it hanging. */
const addGreatArch = (context: ChunkContext, at: Vec2, yaw: number, span: number, kept: number): void =>
    context.withFrame(
        { position: at, turns: 0, decay: 'whole', elevation: context.groundHeight(at), pose: { yaw } },
        () => {
            for (const [band, thick] of [
                [0.42, 0.36],
                [0.62, 0.16],
            ])
                context.mesh.extrudeSide(stone, archBandOutline(span, nave.spring - 2.4, band, kept), [
                    -thick / 2,
                    thick / 2,
                ]);
        },
    );

/** An east end: a wall across the nave or an aisle, `half` as wide, with one arch in it nearly as high, and nothing in that but the sea. */
const addEastEnd = (
    context: ChunkContext,
    at: Vec2,
    yaw: number,
    { half, spring, high, seed }: { half: number; spring: number; high: number; seed: number },
): void =>
    context.withFrame(
        { position: at, turns: 0, decay: 'whole', elevation: context.groundHeight(at), pose: { yaw } },
        () => {
            const { mesh } = context;
            const [span, thick] = [half * 1.16, 0.95];
            const top = (across: number) =>
                high -
                Math.abs(across) * 0.55 +
                1.3 * valueNoise(across / 1.4, 0.5, seed) +
                0.6 * valueNoise(across / 0.5, 1.5, seed);
            for (const side of [-1, 1] as const) {
                archWall(half, { span, spring, top, thick }, side, context, stone);
                const [inner, outer] = [side * (span / 2), side * half].sort((a, b) => a - b);
                mesh.extrudeSide(
                    stone,
                    [
                        [inner, -0.6],
                        [outer, -0.6],
                        [outer, spring],
                        [inner, spring],
                    ],
                    [-thick / 2, thick / 2],
                );
                context.addBoxCollider({ x0: -thick / 2, z0: inner, x1: thick / 2, z1: outer });
            }
            mesh.extrudeSide(stone, archBandOutline(span, spring, 0.3), [-0.62, 0.62]);
            mesh.extrudeSide(stone, archBandOutline(span - 0.5, spring, 0.25), [-0.3, 0.3]);
        },
    );

/** The nave of a cathedral without a roof: piers and arcades down to the sea, great arches from one to the other, trees come up inside. */
const layNave = (ground: Ground): void => {
    const { context, isFree } = ground;
    const { random, info, size } = context;
    const { point, yaw, ahead, beside } = seaFrame(context);
    const seed = hash(info.worldSeed, 'cathedral');
    const roll = (along: number, across: number, what: string): number => {
        const [x, z] = worldOf(context, point(along, across));
        return hashUnit(seed, Math.round(x), Math.round(z), what);
    };
    const goesOn = (side: Side): boolean => {
        const { archetype } = info.edges[side].neighbor;
        return archetype === 'hangingGardens' || archetype === 'fallenNave';
    };
    const isStanding = (along: number, across: number) => isFree(point(along, across), 0.7);
    const isWhole = (along: number, across: number) => isStanding(along, across) && roll(along, across, 'pier') < 0.78;

    // Paving down the nave, and grass wherever it has gone.
    const [low, high] = nave.rows;
    layOver(
        ground,
        'conventPaving',
        (at, [x, z]) => {
            const across = beside[0] === 'n' ? at[1] : at[0];
            const isIn = smoothstep(high + 0.4, high - 0.8, across) * smoothstep(low - 0.4, low + 0.8, across);
            return isIn * (0.75 + 1.1 * valueNoise(x / 3.1, z / 3.1, hash(seed, 'paving')));
        },
        { lift: 0.03 },
    );

    for (const across of nave.rows)
        for (let along = nave.bay / 2; along < size; along += nave.bay) {
            if (!isStanding(along, across)) continue;

            const at = point(along, across);
            const whole = isWhole(along, across);
            context.placement.reserve(rectAround(at, 0.9));
            addPier(context, at, whole ? nave.pier : lerp(1.2, 4.6, roll(along, across, 'stump')), whole);
            const isNextIn = along + nave.bay < size || goesOn(ahead);
            if (!isNextIn || !isStanding(along + nave.bay, across)) continue;

            const isNextWhole = isWhole(along + nave.bay, across);
            if (!whole && !isNextWhole) continue;

            const middle = point(along + nave.bay / 2, across);
            const own = hash(seed, ...worldOf(context, middle).map(Math.round));
            // Its own z runs along the arcade.
            addArcadeBay(context, middle, yaw, own, whole && isNextWhole);
            if (roll(along, across, 'ivy') > 0.55) continue;

            const [away, from] = [point(0, across === low ? 1 : -1), point(0, 0)];
            const facing = [away[0] - from[0], away[1] - from[1]] as const;
            hangCurtain(context, random.pick(['vine', 'vine', 'flowering'] as const), {
                from: [
                    middle[0] + facing[0] * 0.36,
                    context.groundHeight(middle) + nave.wall + 0.1,
                    middle[1] + facing[1] * 0.36,
                ],
                facing,
                wide: random.range(1.6, 3.2),
                long: random.range(2.2, 4.6),
            });
        }
    const span = high - low - 1.2;
    for (let along = nave.bay / 2; along < size; along += nave.bay) {
        if (!isWhole(along, low) || !isWhole(along, high)) continue;

        const kept = roll(along, 8, 'great arch');
        if (kept < 0.86)
            addGreatArch(
                context,
                point(along, (low + high) / 2),
                yaw + Math.PI / 2,
                span,
                kept < 0.5 ? 1 : lerp(0.4, 0.85, roll(along, 8, 'kept')),
            );
    }

    // Where the ground ends, so does the nave, in its great window.
    const isClear = (along: number) => [low - 0.6, 8, high + 0.6].every((across) => isFree(point(along, across), 0.6));
    if (info.record.zone === 'sea')
        for (let along = size - 0.6; along > 0.6; along -= 0.4) {
            if (!isClear(along)) continue;
            // Further on in the next room there is more of it.
            if (along > size - 1.2 && goesOn(ahead)) break;

            // The nave has the great one, and the aisle either side of it one of its own.
            for (const [across, end] of [
                [8, { half: (high - low) / 2 + 0.6, spring: 5.6, high: 13.2 }],
                [1.75, { half: 1.72, spring: 3.3, high: 7.6 }],
                [size - 1.75, { half: 1.72, spring: 3.3, high: 7.2 }],
            ] as const) {
                const at = point(along, across);
                const own = hash(seed, ...worldOf(context, at).map(Math.round));
                if (isFree(at, 0.6)) addEastEnd(context, at, yaw + Math.PI / 2, { ...end, seed: own });
            }
            break;
        }

    for (let slab = 0; slab < 7; slab++) {
        const at = point(random.range(1.5, size - 1.5), random.range(low + 1.4, high - 1.4));
        if (isFree(at, 1) && context.placement.claim(rectAround(at, 0.9), { borderMargin: 0 }))
            addLedgerStone(
                context,
                { position: at, turns: 0, pose: { yaw: yaw + random.range(-0.05, 0.05) } },
                random.range(1.7, 2.1),
            );
    }
    for (let heap = 0; heap < 5; heap++) {
        const across = random.pick([random.range(1, 3), random.range(13, 15), random.range(5, 11)]);
        const at = point(random.range(1.6, size - 1.6), across);
        if (!isFree(at, 1.2) || !context.placement.claim(rectAround(at, 1.1), { borderMargin: 0.3 })) continue;

        if (random.chance(0.5)) addRubbleHeap(context, at, random.range(0.7, 1.1), stone);
        else
            addFallenDrum(context, { position: at, turns: 0, pose: { yaw: random.range(0, 6) } }, random.range(1, 1.6));
    }
    // What has seeded itself in the aisles, and stands as high as the capitals by now.
    for (let tree = 0; tree < 5; tree++) {
        const at = point(
            random.range(1.2, size - 1.2),
            random.pick([random.range(0.9, 2.6), random.range(13.4, 15.1)]),
        );
        if (isFree(at, 1.2) && context.placement.claim(rectAround(at, 0.8), { borderMargin: 0 }))
            addUmbrellaPine(context, { position: at, turns: 0 }, random.range(6.5, 9.5));
    }
    for (let bush = 0; bush < 40; bush++) {
        const at: Vec2 = [random.range(0.5, size - 0.5), random.range(0.5, size - 0.5)];
        const wide = random.range(0.3, 0.95);
        if (!isFree(at, wide) || !context.placement.claim(rectAround(at, wide * 0.8), { borderMargin: 0 })) continue;

        addLeafMass(
            context,
            random.weighted({ olive: 3, vine: 3, cypress: 1.4, flowering: 1.4 }),
            on(context, at, wide * 0.6),
            {
                radii: [wide, wide * 0.85, wide],
                sprays: Math.round(10 + wide * 50),
                leaf: 0.2,
                heart: on(context, at),
            },
        );
    }
};

const layArrivalOn: Record<Arrival, (ground: Ground) => void> = { wood: layWood, nave: layNave, town: layTown };

/** Lays an arrival over as much of a room as `isFree` for it. */
export const layArrival = (context: ChunkContext, arrival: Arrival, isFree: Ground['isFree'] = () => true): void =>
    layArrivalOn[arrival]({ context, isFree });

/** A wood of umbrella pines on the way to the cliff, dark at noon, with the light standing in it in shafts. */
const stonePineWood: Archetype = {
    zone: 'cliffTerraces',
    label: 'The wood behind the cliff',
    weight: 1.4,
    relief: 0.5,
    build: (context) => {
        layTerraceWays(context, nearMiddle(context, 2), { isStepped: false });
        layArrival(context, 'wood');
    },
};

/** The nave of a cathedral that has lost its roof, on the way to the cliff: what it was built to look at is still there. */
const fallenNave: Archetype = {
    zone: 'cliffTerraces',
    label: 'The nave over the sea',
    weight: 1.4,
    relief: 0.2,
    holdsOddities: false,
    build: (context) => layArrival(context, 'nave'),
};

/** The town that has grown up behind the convent: white houses over lanes no wider than two people, and the sea where the last one ends. */
const whiteTown: Archetype = {
    zone: 'cliffTerraces',
    label: 'The lanes behind the cliff',
    weight: 1.4,
    relief: 0.15,
    holdsOddities: false,
    build: (context) => layArrival(context, 'town'),
};

export const cliffArrivalArchetypes = { stonePineWood, fallenNave, whiteTown };

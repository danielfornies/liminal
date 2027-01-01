import { Vector3 } from 'three';
import type { ChunkContext } from '../../construction/ChunkContext';
import { addSpray } from '../../construction/elements/nature';
import { addPlatform } from '../../construction/elements/platforms';
import type { GardenGate } from '../../construction/props/estateProps';
import {
    addAvenueBench,
    addCrossingSign,
    addEstateLamp,
    addRoundaboutSign,
    type EstateLampExtra,
    layManhole,
} from '../../construction/props/estateStreetProps';
import { addAvenuePlane, addHedgeBlock } from '../../construction/props/estateTrees';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp2, polar } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { estateAxis, streetSections } from '../hillEstate';
import type { Archetype } from './archetype';
import {
    armsOf,
    drawDrape,
    drawGates,
    drawKind,
    kerb,
    layGutter,
    openOntoBuilding,
    paint,
    paintKerb,
    pavementEdges,
    road as sideRoad,
    streetFrame,
    wallAlong,
    wallShutSide,
    wallSpan,
} from './hillEstate';
import { type AxisFrame, axisFrame } from './recipes';

/**
 * The avenue of the estate on the hill (`hillEstate.ts`), one street in three: a promenade under two rows of planes, red
 * carpets of tile laid down the middle of it and a bench in every shade, a narrow road going by on either side. Where a side
 * street comes to it the promenade stops short, for a crossing, a roundabout or a round square.
 */

const { walls, pavements, roads, promenade: planted } = streetSections.avenue;
const [sideWall] = streetSections.street.walls;
const promenade: Vec2 = [...planted.across];

const layRaised = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2, material: MaterialKey): void => {
    const rect = frame.rect(along, across);
    context.keptClear.push(rect);
    addPlatform(context, rect, { height: kerb, material, sideMaterial: 'curb', railing: false });
};

const layTarmac = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const rect = frame.rect(along, across);
    context.keptClear.push(rect);
    context.placement.reserve(rect);
    context.mesh.level('estateAsphalt', rect, 0.014);
};

/** A carpet of red tiles from `along[0]` to `along[1]`, an arch pressed into either end of it. */
const layCarpet = (context: ChunkContext, frame: AxisFrame, along: Vec2): void => {
    const [from, to] = [7.2, 8.8];
    const at = (a: number, c: number): Vec3 => {
        const [x, z] = frame.point(a, c);
        return [x, kerb + 0.004, z];
    };
    context.mesh.quad(
        'archedPaving',
        [at(along[0], from), at(along[1], from), at(along[1], to), at(along[0], to)],
        [0, 1, 0],
        [
            [0, 0],
            [0, 1],
            [1, 1],
            [1, 0],
        ],
    );
};

/** A plane of the avenue in its square of bare earth. */
const plantPlane = (context: ChunkContext, position: Vec2): void => {
    context.mesh.level('forestFloor', rectAround(position, 0.55), kerb + 0.006);
    addAvenuePlane(context, { position, turns: 0, elevation: kerb }, context.random.range(7.4, 8.8));
};

/** The leaves the planes let go of in the heat, blown into the gutters and under the benches, and nobody to sweep them. */
const strewLeaves = (context: ChunkContext, frame: AxisFrame): void => {
    const { worldSeed, coordinates } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'plane leaves'));
    const up = new Vector3(0, 1, 0);
    for (let drift = 0; drift < 22; drift++) {
        const road = roads[drift % 2];
        const [across, height] = random.chance(0.6)
            ? [random.chance(0.5) ? road[0] + random.range(0.1, 0.3) : road[1] - random.range(0.1, 0.3), 0.024]
            : [random.range(promenade[0] + 0.3, promenade[1] - 0.3), kerb + 0.008];
        const [x, z] = frame.point(random.range(0.3, context.size - 0.3), across);
        const facing = new Vector3(random.range(-0.05, 0.05), 1, random.range(-0.05, 0.05)).normalize();
        addSpray(context, 'leafAutumn', new Vector3(x, height, z), {
            facing,
            lit: up,
            half: random.range(0.14, 0.26),
            turn: random.range(0, Math.PI * 2),
        });
    }
};

/** A gate from `start`, narrow enough that it folds back along its wall without reaching past the end of it. */
const foldedGate = (start: number): GardenGate => ({ span: [start, start + 1.2], isOpen: true, isFolded: true });

/** The garden wall and the pavement down each side of the avenue, `along` so much of it, with a gate open where asked. */
const wallAvenue = (
    context: ChunkContext,
    frame: AxisFrame,
    along: Vec2,
    gatesOf: () => readonly GardenGate[],
): void => {
    for (const side of [0, 1] as const) {
        const towards = side ? -1 : 1;
        const kind = drawKind(context);
        const gates = gatesOf().map((gate) => (gate.isOpen ? foldedGate(gate.span[0]) : gate));
        const isWhole = along[1] - along[0] === context.size;
        if (!isWhole || !openOntoBuilding(context, frame, towards, walls[side]))
            wallAlong(
                context,
                frame,
                { across: walls[side], along, towards },
                { kind, gates, ...(isWhole ? drawDrape(context, kind, gates) : {}) },
            );
        layRaised(context, frame, along, pavements[side], 'estatePaving');
        layTarmac(context, frame, along, roads[side]);
        layGutter(context, frame, along, roads[side][side ? 1 : 0], towards);
        layGutter(context, frame, along, roads[side][side ? 0 : 1], side ? 1 : -1);
    }
};

/** A stretch of the avenue: four planes over it, two benches in their shade, a lamp, and nobody taking the air. */
const planeAvenue: Archetype = {
    zone: 'backyards',
    label: 'Avenue of planes',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const frame = streetFrame(context);
        const whole: Vec2 = [0, size];
        wallAvenue(context, frame, whole, () => drawGates(context, -9));
        layRaised(context, frame, whole, promenade, 'ribbedPaving');
        for (let start = 0.8; start < size - 2; start += 4) layCarpet(context, frame, [start, start + 2.4]);
        for (const along of planted.along)
            for (const across of planted.rows) plantPlane(context, frame.point(along, across));
        const [bench, lamp] = random.chance(0.5) ? [0, 1] : [1, 0];
        const inward = (row: number) => (row ? -1 : 1);
        addAvenueBench(context, {
            position: frame.point(size / 2, planted.rows[bench]),
            turns: frame.facingAcross(inward(bench)),
            elevation: kerb,
        });
        addAvenueBench(context, {
            position: frame.point(size / 2 + 6.4, planted.rows[lamp]),
            turns: frame.facingAcross(inward(lamp)),
            elevation: kerb,
        });
        const extras: readonly EstateLampExtra[] = random.chance(0.5) ? ['bin'] : [];
        addEstateLamp(
            context,
            {
                position: frame.point(size / 2 - 0.6, lamp ? promenade[1] - 0.25 : promenade[0] + 0.25),
                turns: frame.facingAcross(inward(lamp)),
                elevation: kerb,
            },
            { height: 5.2, extras },
        );
        const side = random.pick([0, 1] as const);
        layManhole(context, frame.point(random.range(2, size - 2), middleOfSpan(roads[side])), 0.02);
        strewLeaves(context, frame);
        context.addSight(frame.point(size / 2, size / 2), 4, 'tender');
    },
};

/** The end of the promenade that comes from the start or the end of `frame`, stopping short at `reach` metres in. */
const endPromenade = (context: ChunkContext, frame: AxisFrame, end: 0 | 1, reach: number): void => {
    const { size } = context;
    const along: Vec2 = end ? [size - reach, size] : [0, reach];
    layRaised(context, frame, along, promenade, 'ribbedPaving');
    const tip = end ? along[0] : along[1];
    const [middle, half] = [size / 2, (promenade[1] - promenade[0]) / 2];
    const { x0, z0, x1, z1 } = frame.rect(end ? [tip - 0.004, tip + 0.13] : [tip - 0.13, tip + 0.004], [
        middle - half,
        middle + half,
    ]);
    context.mesh.box('kerbYellow', [x0, 0.03, z0], [x1, kerb + 0.004, z1], ['bottom']);
    for (const across of planted.rows)
        addHedgeBlock(
            context,
            {
                position: frame.point(end ? size - 0.75 : 0.75, across),
                turns: frame.axis === 'x' ? 0 : 1,
                elevation: kerb,
            },
            [1.1, 0.9, 0.85],
        );
};

/** Bars across both roads of the avenue where it comes in from the start or the end of `frame`. */
const paintAvenueArm = (context: ChunkContext, frame: AxisFrame, end: 0 | 1): void => {
    const { mesh, size } = context;
    const bars: Vec2 = end ? [size - 2, size - 0.4] : [0.4, 2];
    for (const [from, to] of roads)
        for (let across = from + 0.38; across + 0.42 < to; across += 0.74)
            mesh.level('roadPaint', frame.rect(bars, [across, across + 0.42]), paint);
};

/** Whether the avenue, or a side street off it, leaves a crossing by the start or the end of `frame`, and by either side across it. */
const waysOf = (context: ChunkContext, frame: AxisFrame): { ends: [boolean, boolean]; across: [boolean, boolean] } => {
    const arms = armsOf(context);
    const [near, far] = frame.acrossSides;
    return {
        ends: [arms.includes(frame.startSide), arms.includes(frame.endSide)],
        across: [arms.includes(near), arms.includes(far)],
    };
};

/** From where to where across the avenue a crossing reaches: on down each side street there is, and else to what bounds it. */
const reachAcross = (context: ChunkContext, frame: AxisFrame, [near, far]: Vec2): Vec2 => {
    const { across } = waysOf(context, frame);
    return [across[0] ? 0 : near, across[1] ? context.size : far];
};

/** The pavement round one corner of a crossing, by whether it is the far one along the avenue and across it, and its lamp. */
const turnCorner = (context: ChunkContext, frame: AxisFrame, [end, side]: Vec2, isBarred: boolean): void => {
    const { size } = context;
    const [near, far] = pavementEdges;
    const { ends } = waysOf(context, frame);
    const [from, to] = reachAcross(context, frame, [pavements[0][0], pavements[1][1]]);
    if (ends[end]) {
        layRaised(
            context,
            frame,
            end ? [sideRoad[1], far] : [near, sideRoad[0]],
            side ? [pavements[1][0], to] : [from, pavements[0][1]],
            'estatePaving',
        );
        paintKerb(
            context,
            frame,
            end ? [far, size - 1.6] : [1.6, near],
            side ? roads[1][1] : roads[0][0],
            side ? -1 : 1,
        );
    }
    addEstateLamp(
        context,
        {
            position: frame.point(end ? sideRoad[1] + 0.35 : sideRoad[0] - 0.35, side ? 13.4 : 2.6),
            turns: frame.facingAlong(end ? -1 : 1),
            elevation: kerb,
        },
        { height: 5.6, extras: isBarred ? ['noEntry'] : [] },
    );
};

/** What a crossing on the avenue shows where that, or a side street, goes no further: a garden wall, and the pavement along it. */
const shutWays = (context: ChunkContext, frame: AxisFrame): void => {
    const { size } = context;
    const { ends, across } = waysOf(context, frame);
    const side = axisFrame(frame.axis === 'x' ? 'z' : 'x');
    for (const end of [0, 1] as const) {
        if (ends[end]) continue;

        wallShutSide(context, end ? frame.endSide : frame.startSide, wallSpan(context, side, walls[0]), sideWall);
        const along: Vec2 = end ? [sideRoad[1], pavementEdges[1]] : [pavementEdges[0], sideRoad[0]];
        const reach = reachAcross(context, frame, [pavements[0][0], pavements[1][1]]);
        layRaised(context, frame, along, reach, 'estatePaving');
    }
    for (const far of [0, 1] as const) {
        if (across[far]) continue;

        const inset = far ? size - walls[1] : walls[0];
        wallShutSide(context, frame.acrossSides[far], wallSpan(context, frame, sideWall), inset);
        layRaised(context, frame, sideRoad, pavements[far], 'estatePaving');
    }
};

/** The four corners of a crossing on the avenue: a garden behind its wall, its gate open, and the pavement before that. */
const turnCorners = (context: ChunkContext, frame: AxisFrame): void => {
    const { size, random } = context;
    const [near, far] = [pavementEdges[0], pavementEdges[1]];
    const isEntered = random.chance(0.5);
    const { ends, across } = waysOf(context, frame);
    for (const [index, along] of (
        [
            [0, near],
            [far, size],
        ] as Vec2[]
    ).entries()) {
        if (ends[index]) wallAvenue(context, frame, along, () => [foldedGate(along[0] + 1.35)]);
        for (const side of [0, 1] as const)
            turnCorner(context, frame, [index, side], side === index && isEntered && across[side]);
    }
    shutWays(context, frame);
};

/** The tarmac of the middle of a crossing on the avenue, from side street to side street, and between the ends `reach` in. */
const openMiddle = (context: ChunkContext, frame: AxisFrame, reach: number): void => {
    const { size } = context;
    const { ends } = waysOf(context, frame);
    const whole: Vec2 = [roads[0][0], roads[1][1]];
    layTarmac(context, frame, sideRoad, reachAcross(context, frame, whole));
    if (ends[0]) layTarmac(context, frame, [pavementEdges[0], sideRoad[0]], whole);
    if (ends[1]) layTarmac(context, frame, [sideRoad[1], pavementEdges[1]], whole);
    if (reach >= pavementEdges[0]) return;

    if (ends[0]) layTarmac(context, frame, [reach, pavementEdges[0]], promenade);
    if (ends[1]) layTarmac(context, frame, [pavementEdges[1], size - reach], promenade);
};

/** A side street going over the avenue: the promenade stops for it with a yellow kerb and a hedge cut square, and goes on beyond. */
const avenueCrossing: Archetype = {
    zone: 'backyards',
    label: 'Crossing on the avenue',
    weight: 1.2,
    build: (context) => {
        const { mesh, size } = context;
        const frame = axisFrame(estateAxis(context.info.worldSeed));
        const reach = pavementEdges[0];
        const { ends } = waysOf(context, frame);
        turnCorners(context, frame);
        openMiddle(context, frame, reach);
        for (const end of [0, 1] as const) {
            if (!ends[end]) continue;

            endPromenade(context, frame, end, reach);
            paintAvenueArm(context, frame, end);
            addCrossingSign(context, {
                position: frame.point(end ? size - reach + 0.4 : reach - 0.4, end ? 10.3 : 5.7),
                turns: frame.facingAlong(end ? 1 : -1),
                elevation: kerb,
            });
        }
        // Over the side street from the one end of the promenade to the other.
        for (let along = sideRoad[0] + 0.3; ends[0] && ends[1] && along + 0.5 < sideRoad[1]; along += 0.94)
            mesh.level('roadPaint', frame.rect([along, along + 0.5], [7, 9]), paint);
        context.addSight([size / 2, size / 2], 3, 'sombre');
    },
};

/** An island in the middle of the crossing, `radius` round, that can be walked onto. */
const raiseIsland = (context: ChunkContext, radius: number, material: MaterialKey, rim: MaterialKey): void => {
    const { mesh, size } = context;
    const middle: Vec2 = [size / 2, size / 2];
    const sides = 28;
    mesh.disc(material, middle, [0, radius - 0.16], kerb);
    mesh.disc(rim, middle, [radius - 0.16, radius], kerb);
    mesh.ring(rim, middle, radius, [0, kerb], 'outward');
    context.addFloorPolygon(
        Array.from({ length: sides }, (_, side): Vec3 => {
            const angle = (side / sides) * Math.PI * 2;
            return [middle[0] + Math.cos(angle) * radius, kerb, middle[1] + Math.sin(angle) * radius];
        }),
    );
    context.keptClear.push(rectAround(middle, radius));
};

/** How far in the promenade comes where there is something round in the middle of a crossing. */
const roundReach = 2.1;

/** The crossing of two avenues made ready for something round in its middle: its corners, its floor and the ends of the promenade. */
const roundCrossing = (context: ChunkContext): AxisFrame => {
    const frame = axisFrame(estateAxis(context.info.worldSeed));
    turnCorners(context, frame);
    openMiddle(context, frame, roundReach);
    const { ends } = waysOf(context, frame);
    for (const end of [0, 1] as const) if (ends[end]) endPromenade(context, frame, end, roundReach);
    return frame;
};

/** A roundabout on the avenue: an island of mown grass with one plane on it, a sign to every way in, and nothing going round. */
const estateRoundabout: Archetype = {
    zone: 'backyards',
    label: 'Roundabout',
    weight: 1,
    build: (context) => {
        const { size } = context;
        const frame = roundCrossing(context);
        const radius = 2.9;
        raiseIsland(context, radius, 'showLawn', 'kerbYellow');
        const middle: Vec2 = [size / 2, size / 2];
        addAvenuePlane(context, { position: middle, turns: 0, elevation: kerb }, 8.6);
        for (const sign of [1, -1] as const) {
            const out = radius - 0.55;
            addRoundaboutSign(context, {
                position: frame.point(middle[0] + sign * out, middle[1]),
                turns: frame.facingAlong(sign),
                elevation: kerb,
            });
            addRoundaboutSign(context, {
                position: frame.point(middle[0], middle[1] + sign * out),
                turns: frame.facingAcross(sign),
                elevation: kerb,
            });
        }
        context.addSight(middle, 4, 'sombre');
    },
};

/** A rail round a quarter of the round square, centred on `angle`: two bars on short posts. */
const railQuarter = (context: ChunkContext, radius: number, angle: number): void => {
    const [spans, reach] = [4, 0.62];
    const middle = context.size / 2;
    for (let span = 0; span < spans; span++) {
        const [from, to] = [span, span + 1].map((step) => angle + ((step / spans) * 2 - 1) * reach);
        const [a, b] = [from, to].map((turn): Vec2 => polar([middle, middle], turn, radius));
        for (const y of [0.45, 0.85])
            context.mesh.tube('metalPaint', [a[0], kerb + y, a[1]], [b[0], kerb + y, b[1]], 0.022, 6);
        for (const [x, z] of span === spans - 1 ? [a, b] : [a])
            context.mesh.tube('metalPaint', [x, kerb, z], [x, kerb + 0.87, z], 0.026, 6);
        for (const t of [0, 0.25, 0.5, 0.75, 1]) context.addCircleCollider(lerp2(a, b, t), 0.1, { top: 0.95 });
    }
};

/** The round square: a floor of tiles inside a rim of brick and a rail, a great plane in the middle, and two benches that face it. */
const roundSquare: Archetype = {
    zone: 'backyards',
    label: 'Round square',
    weight: 1,
    build: (context) => {
        const { size } = context;
        const frame = roundCrossing(context);
        const radius = 3.6;
        raiseIsland(context, radius, 'estatePaving', 'estateBrick');
        for (const quarter of [0, 1, 2, 3]) railQuarter(context, radius - 0.22, Math.PI / 4 + (quarter * Math.PI) / 2);
        const middle: Vec2 = [size / 2, size / 2];
        context.mesh.disc('forestFloor', middle, [0, 0.75], kerb + 0.005);
        addAvenuePlane(context, { position: middle, turns: 0, elevation: kerb }, 8.8);
        for (const sign of [1, -1] as const)
            addAvenueBench(context, {
                position: frame.point(middle[0] + sign * 1.7, middle[1] + sign * 1.7),
                turns: 0,
                elevation: kerb,
                pose: { yaw: Math.atan2(-frame.point(sign, sign)[0], -frame.point(sign, sign)[1]) },
            });
        context.addSight(middle, 5, 'tender');
    },
};

export const estateAvenueArchetypes = {
    planeAvenue,
    avenueCrossing,
    estateRoundabout,
    roundSquare,
} satisfies Record<string, Archetype>;

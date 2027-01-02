import type { ChunkContext } from '../../construction/ChunkContext';
import { ceilingFixture } from '../../construction/elements/lighting';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { rememberedField, type WayField } from '../../construction/elements/sweep';
import { buildTunnel, type Tunnel, type TunnelOptions } from '../../construction/elements/tunnel';
import { addHoop, runAlong } from '../../construction/elements/tunnelFittings';
import { tunnelSection } from '../../construction/elements/tunnelSections';
import { addLineCap, addLineFence, addPosterFrame } from '../../construction/props/metroProps';
import { addLightHoarding, addLineLamp } from '../../construction/props/modernMetroProps';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { isModernThrough, type MetroPlace, metroPlaceAt, walkDepth, walkSwing } from '../metroLines';
import { facingAlong } from '../seating';
import { type WearState, wearStateOf } from '../wear';
import type { ArchetypeId } from '.';
import type { Archetype } from './archetype';
import { isGivenUp, isModern, isMosaic, metroLamps, metroWearOf } from './metro';
import { passageHalf } from './metroLineKit';
import { sprayLining } from './metroWear';
import { type AxisFrame, alongHeading, alongIn, axisFrame, fixtureState } from './recipes';
import { add, flatSpots, keepWayClear, type Mouth, mouthsOf, spotsAlong, tubeField, unionOf } from './sweeps';

/**
 * The passages people changed trains by: one long tiled tube from a station to the next (`design/metroLines.ts`), swinging so slowly
 * aside that there is always a little more of it round the bend, and nobody coming the other way.
 */

/** Half how wide a passage is, and its section: upright to the shoulder under a round vault. */
const walkHalf = 1.75;
const walkSection = tunnelSection({ kind: 'vaulted', spring: 1.5, rise: 1.75 }, walkHalf);
/** By the sea the same passage is low and broad, under a flat arch. */
const seaSection = tunnelSection({ kind: 'vaulted', spring: 2.15, rise: 0.75 }, walkHalf);

/** The rooms one passage runs on through. */
const walkRooms: readonly ArchetypeId[] = ['metroWalk', 'metroSplit'];

/** What is at an end of the room: more of the passage, a way out, or a grille across it with the dark behind. */
type WalkEnd = { does: 'runs' } | { does: 'opens'; mouth: Mouth } | { does: 'shut' };

/** How a passage lies in a room. */
type Walk = {
    place: MetroPlace;
    frame: AxisFrame;
    ends: { start: WalkEnd; end: WalkEnd };
    /** The ways out of its sides. */
    doors: { mouth: Mouth; side: Side; along: number }[];
    /** Where its middle lies across the room, bent at an end to the way out there. */
    middleAt: (along: number) => number;
};

const acrossOf = ({ axis }: AxisFrame, [x, z]: Vec2): number => (axis === 'x' ? z : x);

/** How far in a grille stands from the end of a room it shuts, and how far in a bend to a way out begins. */
const grilleIn = 3.2;
const bendIn = 7;

const walkOf = (context: ChunkContext): Walk => {
    const { info, size } = context;
    const place = metroPlaceAt(info.worldSeed, info.coordinates);
    const frame = axisFrame(place.axis);
    const mouths = mouthsOf(context);
    const endAt = (side: Side): WalkEnd => {
        const { shape, neighbor } = info.edges[side];
        if (shape.kind === 'open' && walkRooms.includes(neighbor.archetype)) return { does: 'runs' };

        const mouth = mouths.find((each) => each.side === side);
        return mouth ? { does: 'opens', mouth } : { does: 'shut' };
    };
    const ends = { start: endAt(frame.startSide), end: endAt(frame.endSide) };
    const swung = (along: number) => size / 2 + walkSwing(info.worldSeed, place, along);
    const pulled = (end: WalkEnd, deep: number, middle: number) =>
        end.does === 'opens' ? lerp(acrossOf(frame, end.mouth.entry), middle, smoothstep(1.3, bendIn, deep)) : middle;
    return {
        place,
        frame,
        ends,
        doors: mouths
            .filter(({ side }) => frame.acrossSides.includes(side))
            .map((mouth) => ({
                mouth,
                side: mouth.side,
                along: clamp(alongIn(frame, mouth.entry), 2.2, size - 2.2),
            })),
        middleAt: (along) => pulled(ends.end, size - along, pulled(ends.start, along, swung(along))),
    };
};

/** The middle of a passage from `from` to `to`, in short steps. */
const lineAlong = ({ frame, middleAt }: Walk, from: number, to: number): Vec2[] => {
    const steps = Math.max(2, Math.ceil((to - from) / 0.6));
    return Array.from({ length: steps + 1 }, (_, step) => {
        const along = lerp(from, to, step / steps);
        return frame.point(along, middleAt(along));
    });
};

const evenTube = (points: readonly Vec2[], half: number): WayField =>
    tubeField(
        points,
        points.map(() => half),
    );

/** The short ways from the passage to the doors in its sides. */
const sideWays = ({ frame, middleAt, doors }: Walk): { field: WayField; spine: Vec2[] }[] =>
    doors.map(({ mouth, along }) => {
        const inside = add(mouth.entry, mouth.inward, 2);
        const spine = [add(mouth.entry, mouth.inward, -0.4), inside, frame.point(along, middleAt(along))];
        return { field: evenTube(spine, Math.min(passageHalf({ mouth }), walkHalf)), spine };
    });

/** What lines a room of a passage, and whether the clay shows through it. */
type Lining = { finish: TunnelOptions['finish']; isBare: boolean };

/**
 * Tile to a line over the shoulder, and plain above it. On the lines given up there is less of it the further in from the stations:
 * first it has come off the vault, then it stands only to the knee, and midway there is none, and the props hold up the clay.
 */
const liningOf = (context: ChunkContext, place: MetroPlace): Lining => {
    const { wallLower, wallUpper } = context.info.zone.materials;
    if (!isGivenUp(context)) return { finish: { lower: wallLower, upper: wallUpper, wainscot: 1.12 }, isBare: false };

    const depth = walkDepth(place);
    if (depth < 0.5) return { finish: { lower: wallLower, upper: 'streakedDark', wainscot: 1.9 }, isBare: false };
    if (depth < 0.9) return { finish: { lower: wallLower, upper: 'caveRock', wainscot: 0.62 }, isBare: true };
    return { finish: { lower: 'caveRock', upper: 'caveRock', wainscot: 0 }, isBare: true };
};

/** Lines the whole of the way, and keeps what `spines` run down clear to walk. */
const lineWalk = (context: ChunkContext, walk: Walk, fields: readonly WayField[], spines: Vec2[][]) => {
    const section = isMosaic(context) || isModern(context) ? seaSection : walkSection;
    const { finish, isBare } = liningOf(context, walk.place);
    if (isBare) context.finishIn({ floor: 'grimeConcrete' });
    context.raiseCeiling(section.crown + 0.5);
    context.fitsItsCeiling = true;
    const field = rememberedField(unionOf(fields, 0.5));
    const tunnel = buildTunnel(context, { field, section, finish, face: isBare ? 'caveRock' : finish.upper });
    if (!isBare) sprayLining(context, tunnel);
    keepWayClear(context, { field, spines });
    return { tunnel, field, isBare, crown: section.crown };
};

/** Lamps one behind another down the crown of the passage, a good many of them out where it was given up. */
const hangLamps = (context: ChunkContext, { roofOver }: Tunnel, field: WayField, spines: Vec2[][]): void => {
    const { random, size } = context;
    const odds = metroLamps(context);
    const fits = (at: Vec2) => at.every((value) => value > 0.9 && value < size - 0.9) && field(at) < -1;
    for (const { at, heading } of spotsAlong(spines, 3.2, fits).slice(0, 8)) {
        if (isModernThrough(context.info)) {
            // One line of light the length of the passage, in pieces that follow its bends.
            const roof = roofOver(at);
            addLineLamp(
                context,
                { position: at, turns: 0, pose: { yaw: Math.atan2(heading[0], heading[1]) + Math.PI / 2 } },
                { long: 3.1, height: roof - 0.1, roof, state: fixtureState(random, odds, context.blackoutAt(at)) },
            );
            continue;
        }
        context.underSoffit(roofOver(at), () =>
            context.mesh.withFrame({ position: at, turns: 0, pose: { yaw: Math.atan2(heading[0], heading[1]) } }, () =>
                ceilingFixture('tube')(context, [0, 0], 'z', fixtureState(random, odds, context.blackoutAt(at))),
            ),
        );
    }
};

/** The share of a modern passage's hoardings whose face is broken, by how far gone it is. */
const struckHoardings: Record<WearState, number> = { kept: 0, tired: 0, left: 0.25, wrecked: 0.7 };

/** Hoardings lit from behind with nothing on them, down the wall of a passage in a station built lately. */
const hangLightHoardings = (context: ChunkContext, tunnel: Tunnel, spacing: number): void => {
    const { worldSeed, coordinates } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'metro hoardings'));
    const struck = struckHoardings[wearStateOf(metroWearOf(context))];
    for (const { at, normal } of flatSpots(tunnel, 1.9, spacing).slice(0, 7))
        addLightHoarding(
            context,
            { position: add(at, normal, 0.11), ...facingAlong(normal), elevation: 0 },
            {
                width: 1.5,
                bottom: 1.14,
                tall: 0.86,
                lamps: fixtureState(random, metroLamps(context)),
                struck: random.chance(struck) ? random : undefined,
            },
        );
};

/** Hoardings one after another down a wall, all at one height. */
const hangPosters = (context: ChunkContext, tunnel: Tunnel, spacing: number): void => {
    for (const { at, normal } of flatSpots(tunnel, 1.3, spacing).slice(0, 7))
        addPosterFrame(
            context,
            { position: add(at, normal, 0.09), ...facingAlong(normal), elevation: 0 },
            { width: 1.15, bottom: 1.17, tall: 0.86 },
        );
};

/** What runs along the walls: a handrail where anyone still comes, and props of old timber where the clay shows. */
const fitWalk = (context: ChunkContext, tunnel: Tunnel, spines: Vec2[][], isBare: boolean): void => {
    if (!isBare) {
        runAlong(context, tunnel, { kind: 'rail', material: 'chrome', at: { height: 0.94 } });
        if (isModernThrough(context.info)) hangLightHoardings(context, tunnel, 4);
        else hangPosters(context, tunnel, 2.5);
        return;
    }
    runAlong(context, tunnel, { kind: 'cables', count: 3, at: { height: 2.1 }, sides: 'one' });
    for (const { at, heading } of spotsAlong(spines, 2.1, () => true))
        addHoop(
            context,
            tunnel,
            { at, heading, half: walkHalf },
            { kind: 'rib', material: 'plankOld', width: 0.16, drop: 0.14 },
        );
};

/** Shuts an end of the passage nobody comes in by: a grille right across, and the passage going on behind it unlit. */
const shutEnds = (context: ChunkContext, { frame, ends, middleAt }: Walk, crown: number): void => {
    const { size } = context;
    for (const [end, along, sign] of [
        [ends.start, 0, -1],
        [ends.end, size, 1],
    ] as const) {
        if (end.does !== 'shut') continue;

        const [a, b] = [frame.point(0, 0), frame.point(sign, 0)];
        const heading: Vec2 = [b[0] - a[0], b[1] - a[1]];
        const at = (deep: number): Vec2 => frame.point(along - sign * deep, middleAt(along - sign * deep));
        addLineFence(context, { at: at(grilleIn), heading }, { half: walkHalf + 0.2, crown });
        addLineCap(context, { at: at(0.3), heading }, { half: walkHalf + 0.2, crown });
    }
};

/** From where to where a passage is walked along the room: up to a grille, where one shuts it. */
const walkedOf = ({ ends }: Walk, size: number): Vec2 => [
    ends.start.does === 'shut' ? grilleIn + 0.5 : 0,
    ends.end.does === 'shut' ? size - grilleIn - 0.5 : size,
];

const buildWalk = (context: ChunkContext): void => {
    const { size } = context;
    const walk = walkOf(context);
    const sideways = sideWays(walk);
    const middle = lineAlong(walk, -1, size + 1);
    const walked = lineAlong(walk, ...walkedOf(walk, size));
    const spines = [walked, ...sideways.map(({ spine }) => spine)];
    const fields = [evenTube(middle, walkHalf), ...sideways.map(({ field }) => field)];
    const { tunnel, field, isBare, crown } = lineWalk(context, walk, fields, spines);
    hangLamps(context, tunnel, field, [walked]);
    fitWalk(context, tunnel, [walked], isBare);
    shutEnds(context, walk, crown);
};

/**
 * A stretch of a long passage, tiled all the way: lamps down its crown, hoardings with nothing on them, a handrail, and always a bend
 * before the end. Given up, its tiles thin out to bare clay and pit props the further it gets from any station.
 */
const metroWalk: Archetype = {
    zone: 'metro',
    label: 'Long passage',
    weight: 1,
    takesStairs: false,
    holdsOddities: false,
    winds: true,
    build: buildWalk,
};

/** The two ways round where a passage parts: half how wide each is, how far its middle lies aside, and where it runs straight. */
const parted = { half: 1.3, aside: 2.2, from: 4.4, to: 11.6, steps: 0.68, tread: 0.3 } as const;

/** Lays one way round: up a few steps and down again where `height` is over the floor, down and up where it is under. */
const layRound = (context: ChunkContext, frame: AxisFrame, across: number, height: number): void => {
    const { mesh, size, placement } = context;
    const { half, steps, tread } = parted;
    const { floor, wallLower } = context.info.zone.materials;
    const run = flightLength(steps, tread);
    const [from, to] = [size / 2 - run - 1.5, size / 2 + run + 1.5];
    const whole = frame.rect([from, to], [across - half, across + half]);
    const landing = frame.rect([from + run, to - run], [across - half, across + half]);
    if (height < 0) {
        context.floorHoles.push(whole);
        for (const edge of [across - half, across + half]) {
            const [a, b] = [frame.point(from, edge), frame.point(to, edge)];
            const towards = frame.point(0, edge < across ? 1 : -1);
            const origin = frame.point(0, 0);
            mesh.quad(
                wallLower,
                [
                    [a[0], height, a[1]],
                    [b[0], height, b[1]],
                    [b[0], 0, b[1]],
                    [a[0], 0, a[1]],
                ],
                [towards[0] - origin[0], 0, towards[1] - origin[1]],
            );
        }
        mesh.level(floor, landing, height);
    } else {
        mesh.box(floor, [landing.x0, 0, landing.z0], [landing.x1, height, landing.z1], ['bottom']);
        context.addBoxCollider(landing, { bottom: 0, top: height - 0.02 });
    }
    context.addFloorRegion(landing, height);
    placement.reserve(whole);
    const heading = alongHeading(frame);
    for (const [foot, direction] of [
        [from, heading],
        [to, heading + Math.PI],
    ] as const)
        addFlight(context, {
            start: frame.point(foot, across),
            heading: direction,
            width: half * 2,
            from: 0,
            to: height,
            tread,
            material: floor,
            sideMaterial: wallLower,
            support: { kind: 'solid', base: Math.min(0, height) },
            left: false,
            right: false,
        });
};

/**
 * Where a passage parts round a pier of tile and comes together again past it: one way goes up a few steps and down, the other down a
 * few and up, and neither says which was the right one. With a door in its side there is no room for two, and it is one passage.
 */
const metroSplit: Archetype = {
    zone: 'metro',
    label: 'Passage in two',
    weight: 1,
    takesStairs: false,
    holdsOddities: false,
    winds: true,
    build: (context) => {
        const { random, size } = context;
        const walk = walkOf(context);
        const { frame, ends, middleAt } = walk;
        if (walk.doors.length || ends.start.does === 'shut' || ends.end.does === 'shut') {
            buildWalk(context);
            return;
        }
        const { half, aside, from, to, steps } = parted;
        const middle = clamp(middleAt(size / 2), 4.6, size - 4.6);
        const rounds = [-1, 1].map((hand) => {
            const across = middle + hand * aside;
            return {
                across,
                spine: [frame.point(1.6, middleAt(1.6)), frame.point(from, across), frame.point(to, across)].concat([
                    frame.point(size - 1.6, middleAt(size - 1.6)),
                ]),
            };
        });
        const before = lineAlong(walk, -1, 1.8);
        const after = lineAlong(walk, size - 1.8, size + 1);
        const spines = [before, after, ...rounds.map(({ spine }) => spine)];
        const fields = [
            evenTube(before, walkHalf),
            evenTube(after, walkHalf),
            ...rounds.map(({ spine }) => evenTube(spine, half)),
        ];
        const { tunnel, field, isBare } = lineWalk(context, walk, fields, spines);
        const up = random.pick([0, 1]);
        rounds.forEach(({ across }, index) => layRound(context, frame, across, index === up ? steps : -steps));
        hangLamps(
            context,
            tunnel,
            field,
            rounds.map(({ spine }) => spine),
        );
        if (isBare) fitWalk(context, tunnel, [before, after], true);
        context.addSight(frame.point(from - 0.6, middle), 1, 'sombre');
    },
};

export const metroWalkArchetypes = { metroWalk, metroSplit } satisfies Record<string, Archetype>;

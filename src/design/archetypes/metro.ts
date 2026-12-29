import type { ChunkContext } from '../../construction/ChunkContext';
import { addHangingRoot } from '../../construction/elements/hangingGrowth';
import { addBulb } from '../../construction/elements/lighting';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { rememberedField, type WayField } from '../../construction/elements/sweep';
import { buildTunnel, type Tunnel } from '../../construction/elements/tunnel';
import { runAlong, spotsOnLining } from '../../construction/elements/tunnelFittings';
import { type SectionShape, tunnelSection } from '../../construction/elements/tunnelSections';
import { addFirePit } from '../../construction/props/hellProps';
import {
    addBufferStop,
    addEscapeLamp,
    addFloodgate,
    addPlatformLamp,
    addPosterFrame,
    addSandbagWall,
    addShardBench,
    addShelterBunk,
    addStationSign,
    addTrack,
} from '../../construction/props/metroProps';
import { addMossPatch } from '../../construction/props/rockProps';
import { addMattress } from '../../construction/props/sculptureProps';
import { addBench } from '../../construction/props/spaProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { type MetroPlace, metroLineConfig, metroPlaceAt, metroSwing } from '../metroLines';
import type { Archetype } from './archetype';
import { type AxisFrame, alongHeading, alongIn, axisFrame, fixtureState, footprintOf } from './recipes';
import { add, keepWayClear, type Mouth, mouthsOf, slabField, tubeField, unionOf } from './sweeps';

/** The line of the metro that runs through a chunk: its frame along the tunnel, and where its middle lies across it. */
type Line = { place: MetroPlace; frame: AxisFrame; middleAt: (along: number) => number };

const lineOf = ({ info: { worldSeed, coordinates }, size }: ChunkContext): Line => {
    const place = metroPlaceAt(worldSeed, coordinates);
    return {
        place,
        frame: axisFrame(place.axis),
        middleAt: (along) => size / 2 + metroSwing(worldSeed, place, along),
    };
};

/** Whether a room of the metro lies on lines that were given up and lived in. */
export const isGivenUp = ({ info }: Pick<ChunkContext, 'info'>): boolean =>
    info.record.finish === metroLineConfig.finishes.dark;

/** Whether a room of the metro is of the city by the sea, in white tile, concrete and broken mosaic. */
export const isMosaic = ({ info }: Pick<ChunkContext, 'info'>): boolean =>
    info.record.finish === metroLineConfig.finishes.mosaic;

/** The iron a tunnel is lined with: rusted where nobody has painted it for as long as anyone lived there. */
export const metroIronOf = (context: ChunkContext): MaterialKey => (isGivenUp(context) ? 'metroIronRust' : 'metroIron');

/** How the lamps of a room fare: most of them out on the lines given up. */
export const metroLamps = (context: ChunkContext): { flickering: number; dead: number } =>
    isGivenUp(context) ? { flickering: 0.2, dead: 0.62 } : { flickering: 0.08, dead: 0.16 };

/** A way out of the side of a line, or out of its end by a door: how far along the line it leaves. */
type WayOut = { mouth: Mouth; along: number; side: Side; isAcross: boolean };

/** How near its own end a line stops where nothing runs on past it, in metres. */
const lineEnds = 4.6;

/** Every opening of the room but the ones the line itself runs on through. */
const waysOut = (context: ChunkContext, { frame }: Line): WayOut[] =>
    mouthsOf(context).flatMap((mouth) => {
        const isAcross = frame.acrossSides.includes(mouth.side);
        if (!isAcross && context.info.edges[mouth.side].shape.kind === 'open') return [];

        const along = isAcross
            ? clamp(alongIn(frame, mouth.entry), 2, context.size - 2)
            : mouth.side === frame.startSide
              ? lineEnds
              : context.size - lineEnds;
        return [{ mouth, along, side: mouth.side, isAcross }];
    });

const runsOnAt = ({ info }: ChunkContext, side: Side): boolean => info.edges[side].shape.kind === 'open';

/** A passage from the line to one way out, as wide as its door and no wider than a wagon. */
const passageTo = ({ frame, middleAt }: Line, { mouth, along }: WayOut): { field: WayField; spine: Vec2[] } => {
    const half = clamp(mouth.half, 1.2, 1.9);
    const spine = [
        add(mouth.entry, mouth.inward, -0.4),
        add(mouth.entry, mouth.inward, 2),
        frame.point(along, middleAt(along)),
    ];
    return { field: tubeField(spine, [half, half, half]), spine };
};

/** A tunnel's section: bored round through clay and ringed in iron, or an arch of concrete where the city is by the sea. */
const tunnelShapes = {
    bored: { kind: 'metro', floor: 0.5 },
    arched: { kind: 'vaulted', spring: 1.7, rise: 2.2 },
} as const satisfies Record<string, SectionShape>;
const tunnelHalf = 2.55;

/** The odds that a room of a tunnel has a floodgate over the line. */
const floodgateOdds = 0.07;

/** The middle of the line every so often, from where it comes into the room to where it leaves it or stops. */
const spineOf = (context: ChunkContext, { frame, middleAt }: Line): Vec2[] => {
    const { size } = context;
    const from = runsOnAt(context, frame.startSide) ? -1 : lineEnds;
    const to = runsOnAt(context, frame.endSide) ? size + 1 : size - lineEnds;
    const steps = Math.ceil((to - from) / 0.8);
    return Array.from({ length: steps + 1 }, (_, step) => {
        const along = from + ((to - from) * step) / steps;
        return frame.point(along, middleAt(along));
    });
};

/** The track down the middle of `spine`, as much of it as lies in the room, and a stop at any end where it runs no further. */
const layTrack = (context: ChunkContext, line: Line): void => {
    const { size } = context;
    const { frame, middleAt } = line;
    const [from, to] = [frame.startSide, frame.endSide].map((side) => runsOnAt(context, side));
    const ends: Vec2 = [from ? 0 : lineEnds - 0.6, to ? size : size - lineEnds + 0.6];
    const steps = 10;
    const points = Array.from({ length: steps + 1 }, (_, step) => {
        const along = ends[0] + ((ends[1] - ends[0]) * step) / steps;
        return frame.point(along, middleAt(along));
    });
    addTrack(context, points);
    const doors = waysOut(context, line).map(({ side }) => side);
    for (const [side, runsOn, along, facing] of [
        [frame.startSide, from, ends[0], 1],
        [frame.endSide, to, ends[1], -1],
    ] as const)
        if (!runsOn && !doors.includes(side))
            addBufferStop(context, { position: frame.point(along, middleAt(along)), turns: frame.facingAlong(facing) });
};

/** Hangs a green lamp on the wall of the line beside each door out of it, to be seen from along the tunnel. */
const markWaysOut = (context: ChunkContext, line: Line, ways: readonly WayOut[], reach: number): void => {
    const { frame, middleAt } = line;
    for (const { side, along, isAcross, mouth } of ways) {
        if (!isAcross) continue;

        const towards = side === frame.acrossSides[1] ? 1 : -1;
        const aside = clamp(mouth.half, 1.2, 1.9) + 0.55;
        const at = along + aside < context.size - 0.6 ? along + aside : along - aside;
        addEscapeLamp(context, {
            position: frame.point(at, middleAt(at) + towards * reach),
            turns: frame.facingAcross(towards === 1 ? -1 : 1),
        });
    }
};

/** Now and then a gate against the river hangs over the line, never where a door out of its side would be behind it. */
const hangFloodgate = (
    context: ChunkContext,
    { frame, middleAt }: Line,
    ways: readonly WayOut[],
    crown: number,
): void => {
    const { info, size } = context;
    const { x, z } = info.coordinates;
    if (hashUnit(info.worldSeed, 'floodgate', x, z) >= floodgateOdds) return;

    const along = [size / 2, 5.4, size - 5.4].find((spot) => ways.every((way) => Math.abs(way.along - spot) > 2.6));
    if (along === undefined) return;

    const position = frame.point(along, middleAt(along));
    addFloodgate(context, { position, turns: frame.axis === 'x' ? 1 : 0 }, { half: tunnelHalf, crown });
};

/** What somebody has left in a tunnel that was lived in, at one side of the track. */
type Leaving = (context: ChunkContext, line: Line, tunnel: Tunnel) => void;

/** A spot `aside` metres off the middle of the line, `along` it, turned to face across it. */
const besideLine = ({ frame, middleAt }: Line, along: number, aside: number): PropPlacement => ({
    position: frame.point(along, middleAt(along) + aside),
    turns: frame.facingAcross(aside > 0 ? -1 : 1),
});

const leavings = {
    /** Two walls of sandbags, one from either side, so that nobody could come straight down the line. */
    barricade: (context, line) => {
        const { random, placement } = context;
        const hand = random.pick([1, -1] as const);
        const middle = random.range(5.5, 10.5);
        for (const [along, side] of [
            [middle - 1.1, hand],
            [middle + 1.1, -hand],
        ] as const) {
            const wall = besideLine(line, along, side * 1.45);
            const across: PropPlacement = { ...wall, turns: line.frame.facingAlong(1) };
            if (!placement.claim(footprintOf(across, [1.35, 0.5]))) continue;

            addSandbagWall(context, across, 1.5);
        }
        const lamp = line.frame.point(middle + 2, line.middleAt(middle + 2) + hand * 1.9);
        addBulb(context, [lamp[0], 1.5, lamp[1]], { candela: 9 });
    },
    /** A fire that is still going, a mattress on either side of it, and nobody. */
    camp: (context, line) => {
        const { random, placement } = context;
        const hand = random.pick([1, -1] as const);
        const middle = random.range(6, 10);
        const fire = besideLine(line, middle, hand * 1.35);
        if (placement.claim(rectAround(fire.position, 0.5))) {
            addFirePit(context, fire, 0.38, true);
            context.addSight(fire.position, 1.2, 'sombre');
        }
        for (const along of [middle - 2.1, middle + 2.1]) {
            const bed: PropPlacement = { ...besideLine(line, along, hand * 1.35), turns: line.frame.facingAcross(1) };
            if (placement.claim(footprintOf(bed, [1.8, 0.8]))) addMattress(context, bed);
        }
    },
    /** Roots that have found the joints of the rings, and what grows by its own light where they drip. */
    roots: (context, line, tunnel) => {
        const { random } = context;
        for (let root = random.integer(5, 9); root > 0; root--) {
            const along = random.range(1.5, context.size - 1.5);
            const [x, z] = line.frame.point(along, line.middleAt(along) + random.range(-1.3, 1.3));
            const roof = tunnel.roofOver([x, z]);
            addHangingRoot(context, [x, roof, z], random.range(0.5, Math.min(1.7, roof - 2)));
        }
        const spots = spotsOnLining(tunnel, { height: 0.7 }, 2.2, 0);
        for (const spot of random.shuffle(spots).slice(0, 4)) {
            const along = alongIn(line.frame, [spot[0], spot[2]]);
            const [mx, mz] = line.frame.point(along, line.middleAt(along));
            const reach = Math.hypot(mx - spot[0], mz - spot[2]) || 1;
            addMossPatch(context, spot, [(mx - spot[0]) / reach, 0, (mz - spot[2]) / reach], random.range(0.25, 0.5));
        }
    },
    nothing: () => {},
} satisfies Record<string, Leaving>;

/**
 * A tunnel of iron rings with one line of track down it, swinging slowly aside so that nobody sees to the next station.
 * Cables run along both its walls, a lamp stands here and there, and a green one wherever there is a door.
 */
const metroTunnel: Archetype = {
    zone: 'metro',
    label: 'Running tunnel',
    weight: 5,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const isArched = isMosaic(context);
        const lining = isArched ? 'panelConcrete' : metroIronOf(context);
        const face = context.info.zone.materials.wallUpper;
        const line = lineOf(context);
        const ways = waysOut(context, line);
        const section = tunnelSection(tunnelShapes[isArched ? 'arched' : 'bored'], tunnelHalf);
        context.finishIn({ floor: 'grimeConcrete' });
        context.raiseCeiling(section.crown + 0.5);
        context.fitsItsCeiling = true;
        const spine = spineOf(context, line);
        const passages = ways.map((way) => passageTo(line, way));
        const field = rememberedField(
            unionOf(
                [
                    tubeField(
                        spine,
                        spine.map(() => tunnelHalf),
                    ),
                    ...passages.map((passage) => passage.field),
                ],
                0.5,
            ),
        );
        const tunnel = buildTunnel(context, {
            field,
            section,
            finish: { lower: lining, upper: lining, wainscot: 0 },
            face,
        });
        keepWayClear(context, { field, spines: [spine, ...passages.map((passage) => passage.spine)] });
        layTrack(context, line);
        for (const run of [
            { kind: 'cables', count: 5, at: { height: 2.35 }, sides: 'both' },
            { kind: 'cables', count: 3, at: { height: 2.05 }, sides: 'both' },
            { kind: 'pipe', material: 'metalRust', radius: 0.06, at: { height: 0.62 }, sides: 'one' },
        ] as const)
            runAlong(context, tunnel, run);
        const lamps = spotsOnLining(tunnel, { height: 2.75 }, 6.4, 0.14).filter((_, index) => index % 2 === 0);
        for (const at of lamps.slice(0, 4))
            addBulb(context, at, {
                candela: 13,
                state: fixtureState(random, metroLamps(context), context.blackoutAt([at[0], at[2]])),
            });
        markWaysOut(context, line, ways, 2.05);
        hangFloodgate(context, line, ways, section.crown);
        if (isGivenUp(context))
            leavings[random.weighted({ nothing: 3.4, barricade: 1.6, camp: 1.4, roots: 2 })](context, line, tunnel);
    },
};

/** A platform's height over the track, its nearer edge from the middle of the track, and what its steps take. */
const platform = { height: 0.9, edge: 1.55, clear: 2.4, tread: 0.3 } as const;
const stepsRun = flightLength(platform.height, platform.tread);

/**
 * The kinds of station: a round tube with one platform beside the track, a wide vault over a track between two, and, in the city by
 * the sea, a low broad `hall` over the same with a row of columns down each.
 * `half` is half the tube, `off` how far its middle stands from the track's, towards the platform, and `signsOff` how far off the
 * wall's foot what hangs on it stands, clear of the curve.
 */
const stations = {
    tube: {
        half: 4.5,
        off: platform.edge,
        shape: { kind: 'metro', floor: 0.38 },
        signsOff: { sign: 0.36, hoarding: 0.28 },
    },
    vault: {
        half: 6.7,
        off: 0,
        shape: { kind: 'vaulted', spring: 1.5, rise: 4.6 },
        signsOff: { sign: 0.56, hoarding: 0.48 },
    },
    hall: {
        half: 6.7,
        off: 0,
        shape: { kind: 'vaulted', spring: 3.3, rise: 1 },
        signsOff: { sign: 0.2, hoarding: 0.16 },
    },
} as const satisfies Record<
    string,
    { half: number; off: number; shape: SectionShape; signsOff: { sign: number; hoarding: number } }
>;

/** A length of platform, and which of its ends go down in steps. */
type Stretch = { from: number; to: number; steps: { from: boolean; to: boolean } };

/** The lengths a platform is cut into by the ways out of the wall behind it, each way walked through on the level. */
const stretchesOf = (whole: Stretch, cuts: readonly Vec2[]): Stretch[] => {
    const stretches: Stretch[] = [];
    let { from } = whole;
    let isStepped = whole.steps.from;
    for (const [start, end] of [...cuts].sort((a, b) => a[0] - b[0])) {
        if (start > from) stretches.push({ from, to: start, steps: { from: isStepped, to: true } });
        from = Math.max(from, end);
        isStepped = true;
    }
    stretches.push({ from, to: whole.to, steps: { from: isStepped, to: whole.steps.to } });
    return stretches
        .map(({ from: a, to: b, steps }) => ({
            from: a + (steps.from ? stepsRun : 0),
            to: b - (steps.to ? stepsRun : 0),
            steps,
        }))
        .filter(({ from: a, to: b }) => b - a > 1.4);
};

/** Lays one length of a platform across `reach`, with its steps, and a white line and a worn yellow one along its edge. */
const layStretch = (context: ChunkContext, frame: AxisFrame, { from, to, steps }: Stretch, [near, far]: Vec2): void => {
    const { mesh, placement } = context;
    const { height, tread } = platform;
    const paving = isMosaic(context) ? 'schoolTerrazzo' : 'metroPaving';
    const rect = frame.rect([from, to], [Math.min(near, far), Math.max(near, far)]);
    mesh.box('grimeConcrete', [rect.x0, 0, rect.z0], [rect.x1, height - 0.06, rect.z1], ['top', 'bottom']);
    mesh.box(paving, [rect.x0, height - 0.06, rect.z0], [rect.x1, height, rect.z1], ['bottom']);
    const inward = far > near ? 1 : -1;
    for (const [material, a, b] of [
        ['platformEdge', 0, 0.16],
        ['paintYellow', 0.62, 0.7],
    ] as const) {
        const stripe = frame.rect([from, to], [near + inward * a, near + inward * b]);
        mesh.level(material, stripe, height + 0.004);
    }
    context.addFloorRegion(rect, height);
    context.addBoxCollider(rect, { bottom: 0, top: height - 0.02 });
    placement.reserve(rect);
    const heading = alongHeading(frame);
    const width = Math.abs(far - near);
    for (const [isStepped, foot, direction] of [
        [steps.from, from - stepsRun, heading],
        [steps.to, to + stepsRun, heading + Math.PI],
    ] as const) {
        if (!isStepped) continue;

        addFlight(context, {
            start: frame.point(foot, (near + far) / 2),
            heading: direction,
            width,
            from: 0,
            to: height,
            tread,
            material: paving,
            sideMaterial: 'grimeConcrete',
            support: { kind: 'solid', base: 0 },
            left: false,
            right: false,
        });
    }
};

/** What a station's enamel and hoardings are, one paint all along its floor. */
const stationPaintOf = (context: ChunkContext): MaterialKey => {
    if (isMosaic(context)) return 'paintBlue';
    return context.info.record.finish === metroLineConfig.finishes.green ? 'paintGreen' : 'paintRed';
};

/** The columns down the middle of a length of platform in the hall of a station by the sea, in broken mosaic to over a head. */
const standColumns = (
    context: ChunkContext,
    frame: AxisFrame,
    { from, to }: Stretch,
    { across, roof }: { across: number; roof: (at: Vec2) => number },
): void => {
    const { mesh } = context;
    const { height } = platform;
    for (const along of [4, 8, 12]) {
        if (along < from + 0.9 || along > to - 0.9) continue;

        const at = frame.point(along, across);
        mesh.cylinder('metroShards', at, 0.3, [height, height + 2.1], { segments: 18 });
        mesh.cylinder('brass', at, 0.315, [height + 2.1, height + 2.15], { segments: 18 });
        mesh.cylinder('panelConcrete', at, 0.28, [height + 2.15, roof(at) + 0.05], { segments: 18 });
        context.addCircleCollider(at, 0.32);
    }
};

/** Benches, signs and hoardings along the wall behind a length of platform, `wall` metres across the room, facing `turns`. */
const furnishPlatform = (
    context: ChunkContext,
    frame: AxisFrame,
    { from, to }: Stretch,
    { wall, towards, off }: { wall: number; towards: 1 | -1; off: { sign: number; hoarding: number } },
): void => {
    const { random } = context;
    const { height } = platform;
    const pitch = 3.4;
    const count = Math.floor((to - from) / pitch);
    const paint = stationPaintOf(context);
    const isDark = isGivenUp(context);
    for (let place = 0; place < count; place++) {
        const along = from + ((place + 0.5) * (to - from)) / count;
        const at = (aside: number): PropPlacement => ({
            position: frame.point(along, wall - towards * aside),
            turns: frame.facingAcross(towards === 1 ? -1 : 1),
            elevation: height,
        });
        if (place % 2 === 0) {
            if (isDark && random.chance(0.7)) addShelterBunk(context, at(0.75));
            else if (isMosaic(context)) addShardBench(context, at(0.62), 1.9);
            else addBench(context, at(0.72), 1.8);
            addStationSign(context, at(off.sign), paint, isDark ? 2.35 : 2.05);
        } else addPosterFrame(context, at(off.hoarding), { width: 2.1, bottom: 0.75, tall: 1.5 });
    }
};

/**
 * A station with nobody in it. Its platform runs along the track in a tube of tile, or two of them face each other under one
 * vault, with benches, and signs that have no name on them. The tunnel goes on out of both its ends, down a few steps.
 */
const metroPlatform: Archetype = {
    zone: 'metro',
    label: 'Platform',
    weight: 3,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, info } = context;
        const line = lineOf(context);
        const { frame, place } = line;
        const [track] = [size / 2];
        const isTube = hashUnit(info.worldSeed, 'metro station', place.stretch) < 0.62;
        const kind = isMosaic(context) ? 'hall' : isTube ? 'tube' : 'vault';
        const hand = hash(info.worldSeed, 'metro platform', place.stretch, place.row) % 2 ? 1 : -1;
        const { half, off, shape, signsOff } = stations[kind];
        const middle = track + hand * off;
        const section = tunnelSection(shape, half);
        const { wallUpper, wallLower } = info.zone.materials;
        const wainscot = platform.height + 1.15;
        context.finishIn({ floor: 'grimeConcrete' });
        context.raiseCeiling(section.crown + 0.5);
        context.fitsItsCeiling = true;

        const ways = waysOut(context, { ...line, middleAt: () => middle });
        const passages = ways.map((way) => passageTo({ ...line, middleAt: () => track }, way));
        const [start, end] = [frame.startSide, frame.endSide].map((side) => runsOnAt(context, side));
        const reach: Vec2 = [start ? -half - 1 : 0.5, end ? size + half + 1 : size - 0.5];
        const [ax, az] = [frame.point(0, 0), frame.point(1, 0)];
        const tube = slabField(
            frame.point((reach[0] + reach[1]) / 2, middle),
            [az[0] - ax[0], az[1] - ax[1]],
            [(reach[1] - reach[0]) / 2, half],
        );
        const field = rememberedField(unionOf([tube, ...passages.map((passage) => passage.field)]));
        const tunnel = buildTunnel(context, {
            field,
            section,
            finish: { lower: wallLower, upper: wallUpper, wainscot },
            face: wallUpper,
        });
        const through = [frame.point(start ? 0 : 2, track), frame.point(end ? size : size - 2, track)];
        keepWayClear(context, { field, spines: [through, ...passages.map((passage) => passage.spine)] });
        layTrack(context, { ...line, middleAt: () => track });

        const endOf = (side: Side, runsOn: boolean): { keeps: number; steps: boolean } => {
            const next = metroPlaceAt(info.worldSeed, neighborOf(info.coordinates, side));
            const isStation = info.edges[side].neighbor.zone === 'metro' && next.part === 'platform';
            if (runsOn && isStation && place.part === 'platform') return { keeps: 0, steps: false };
            return info.edges[side].shape.kind === 'wall'
                ? { keeps: 0, steps: false }
                : { keeps: platform.clear, steps: true };
        };
        const [first, last] = [endOf(frame.startSide, start), endOf(frame.endSide, end)];
        const lamps = metroLamps(context);
        for (const towards of kind === 'tube' ? ([hand] as const) : ([1, -1] as const)) {
            const side = frame.acrossSides[towards === 1 ? 1 : 0];
            const cuts = ways
                .filter((way) => way.side === side)
                .map(({ mouth, along }): Vec2 => {
                    const wide = clamp(mouth.half, 1.2, 1.9) + 0.1;
                    return [along - wide, along + wide];
                });
            const whole: Stretch = {
                from: first.keeps,
                to: size - last.keeps,
                steps: { from: first.steps, to: last.steps },
            };
            // Shut in at both its ends with no way through its wall, it is come up to from the track.
            if (!cuts.length && !first.steps && !last.steps) {
                whole.from = platform.clear;
                whole.steps.from = true;
            }
            const wall = track + towards * (off + half);
            for (const stretch of stretchesOf(whole, cuts)) {
                layStretch(context, frame, stretch, [track + towards * platform.edge, wall + towards * 0.1]);
                furnishPlatform(context, frame, stretch, { wall, towards, off: signsOff });
                const across = track + towards * (platform.edge + 2.7);
                if (kind === 'hall') standColumns(context, frame, stretch, { across, roof: tunnel.roofOver });
            }
            for (const along of [2.2, 6, 10, 13.8]) {
                const at = frame.point(along, track + towards * (platform.edge + 1.8));
                addPlatformLamp(
                    context,
                    { position: at, turns: frame.axis === 'x' ? 0 : 1 },
                    {
                        height: platform.height + 2.75,
                        roof: tunnel.roofOver(at),
                        state: fixtureState(random, lamps, context.blackoutAt(at)),
                    },
                );
            }
        }
        if (kind === 'tube')
            for (const along of [3.4, 8, 12.6]) {
                const isWay = ways.some(
                    (way) =>
                        way.isAcross &&
                        way.side !== frame.acrossSides[hand === 1 ? 1 : 0] &&
                        Math.abs(way.along - along) < 3.4,
                );
                if (isWay) continue;

                const back = middle - hand * (half - 0.17);
                addPosterFrame(
                    context,
                    { position: frame.point(along, back), turns: frame.facingAcross(hand), elevation: 0 },
                    { width: 3.1, bottom: 0.95, tall: 1.75 },
                );
            }
    },
};

export const metroArchetypes = { metroTunnel, metroPlatform } satisfies Record<string, Archetype>;

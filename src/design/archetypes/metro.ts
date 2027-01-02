import type { ChunkContext } from '../../construction/ChunkContext';
import { addHangingRoot } from '../../construction/elements/hangingGrowth';
import { addBulb } from '../../construction/elements/lighting';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { rememberedField } from '../../construction/elements/sweep';
import { buildTunnel, type Tunnel } from '../../construction/elements/tunnel';
import { runAlong, spotsOnLining } from '../../construction/elements/tunnelFittings';
import { type SectionShape, tunnelSection } from '../../construction/elements/tunnelSections';
import { isFlooded } from '../../construction/flooding';
import { addFirePit } from '../../construction/props/hellProps';
import {
    addEscapeLamp,
    addFloodgate,
    addPlatformLamp,
    addPosterFrame,
    addSandbagWall,
    addShardBench,
    addShelterBunk,
    addStationSign,
} from '../../construction/props/metroProps';
import {
    addLineLamp,
    addPlatformDoors,
    addSteelBench,
    addSteelColumn,
} from '../../construction/props/modernMetroProps';
import { addMossPatch } from '../../construction/props/rockProps';
import { addMattress } from '../../construction/props/sculptureProps';
import { addShatteredGlass } from '../../construction/props/shatteredGlass';
import { addBench } from '../../construction/props/spaProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, middleOfSpan } from '../../shared/math';
import { hash, hashUnit, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { keepsToPlace } from '../belongings';
import { metroLineConfig, metroPlaceAt } from '../metroLines';
import { wearConfig, wearOf, wearStateOf } from '../wear';
import type { Archetype } from './archetype';
import {
    type Line,
    type LineEnd,
    layLine,
    layTrack,
    lineEndAt,
    lineOf,
    passageHalf,
    straightOf,
    tunnelHalf,
    type WayOut,
    waysOut,
} from './metroLineKit';
import { sprayLining } from './metroWear';
import { type AxisFrame, alongHeading, alongIn, fixtureState, footprintOf } from './recipes';
import { keepWayClear, slabField, unionOf } from './sweeps';

/** Whether a room of the metro lies on lines that were given up and lived in. */
export const isGivenUp = ({ info }: Pick<ChunkContext, 'info'>): boolean =>
    info.record.finish === metroLineConfig.finishes.dark;

/** How far gone a room of the metro is, from 0 to 1: as its mood has it, and no less than left where its floor was given up. */
export const metroWearOf = (context: Pick<ChunkContext, 'info'>): number =>
    Math.max(wearOf(context.info), isGivenUp(context) ? wearConfig.states.left : 0);

/** Whether a room of the metro is of the city by the sea, in white tile, concrete and broken mosaic. */
export const isMosaic = ({ info }: Pick<ChunkContext, 'info'>): boolean =>
    info.record.finish === metroLineConfig.finishes.mosaic;

/** Whether a floor of the metro was built lately: granite, white panels, and glass between its platforms and the track. */
export const isModern = ({ info }: Pick<ChunkContext, 'info'>): boolean =>
    info.record.finish === metroLineConfig.finishes.modern;

/** Whether a floor built lately was built so all through: its escalators and its passages too, and not only its platforms and its hall. */
export const isModernThrough = (context: Pick<ChunkContext, 'info'>): boolean =>
    isModern(context) && keepsToPlace(context.info);

/** The iron a tunnel is lined with: rusted where nobody has painted it for as long as anyone lived there. */
export const metroIronOf = (context: ChunkContext): MaterialKey => (isGivenUp(context) ? 'metroIronRust' : 'metroIron');

/** How the lamps of a room fare: the further gone it is the fewer of them burn, and on the lines given up most of them are out. */
export const metroLamps = (context: ChunkContext): { flickering: number; dead: number } => {
    const wear = metroWearOf(context);
    return isGivenUp(context)
        ? { flickering: 0.2, dead: 0.62 }
        : { flickering: 0.02 + 0.2 * wear, dead: 0.04 + 0.5 * wear ** 1.5 };
};

/** A tunnel's section: bored round through clay and ringed in iron, or an arch of concrete where the city is by the sea. */
const tunnelShapes = {
    bored: { kind: 'metro', floor: 0.5 },
    arched: { kind: 'vaulted', spring: 1.7, rise: 2.2 },
} as const satisfies Record<string, SectionShape>;
/** The odds that a room of a tunnel has a floodgate over the line. */
const floodgateOdds = 0.07;

/** Hangs a green lamp on the wall of the line beside each door out of it, to be seen from along the tunnel. */
const markWaysOut = (context: ChunkContext, line: Line, ways: readonly WayOut[], reach: number): void => {
    const { frame, middleAt } = line;
    for (const { side, along, isAcross, mouth } of ways) {
        if (!isAcross) continue;

        const towards = side === frame.acrossSides[1] ? 1 : -1;
        const aside = passageHalf({ mouth }) + 0.55;
        const at = along + aside < straightOf(context, line)[1] - 0.6 ? along + aside : along - aside;
        addEscapeLamp(context, {
            position: frame.point(at, middleAt(at) + towards * reach),
            turns: frame.facingAcross(towards === 1 ? -1 : 1),
            elevation: 0,
        });
    }
};

/** Now and then a gate against the river hangs over the line, never where a door out of its side would be behind it. */
const hangFloodgate = (context: ChunkContext, line: Line, ways: readonly WayOut[], crown: number): void => {
    const { frame, middleAt } = line;
    const { info, size } = context;
    const { x, z } = info.coordinates;
    if (hashUnit(info.worldSeed, 'floodgate', x, z) >= floodgateOdds) return;

    const [from, to] = straightOf(context, line);
    const along = [size / 2, 5.4, size - 5.4].find(
        (spot) => spot > from + 1 && spot < to - 1 && ways.every((way) => Math.abs(way.along - spot) > 2.6),
    );
    if (along === undefined) return;

    const position = frame.point(along, middleAt(along));
    addFloodgate(context, { position, turns: frame.axis === 'x' ? 1 : 0, elevation: 0 }, { half: tunnelHalf, crown });
};

/** What somebody has left in a tunnel that was lived in, at one side of the track. */
type Leaving = (context: ChunkContext, line: Line, tunnel: Tunnel) => void;

/** `along`, kept `clear` of where the line bends away at its ends. */
const onStraight = (context: ChunkContext, line: Line, along: number, clear: number): number => {
    const [from, to] = straightOf(context, line);
    return clamp(along, Math.min(from + clear, context.size / 2), Math.max(to - clear, context.size / 2));
};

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
        const middle = onStraight(context, line, random.range(5.5, 10.5), 1.6);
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
        const middle = onStraight(context, line, random.range(6, 10), 3);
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
            const along = onStraight(context, line, random.range(1.5, context.size - 1.5), 0);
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
        const isArched = isMosaic(context) || isModern(context);
        const lining = isArched ? 'panelConcrete' : metroIronOf(context);
        const face = context.info.zone.materials.wallUpper;
        const line = lineOf(context);
        const ways = waysOut(context, line);
        const section = tunnelSection(tunnelShapes[isArched ? 'arched' : 'bored'], tunnelHalf);
        context.finishIn({ floor: 'grimeConcrete' });
        context.raiseCeiling(section.crown + 0.5);
        context.fitsItsCeiling = true;
        const laid = layLine(context, line, ways);
        const field = rememberedField(unionOf(laid.fields, 0.5));
        const tunnel = buildTunnel(context, {
            field,
            section,
            finish: { lower: lining, upper: lining, wainscot: 0 },
            face,
        });
        keepWayClear(context, { field, spines: laid.walks });
        layTrack(context, laid, section.crown);
        for (const run of [
            { kind: 'cables', count: 5, at: { height: 2.35 }, sides: 'both' },
            { kind: 'cables', count: 3, at: { height: 2.05 }, sides: 'both' },
            { kind: 'pipe', material: 'metalRust', radius: 0.06, at: { height: 0.62 }, sides: 'one' },
        ] as const)
            runAlong(context, tunnel, run);
        // None past a fence, where the line goes on into the dark.
        const [from, to] = straightOf(context, line);
        const isBeforeBends = ([x, , z]: Vec3): boolean => {
            const along = alongIn(line.frame, [x, z]);
            return along > from - 1.5 && along < to + 1.5;
        };
        const lamps = spotsOnLining(tunnel, { height: 2.75 }, 6.4, 0.14).filter((_, index) => index % 2 === 0);
        for (const at of lamps.filter(isBeforeBends).slice(0, 4))
            addBulb(context, at, {
                candela: 13,
                state: fixtureState(random, metroLamps(context), context.blackoutAt([at[0], at[2]])),
            });
        markWaysOut(context, line, ways, 2.05);
        sprayLining(context, tunnel);
        hangFloodgate(context, line, ways, section.crown);
        if (isGivenUp(context))
            // Nobody kept a fire in under the water, and what grows by its own light has the place to itself.
            leavings[
                random.weighted(
                    isFlooded(context.info)
                        ? { nothing: 1, roots: 3 }
                        : { nothing: 3.4, barricade: 1.6, camp: 1.4, roots: 2 },
                )
            ](context, line, tunnel);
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
    const paving = isModern(context) ? 'galleryGranite' : isMosaic(context) ? 'schoolTerrazzo' : 'metroPaving';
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
    if (isMosaic(context) || isModern(context)) return 'paintBlue';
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
        if (isModern(context)) {
            addSteelColumn(context, at, [height, roof(at) + 0.05]);
            continue;
        }
        mesh.cylinder('metroShards', at, 0.3, [height, height + 2.1], { segments: 18 });
        mesh.cylinder('brass', at, 0.315, [height + 2.1, height + 2.15], { segments: 18 });
        mesh.cylinder('panelConcrete', at, 0.28, [height + 2.15, roof(at) + 0.05], { segments: 18 });
        context.addCircleCollider(at, 0.32);
    }
};

/** The glass along the edge of a length of platform in a station built lately, its doors onto the track, and whatever has become of them. */
const glazePlatform = (
    context: ChunkContext,
    frame: AxisFrame,
    { from, to }: Stretch,
    { across, towards }: { across: number; towards: 1 | -1 },
): void => {
    const { worldSeed, coordinates } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'metro doors', towards, from));
    const wear = metroWearOf(context);
    const [long, gates] = [to - from, Math.floor((to - from) / 3)];
    addPlatformDoors(
        context,
        {
            position: frame.point((from + to) / 2, across + towards * 0.24),
            turns: frame.facingAcross(towards),
            elevation: platform.height,
        },
        {
            long,
            open: random.chance(0.6) && gates ? random.integer(0, gates - 1) : undefined,
            lamps: fixtureState(random, metroLamps(context)),
            wear: {
                cracked: wearStateOf(wear) === 'kept' ? 0 : 0.2 * wear,
                broken: wear < wearConfig.states.left ? 0 : 0.4 * wear,
                random,
            },
        },
    );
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
    const wear = wearStateOf(metroWearOf(context));
    const { worldSeed, coordinates } = context.info;
    const glass = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'metro glass', towards, from));
    for (let place = 0; place < count; place++) {
        const along = from + ((place + 0.5) * (to - from)) / count;
        const at = (aside: number): PropPlacement => ({
            position: frame.point(along, wall - towards * aside),
            turns: frame.facingAcross(towards === 1 ? -1 : 1),
            elevation: height,
        });
        if (place % 2 === 0) {
            if (isDark && random.chance(0.7)) addShelterBunk(context, at(0.75));
            else if (isModern(context)) addSteelBench(context, at(0.5));
            else if (isMosaic(context)) addShardBench(context, at(0.62), 1.9);
            else addBench(context, at(0.72), 1.8);
            addStationSign(context, at(off.sign), paint, isDark ? 2.35 : 2.05);
        } else {
            const isBroken = glass.chance(wear === 'wrecked' ? 0.85 : wear === 'left' ? 0.4 : 0);
            addPosterFrame(context, at(off.hoarding), {
                width: 2.1,
                bottom: 0.75,
                tall: 1.5,
                struck: isBroken ? glass : undefined,
            });
            if (isBroken) addShatteredGlass(context, at(off.hoarding + 0.45).position, glass, height);
        }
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
        const line = lineOf(context, true);
        const { frame, place } = line;
        const [track] = [size / 2];
        const isTube = hashUnit(info.worldSeed, 'metro station', place.stretch) < 0.62;
        const kind = isMosaic(context) || isModern(context) ? 'hall' : isTube ? 'tube' : 'vault';
        const hand = hash(info.worldSeed, 'metro platform', place.stretch, place.row) % 2 ? 1 : -1;
        const { half, off, shape, signsOff } = stations[kind];
        const middle = track + hand * off;
        const section = tunnelSection(shape, half);
        const { wallUpper, wallLower } = info.zone.materials;
        const wainscot = platform.height + 1.15;
        context.finishIn({ floor: 'grimeConcrete' });
        context.raiseCeiling(section.crown + 0.5);
        context.fitsItsCeiling = true;

        const ways = waysOut(context, line);
        const laid = layLine(context, line, ways);
        const [start, end] = [frame.startSide, frame.endSide].map((side) => lineEndAt(context, side));
        // The hall ends just short of a bend.
        const [bentFrom, bentTo] = straightOf(context, line);
        const hall: Vec2 = [bentFrom && bentFrom - 0.4, bentTo === size ? size : bentTo + 0.4];
        const reach: Vec2 = [hall[0] || -half - 1, hall[1] === size ? size + half + 1 : hall[1]];
        const [ax, az] = [frame.point(0, 0), frame.point(1, 0)];
        const tube = slabField(
            frame.point(middleOfSpan(reach), middle),
            [az[0] - ax[0], az[1] - ax[1]],
            [(reach[1] - reach[0]) / 2, half],
        );
        const field = rememberedField(unionOf([tube, ...laid.fields]));
        const tunnel = buildTunnel(context, {
            field,
            section,
            finish: { lower: wallLower, upper: wallUpper, wainscot },
            face: wallUpper,
        });
        sprayLining(context, tunnel, platform.height);
        keepWayClear(context, { field, spines: laid.walks });
        layTrack(context, laid, tunnelSection(tunnelShapes.bored, tunnelHalf).crown + 0.6);

        const endOf = (side: Side, does: LineEnd, bent: number): { keeps: number; steps: boolean } => {
            const next = metroPlaceAt(info.worldSeed, neighborOf(info.coordinates, side));
            if (does === 'shut') return { keeps: bent, steps: false };
            if (does === 'passage') return { keeps: bent + platform.clear, steps: true };
            const isStation = next.part === 'platform' && place.part === 'platform';
            return isStation ? { keeps: 0, steps: false } : { keeps: platform.clear, steps: true };
        };
        const [first, last] = [endOf(frame.startSide, start, hall[0]), endOf(frame.endSide, end, size - hall[1])];
        const lamps = metroLamps(context);
        for (const towards of kind === 'tube' ? ([hand] as const) : ([1, -1] as const)) {
            const side = frame.acrossSides[towards === 1 ? 1 : 0];
            const cuts = ways
                .filter((way) => way.side === side && way.along > hall[0] - 1 && way.along < hall[1] + 1)
                .map(({ mouth, along }): Vec2 => {
                    const wide = passageHalf({ mouth }) + 0.1;
                    return [along - wide, along + wide];
                });
            const whole: Stretch = {
                from: first.keeps,
                to: size - last.keeps,
                steps: { from: first.steps, to: last.steps },
            };
            // Shut in at both its ends with no way through its wall, it is come up to from the track.
            if (!cuts.length && !first.steps && !last.steps) {
                whole.from = hall[0] + platform.clear;
                whole.steps.from = true;
            }
            const wall = track + towards * (off + half);
            for (const stretch of stretchesOf(whole, cuts)) {
                layStretch(context, frame, stretch, [track + towards * platform.edge, wall + towards * 0.1]);
                if (isModern(context))
                    glazePlatform(context, frame, stretch, { across: track + towards * platform.edge, towards });
                furnishPlatform(context, frame, stretch, { wall, towards, off: signsOff });
                const across = track + towards * (platform.edge + 2.7);
                if (kind === 'hall') standColumns(context, frame, stretch, { across, roof: tunnel.roofOver });
            }
            for (const along of [2.2, 6, 10, 13.8]) {
                if (along < hall[0] + 0.6 || along > hall[1] - 0.6) continue;

                const at = frame.point(along, track + towards * (platform.edge + 1.8));
                const lamp: PropPlacement = { position: at, turns: frame.axis === 'x' ? 0 : 1 };
                const roof = tunnel.roofOver(at);
                const state = fixtureState(random, lamps, context.blackoutAt(at));
                const height = platform.height + 2.75;
                if (isModern(context))
                    addLineLamp(context, lamp, { long: 3.3, height: Math.min(height, roof - 0.3), roof, state });
                else addPlatformLamp(context, lamp, { height, roof, state });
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
                if (isWay || along < hall[0] + 1.8 || along > hall[1] - 1.8) continue;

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

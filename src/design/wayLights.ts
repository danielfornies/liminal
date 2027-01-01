import type { ChunkContext } from '../construction/ChunkContext';
import { letDaylightIn } from '../construction/elements/backlit';
import { addBulb } from '../construction/elements/lighting';
import {
    blindSpots,
    lampRange,
    type Sight,
    type Standing,
    sightIn,
    sourceOf,
} from '../construction/elements/lightsInSight';
import { addMossPatch } from '../construction/props/rockProps';
import type { MaterialKey } from '../materials/materialCatalog';
import { defaultDarkness, falloff, luminanceOf, toFieldFixture } from '../rendering/lightField/bake';
import { distanceBetween } from '../shared/geometry';
import { lerp } from '../shared/math';
import { hash, SeededRandom } from '../shared/random';
import type { Vec2, Vec3 } from '../types/geometry';
import { steadyLight } from '../types/lights';
import { burrowArchetypes } from './archetypes/burrows';
import { isDarkHall } from './darkHalls';
import { dayGlassOf } from './dayGlass';

/**
 * The dark is never whole. Lamps fail at random, and in a wing whose power is failing nearly all of them do,
 * so once a dark room is finished, a small light goes up wherever someone could stand and see none.
 */
const wayLightConfig = {
    /** Rooms under a roof this dark (`Atmosphere.darkness`) or darker are looked over. */
    darkness: 0.75,
    /** The most lights added to a room, and the most lamps it may end up with. */
    most: 10,
    mostLamps: 32,
    /** Fewer blind places to stand than this, 40 cm apart, are only a nook a step out of the light. */
    leastBlind: 4,
    /** How many of the blind places each light is tried from, the one that shows in most of them chosen. */
    tries: 16,
    /** How high a light goes on a wall, and how far below a lower roof. */
    height: 1.9,
    underRoof: 0.25,
    /** The furthest wall a light goes up on, and the highest roof one hangs from. */
    reach: 8,
    highestRoof: 60,
    /** How far out from its wall a bulb stands. */
    outFromWall: 0.12,
    candela: 3,
} as const;

/**
 * What lights a room is its lamps, so one whose lamps have nearly all failed, or that was given too few, is mostly gloom.
 * Once it is finished, its own kind of window or lamp goes up until enough of it is lit to see where one is.
 */
const gloomConfig = {
    /** The light someone needs where they stand, as the light field measures it, in a place of no `darkness`. */
    enough: 0.1,
    /** Places less dark than this have the day all through them, as a glasshouse has, and are left alone. */
    sunlit: 0.3,
    /** A room with more of its floor in gloom than `from` is seen to, until no more than `to` of it is. The rest stays dark. */
    share: { from: 0.45, to: 0.38 },
    /** What light grows by as it bounces round a room, roughly. */
    bounced: 1.4,
    /** How near, in metres, a pool, a sunbeam or any other shape of light lights a place. */
    shapeReach: 7,
    /** The most lamps put up, and the fewest that must be left to a room for windows to be tried. */
    most: 6,
    spareForDay: 12,
    /** What each lamp gives in a place of no `darkness`, and in the darkest, how high it goes on a wall and how big it is. */
    candela: { bright: 9, dark: 5 },
    height: 2.3,
    size: 0.15,
} as const;

/** Where a light goes, in chunk coordinates: on a wall facing `normal`, or hung from the roof at `cableTop`. */
type Mount = { at: Vec3; normal: Vec3 } | { at: Vec3; cableTop: number };

/** A cut through what a room has drawn, at one height: each piece from end to end, and what it is drawn in. */
type Cut = { from: Vec2; to: Vec2; material: MaterialKey };

const isDark = (context: ChunkContext): boolean => {
    const { record, zone } = context.info;
    // What stands in the middle of a dark hall is lit from above, and seen from everywhere in it.
    if (context.isHome || isDarkHall(record.archetype)) return false;

    // A burrow is roofed over, even in a place out of doors.
    if (record.archetype in burrowArchetypes) return true;

    return !context.isOutdoor && (zone.atmosphere.darkness ?? defaultDarkness(false)) >= wayLightConfig.darkness;
};

/** The lowest thing drawn over `[x, z]`, above the height `from`. */
const roofOver = (context: ChunkContext, [x, z]: Vec2, from: number): number | undefined => {
    let roof: number | undefined;
    context.mesh.eachTriangle((positions, start) => {
        const [ax, ay, az] = [positions[start], positions[start + 1], positions[start + 2]];
        const [bx, by, bz] = [positions[start + 3], positions[start + 4], positions[start + 5]];
        const [cx, cy, cz] = [positions[start + 6], positions[start + 7], positions[start + 8]];
        const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-9 || Math.max(ay, by, cy) < from) return;

        const v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
        const w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
        if (v < 0 || w < 0 || v + w > 1) return;

        const height = lerp(ay, by, v) + w * (cy - ay);
        if (height > from && (roof === undefined || height < roof)) roof = height;
    });
    return roof;
};

/** Everything the room has drawn, cut through at `height`. */
const cutAt = (context: ChunkContext, height: number): Cut[] => {
    const cuts: Cut[] = [];
    context.mesh.eachTriangle((positions, start, material) => {
        const [a, b, c] = [positions[start + 1], positions[start + 4], positions[start + 7]];
        if (Math.min(a, b, c) >= height || Math.max(a, b, c) < height) return;

        const ends: Vec2[] = [];
        for (const [first, second] of [
            [0, 3],
            [3, 6],
            [6, 0],
        ]) {
            const [low, high] = [positions[start + first + 1], positions[start + second + 1]];
            if (low < height === high < height) continue;

            const share = (height - low) / (high - low);
            const across = (axis: number) =>
                positions[start + first + axis] * (1 - share) + positions[start + second + axis] * share;
            ends.push([across(0), across(2)]);
        }
        if (ends.length === 2) cuts.push({ from: ends[0], to: ends[1], material });
    });
    return cuts;
};

/** How far along `heading` from `[x, z]` the way is stopped by `cut`; none where it is not. */
const rangeTo = ([x, z]: Vec2, [hx, hz]: Vec2, { from, to }: Cut): number | undefined => {
    const [ex, ez] = [to[0] - from[0], to[1] - from[1]];
    const turn = hx * ez - hz * ex;
    if (Math.abs(turn) < 1e-9) return undefined;

    const [fx, fz] = [from[0] - x, from[1] - z];
    const range = (fx * ez - fz * ex) / turn;
    const along = (fx * hz - fz * hx) / turn;
    return range > 0 && along >= 0 && along <= 1 ? range : undefined;
};

/** The nearest wall round `at`, looking sixteen ways, one in the place's own finish before any other. */
const wallNear = (context: ChunkContext, [x, y, z]: Vec3): Mount | undefined => {
    const cuts = cutAt(context, y);
    const { wallLower, wallUpper } = context.info.zone.materials;
    const doorways = context.hungDoors.flatMap(({ painted, ofProp, leaves }) =>
        painted || ofProp ? [] : leaves.map(({ hinge }) => hinge),
    );
    let best: { mount: Mount; score: number } | undefined;
    for (let way = 0; way < 16; way++) {
        const angle = (way / 16) * Math.PI * 2;
        const heading: Vec2 = [Math.cos(angle), Math.sin(angle)];
        let nearest: { range: number; cut: Cut } | undefined;
        for (const cut of cuts) {
            const range = rangeTo([x, z], heading, cut);
            if (range !== undefined && (!nearest || range < nearest.range)) nearest = { range, cut };
        }
        if (!nearest || nearest.range > wayLightConfig.reach) continue;

        const { range, cut } = nearest;
        const point: Vec2 = [x + heading[0] * range, z + heading[1] * range];
        // An open leaf stands back against the wall by its hinge.
        if (doorways.some((hinge) => distanceBetween(point, hinge) < 1.4)) continue;

        const own = cut.material === wallLower || cut.material === wallUpper;
        const score = range + (own ? 0 : wayLightConfig.reach);
        if (best && best.score <= score) continue;

        const [ex, ez] = [cut.to[0] - cut.from[0], cut.to[1] - cut.from[1]];
        const length = Math.hypot(ex, ez) || 1;
        const facing = ez * heading[0] - ex * heading[1] < 0 ? 1 : -1;
        best = {
            mount: { at: [point[0], y, point[1]], normal: [(ez / length) * facing, 0, (-ex / length) * facing] },
            score,
        };
    }
    return best?.mount;
};

/** Where a light for someone standing at `[x, floor, z]` goes: on the wall beside them, or else from the roof. */
const mountBy = (context: ChunkContext, [x, floor, z]: Vec3, height: number): Mount | undefined => {
    const roof = roofOver(context, [x, z], floor + 0.8);
    const { underRoof, highestRoof } = wayLightConfig;
    const y = Math.min(floor + height, (roof ?? Number.POSITIVE_INFINITY) - underRoof);
    const wall = wallNear(context, [x, y, z]);
    if (wall) return wall;

    if (roof === undefined || roof > floor + highestRoof || roof < floor + 2.6) return undefined;

    return { at: [x, Math.min(roof - 0.3, floor + 2.6), z], cableTop: roof };
};

/** `metres` out from the wall a light is mounted on, or where it hangs. */
const standingOut = (mount: Mount, metres: number): Vec3 => {
    const [x, y, z] = mount.at;
    return 'normal' in mount ? [x + mount.normal[0] * metres, y, z + mount.normal[2] * metres] : mount.at;
};

/** How bright a lamp is, how big, how high it goes on a wall and how far off it lights a place, in metres. */
type Lamp = { candela: number; size?: number; height: number; range: number };

const wayLamp: Lamp = { candela: wayLightConfig.candela, height: wayLightConfig.height, range: lampRange };

/** Glow moss on the rock of the caves, and elsewhere the zone's own lamp. */
const putUp = (context: ChunkContext, mount: Mount, { candela, size }: Lamp): void => {
    const { at } = mount;
    if ('cableTop' in mount) addBulb(context, at, { candela, size, cableTop: mount.cableTop });
    else if (context.info.record.zone === 'cave') addMossPatch(context, standingOut(mount, 0.03), mount.normal, 1.1);
    else addBulb(context, standingOut(mount, Math.max(wayLightConfig.outFromWall, size ?? 0)), { candela, size });
};

/**
 * Of a few of the `blind` places drawn from `random`, the one a light would show from best, where a light goes
 * for it and all those it shows in.
 */
const bestLight = (
    context: ChunkContext,
    { sees }: Sight,
    blind: readonly Standing[],
    random: SeededRandom,
    { range, height }: Lamp,
): { mount: Mount; shown: Set<Standing> } | undefined => {
    const [ox, oz] = context.origin;
    const { elevation } = context.info;
    const shownFrom = (position: Vec3) => blind.filter((standing) => sees(standing, { position, range }));
    const tried = random
        .shuffle([...blind])
        .slice(0, wayLightConfig.tries)
        .map(({ position: [x, floor, z] }) => ({
            from: [x, floor, z] as Vec3,
            count: shownFrom([x, floor + 1.6, z]).length,
        }))
        .sort((a, b) => b.count - a.count);
    for (const { from } of tried) {
        const mount = mountBy(context, [from[0] - ox, from[1] - elevation, from[2] - oz], height);
        const [x, y, z] = mount ? standingOut(mount, wayLightConfig.outFromWall) : from;
        const shown = shownFrom([x + ox, y + elevation, z + oz]);
        if (mount && shown.length) return { mount, shown: new Set(shown) };
    }
    return undefined;
};

/** The stream the lights of a room that were not its own are drawn from: `what` they are for. */
const streamOf = ({ info: { coordinates, worldSeed, record } }: ChunkContext, what: string): SeededRandom =>
    new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, what));

const spareLamps = (context: ChunkContext): number => wayLightConfig.mostLamps - context.contents().fixtures.length;

/** Every place to stand in a room that gets less than `enough` of its lights, and what share of them all those are. */
const gloomIn = (context: ChunkContext, { standings, sees }: Sight, enough: number) => {
    const { fixtures, spots } = context.contents();
    const lamps = fixtures.map((fixture) => {
        const { x, y, z, r, g, b, reach } = toFieldFixture(fixture);
        return { position: [x, y, z] as Vec3, range: reach, power: luminanceOf(r, g, b) * gloomConfig.bounced };
    });
    const shapes = spots.flatMap((spot) => {
        const position = sourceOf(spot);
        return position ? [{ position, range: gloomConfig.shapeReach }] : [];
    });
    const isLit = (standing: Standing): boolean => {
        if (shapes.some((shape) => sees(standing, shape))) return true;

        const [x, floor, z] = standing.position;
        let light = 0;
        for (const lamp of lamps) {
            const [lx, ly, lz] = lamp.position;
            const given = lamp.power * falloff((lx - x) ** 2 + (ly - floor - 1.5) ** 2 + (lz - z) ** 2, lamp.range);
            // The walls between are the dear part, and most lamps are too far off to matter.
            if (given > enough * 0.05 && sees(standing, lamp)) light += given;
            if (light >= enough) return true;
        }
        return false;
    };
    const gloomy = standings.filter((standing) => !isLit(standing));
    return { gloomy, share: gloomy.length / Math.max(1, standings.length) };
};

/** The light someone needs where they stand in a room, the less the darker its zone is meant to be. */
const enoughIn = ({ info: { zone } }: ChunkContext): number =>
    gloomConfig.enough * (1 - (zone.atmosphere.darkness ?? defaultDarkness(false)));

/** What share of the floor of a finished room is in gloom, from 0 to 1 (see {@link gloomConfig}). */
export const gloomOf = (context: ChunkContext): number => gloomIn(context, sightIn(context), enoughIn(context)).share;

/**
 * Lets the day in, where the place has glass for it, and hangs the place's own lamps in a finished room that is mostly
 * gloom, until enough of it is lit (see {@link gloomConfig}). The darker its zone is meant to be, the less that takes. It draws
 * from a stream of its own, and changes nothing in a room whose own lights will do.
 */
const liftTheGloom = (context: ChunkContext): void => {
    const { record, zone } = context.info;
    if (context.isHome || context.isOutdoor || context.keepsItsLight || isDarkHall(record.archetype)) return;

    const darkness = zone.atmosphere.darkness ?? defaultDarkness(false);
    if (darkness < gloomConfig.sunlit) return;

    const enough = enoughIn(context);
    const sight = sightIn(context);
    let { gloomy, share } = gloomIn(context, sight, enough);
    if (share <= gloomConfig.share.from) return;

    const random = streamOf(context, 'gloom');
    context.mesh.withoutHolding(() =>
        context.withRandom(random, () => {
            const glass = dayGlassOf(record.zone);
            if (glass && spareLamps(context) >= gloomConfig.spareForDay)
                if (letDaylightIn(context, random, { ...glass, glass: random.pick(glass.glass), walls: 1 }))
                    ({ gloomy, share } = gloomIn(context, sight, enough));

            const candela = lerp(gloomConfig.candela.bright, gloomConfig.candela.dark, darkness);
            const { r, g, b, reach } = toFieldFixture({
                position: [0, 0, 0],
                color: 0xffe6c4,
                candela,
                behavior: steadyLight,
            });
            const range = Math.min(reach, Math.sqrt((luminanceOf(r, g, b) * gloomConfig.bounced) / enough));
            const lamp: Lamp = { candela, size: gloomConfig.size, height: gloomConfig.height, range };
            for (let left = Math.min(gloomConfig.most, spareLamps(context)); left > 0; left--) {
                if (gloomy.length <= gloomConfig.share.to * sight.standings.length) return;

                const light = bestLight(context, sight, gloomy, random, lamp);
                if (!light) return;

                putUp(context, light.mount, lamp);
                gloomy = gloomy.filter((standing) => !light.shown.has(standing));
            }
        }),
    );
};

/**
 * Sees that a finished room, its shell up, has light to walk by: enough of it where it was mostly gloom, and in a dark place
 * small lights, until one is in sight from everywhere a player can stand. It draws from streams of its own, and changes
 * nothing where the room's own lights will do.
 */
export const lightTheDark = (context: ChunkContext): void => {
    liftTheGloom(context);
    if (!isDark(context)) return;

    const sight = sightIn(context);
    let blind = blindSpots(sight);
    const random = streamOf(context, 'wayLights');
    const spare = spareLamps(context);
    context.mesh.withoutHolding(() =>
        context.withRandom(random, () => {
            for (let left = Math.min(wayLightConfig.most, spare); left > 0; left--) {
                if (blind.length < wayLightConfig.leastBlind) return;

                const light = bestLight(context, sight, blind, random, wayLamp);
                if (!light) return;

                putUp(context, light.mount, wayLamp);
                blind = blind.filter((standing) => !light.shown.has(standing));
            }
        }),
    );
};

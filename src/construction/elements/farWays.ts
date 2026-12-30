import { plainWays, skyFeet, skyThresholds } from '../../design/skyLines';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceBetween } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import type { ChunkInfo } from '../../types/chunk';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { drawArchway } from '../props/heavenProps';
import { landBelowAt } from '../shell';
import { raisedOpenings } from './levels';
import { type GuardOptions, guardHeightOf } from './organic';
import { towerReach, towerSizes } from './roundTower';
import { drawBridge } from './skyBridges';
import {
    bridgeOf,
    bridgeRuns,
    brokenWay,
    crossingAt,
    type Disc,
    drawIslandRock,
    drawSlideSpine,
    gateArch,
    gateTurns,
    glassOf,
    hasBrokenWays,
    hubRadius,
    mouthEnd,
    mouthsOf,
    type Ribbon,
    type SkyRoom,
    slabThickness,
    straightSlideOptions,
    straightSlides,
    wayAcross,
    wayHalf,
    wayOut,
} from './skyPaths';
import { drawSlide } from './slides';

/**
 * How the ways over the clouds are drawn from afar: how finely their curves are, as a share of full detail, over how many of a
 * line's points one stretch of deck runs, the terrace of a room with something standing on it, the height past which a climb is
 * a round tower, and the depth of a handrail that has nothing solid under it.
 */
export const farWayConfig = { detail: 0.3, stretch: 2, standingHub: 3.2, tower: 9, handrail: 0.08 } as const;

/** The guards that hide what is behind them, and so are solid from afar. */
const solidGuards: readonly GuardOptions['style'][] = ['parapet', 'balustrade'];

/** A deck along `ribbon` at `level`: its floor, its two sides with the rail along them, and its underside. */
const drawDeck = (room: SkyRoom, mesh: MeshBatcher, { path, halves }: Ribbon, level = 0): void => {
    const { glazed, guard } = bridgeOf(room);
    const { stretch, handrail } = farWayConfig;
    const within = path.filter((point) => point.every((value) => value > -1e-6 && value < room.size + 1e-6));
    const line = within.filter((_, index) => index % stretch === 0 || index === within.length - 1);
    if (line.length < 2) return;

    const floor: MaterialKey = glazed ? glassOf(room) : 'skyPaving';
    const last = line.length - 1;
    const edge = (hand: number, up: number): Vec3[] =>
        line.map(([x, z], index) => {
            const [before, after] = [line[Math.max(0, index - 1)], line[Math.min(last, index + 1)]];
            const heading = Math.atan2(after[1] - before[1], after[0] - before[0]);
            const half = halves[0] + ((halves[1] - halves[0]) * index) / last;
            return [x - Math.sin(heading) * half * hand, level + up, z + Math.cos(heading) * half * hand];
        });
    const [left, right] = [edge(1, 0), edge(-1, 0)];
    mesh.strip(floor, left, right, [0, 1, 0]);
    mesh.strip('heavenWhite', edge(1, -slabThickness), edge(-1, -slabThickness), [0, -1, 0]);
    const rail = guard.material ?? 'heavenWhite';
    const top = guardHeightOf(guard.style ?? 'railing');
    const foot = solidGuards.includes(guard.style) ? 0 : top - handrail;
    for (const hand of [1, -1]) {
        const [own, other] = hand > 0 ? [left, right] : [right, left];
        const outward: Vec3 = [own[0][0] - other[0][0], 0, own[0][2] - other[0][2]];
        mesh.strip('heavenWhite', edge(hand, -slabThickness), own, outward);
        for (const facing of [1, -1])
            mesh.strip(rail, edge(hand, foot), edge(hand, top), [outward[0] * facing, 0, outward[2] * facing]);
    }
};

/** The round terrace several ways meet on. */
const drawTerrace = (mesh: MeshBatcher, { center, radius }: Disc, material: MaterialKey): void => {
    mesh.cylinder('heavenWhite', center, radius, [-slabThickness, 0.02], { segments: 48 });
    mesh.cylinder(material, center, radius - 0.1, [0.02, 0.04], { segments: 48 });
};

/** Where the ways of a room meet, if anywhere: on a terrace, a larger one where something stands on it, or round a tower. */
const hubOf = ({ info, size }: SkyRoom, ends: number, hasClimb: boolean): Disc | undefined => {
    const center: Vec2 = [size / 2, size / 2];
    const isPlain = Object.values<string>(plainWays).includes(info.record.archetype);
    if (hasClimb || (isPlain && ends > 2)) return { center, radius: hubRadius };
    return isPlain || ends < 2 ? undefined : { center, radius: farWayConfig.standingHub };
};

/** What climbs from the ways to an opening over them: a round tower with a way out from its head, or a deck sloping up to it. */
const drawClimbs = (room: SkyRoom, mesh: MeshBatcher, { center }: Disc): void => {
    const { info } = room;
    const { archetype } = info.record;
    const { aloft } = info.zone;
    const isGrounded = [...Object.values<string>(skyFeet), ...Object.values<string>(skyThresholds)].includes(archetype);
    const reach = towerReach(towerSizes[0]);
    for (const { side, span, level } of raisedOpenings(room)) {
        const end = mouthEnd(room, { side, half: wayHalf, ...crossingAt(room, side, span) });
        if (level < farWayConfig.tower) {
            const rise = (point: Vec2) => (level * distanceBetween(center, point)) / distanceBetween(center, end.point);
            const lines = [1, -1].map((hand) =>
                [center, end.point].map((point): Vec3 => {
                    const across = end.heading + (hand * Math.PI) / 2;
                    return [point[0] + Math.cos(across) * wayHalf, rise(point), point[1] + Math.sin(across) * wayHalf];
                }),
            );
            for (const up of [1, -1]) mesh.strip('skyPaving', lines[0], lines[1], [0, up, 0]);
            continue;
        }
        const foot = isGrounded && aloft ? landBelowAt(info, aloft.depth, center, 0) - 1.5 : -slabThickness;
        mesh.cylinder('heavenWhite', center, reach, [foot, level + 1.1], { segments: 40 });
        drawDeck(room, mesh, wayOut(center, end), level);
    }
};

/** What stands where the ways meet that is seen from far off: the arch of a gate, or the rock under an island. */
const drawLandmark = ({ info }: SkyRoom, mesh: MeshBatcher, hub: Disc, first: Ribbon | undefined): void => {
    const { archetype } = info.record;
    if (archetype === 'skyIsland') drawIslandRock(mesh, hub);
    if (archetype === 'cloudGate' || archetype === 'fallenGate')
        mesh.withFrame({ position: hub.center, turns: gateTurns(first) }, () => drawArchway(mesh, gateArch));
};

/**
 * The ways over the clouds in one room as they are seen from far off, from its plan alone: every way on the line it is built
 * on, its deck, its rails and the bridge that carries it, the terrace where several meet and the tower they are climbed
 * to by. All of it is drawn level, for the long slope of the ways to lift.
 */
export const drawFarWays = (info: ChunkInfo, mesh: MeshBatcher): void => {
    const room: SkyRoom = { info, size: worldConfig.chunkSize };
    const ends = mouthsOf(room).map((mouth) => mouthEnd(room, mouth));
    const hasClimb = raisedOpenings(room).length > 0;
    const hub = hubOf(room, ends.length, hasClimb);
    const across = ends.length === 2 ? [wayAcross(ends[0], ends[1])] : [];
    const ribbons = hub ? ends.map((end) => wayOut(hub.center, end)) : across;
    for (const ribbon of ribbons) drawDeck(room, mesh, hasBrokenWays(room) ? brokenWay(room, ribbon) : ribbon);
    if (hub) {
        const { archetype } = info.record;
        drawTerrace(mesh, hub, archetype === 'skyIsland' ? 'heavenLawn' : 'skyPaving');
        drawClimbs(room, mesh, hub);
        drawLandmark(room, mesh, hub, ribbons[0]);
    }
    // A tower's room is built with no bridge under its ways.
    if (hasClimb) return;

    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'bridge from afar'));
    for (const run of bridgeRuns(room, ribbons, hub))
        drawBridge({ mesh, random }, bridgeOf(room), { ...run, isFar: true });
};

/** The room's stretch of each slide out of the sky, which no slope lifts. */
export const drawFarSlides = (info: ChunkInfo, mesh: MeshBatcher): void => {
    const { chunkSize: size } = worldConfig;
    const area: Rect = { x0: 0, z0: 0, x1: size, z1: size };
    for (const slide of straightSlides({ info, size })) {
        drawSlide(mesh, { ...straightSlideOptions(slide), within: area });
        drawSlideSpine(mesh, slide, area);
    }
};

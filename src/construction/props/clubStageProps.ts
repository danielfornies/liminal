import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';
import { addGlow } from '../elements/lighting';
import { addPaintedDoor, doorwayOnFace } from '../elements/paintedDoors';
import { drawCushion } from '../elements/soft';
import { addDancer, clubColors, clubCycle, dancingPoses } from './clubProps';
import { addChain } from './hellProps';

/**
 * What a club is built from besides its lights: podiums and cages for its dancers, pens of chain-link, mirrored
 * ceilings, rings of light over the floor, fins of light up the walls, and an island club's daybeds.
 */

/** What those who dance over the crowd are cast in, so they shine out of the black of it: gold, chrome or sequins. */
const performerMaterials = ['gold', 'chrome', 'clubMirrorBall'] as const satisfies readonly MaterialKey[];

/** Someone dancing over the crowd at `[x, z]`, their feet at `elevation`, looking `yaw`. */
export const addPerformer = (context: ChunkContext, position: Vec2, elevation: number, yaw: number): void => {
    const { random } = context;
    const pose = random.pick(dancingPoses);
    const material = random.pick(performerMaterials);
    addDancer(context, { position, turns: 0, elevation, pose: { yaw }, decay: 'whole' }, pose, { material });
};

export type DancerPodium = {
    radius: number;
    height: number;
    /** How many colours along the club's cycle its lit rims begin. */
    shift: number;
    /** How high its pole runs, for a podium that has one. */
    poleTop?: number;
    /** How many dance on it, looking out all round, or the way `yaw` says where there is one. */
    dancers?: number;
    yaw?: number;
};

/**
 * A round podium for dancers: a black drum hooped with light at its foot and its lip, a chrome pole up through
 * it, and whoever dances on it lit from below. It is no step: a body walks round it.
 */
export const addDancerPodium = (context: ChunkContext, center: Vec2, podium: DancerPodium): void => {
    const { mesh, random } = context;
    const [x, z] = center;
    const { radius, height, shift, poleTop, dancers = 1 } = podium;
    const behavior = clubCycle(shift, 1.6);
    mesh.cylinder('clubSpeaker', center, radius, [0, height - 0.06], { segments: 28, capped: false });
    mesh.cylinder('marbleBlack', center, radius + 0.05, [height - 0.06, height], { segments: 28 });
    addGlow(context, 'ledStrip', { behavior }, (slot) => {
        mesh.cylinder(slot, center, radius + 0.03, [height - 0.12, height - 0.06], { segments: 28, capped: false });
        mesh.cylinder(slot, center, radius + 0.012, [0.03, 0.07], { segments: 28, capped: false });
    });
    context.addCircleCollider(center, radius + 0.05, { top: height });
    if (poleTop) mesh.tube('chrome', [x, height, z], [x, poleTop, z], 0.024, 8);
    const first = podium.yaw ?? random.range(0, Math.PI * 2);
    const out = dancers > 1 ? radius * 0.62 : poleTop ? 0.3 : 0;
    for (let dancer = 0; dancer < dancers; dancer++) {
        const yaw = first + (dancer / dancers) * Math.PI * 2;
        addPerformer(context, [x + Math.sin(yaw) * out, z + Math.cos(yaw) * out], height, yaw);
    }
    const lit = Math.min(radius, 0.7);
    context.addLight([x + Math.sin(first) * lit, height + 0.35, z + Math.cos(first) * lit], {
        color: clubColors[shift % clubColors.length],
        candela: 4.5,
        behavior,
    });
};

/** The bars of a round cage about `[x, z]`, `heights` from its floor to where they bend in to its crown. */
const drawCageBars = ({ mesh }: ChunkContext, [x, z]: Vec2, radius: number, [low, high]: Vec2): void => {
    const bars = 14;
    for (let bar = 0; bar < bars; bar++) {
        const angle = (bar / bars) * Math.PI * 2;
        const at = (reach: number, y: number): Vec3 => [x + Math.cos(angle) * reach, y, z + Math.sin(angle) * reach];
        mesh.tube('chrome', at(radius, low), at(radius, high), 0.012, 5);
        mesh.tube('chrome', at(radius, high), at(radius * 0.6, high + 0.24), 0.012, 5);
        mesh.tube('chrome', at(radius * 0.6, high + 0.24), at(0.04, high + 0.36), 0.012, 5);
    }
    for (const y of [low + 0.9, high]) mesh.torus('chrome', [x, y, z], radius, 0.016);
};

/** How tall a dancer's cage is, crown and all, under its chain. */
export const danceCageHeight = 2.6;

/** A dancer's cage hung on a chain from the ceiling, its floor `bottom` up, its lip lit, somebody dancing in it. */
export const addDanceCage = (context: ChunkContext, center: Vec2, bottom: number, shift: number): void => {
    const { mesh, random } = context;
    const [x, z] = center;
    const radius = 0.62;
    const behavior = clubCycle(shift, 1.6);
    mesh.cylinder('clubTruss', center, radius + 0.04, [bottom, bottom + 0.06], { segments: 20 });
    addGlow(context, 'ledStrip', { behavior }, (slot) =>
        mesh.cylinder(slot, center, radius + 0.055, [bottom + 0.015, bottom + 0.045], { segments: 20, capped: false }),
    );
    drawCageBars(context, center, radius, [bottom + 0.06, bottom + 2.2]);
    const crown = bottom + danceCageHeight - 0.05;
    addChain(context, [x, context.ceilingHeight, z], context.ceilingHeight - crown);
    addPerformer(context, center, bottom + 0.06, random.range(0, Math.PI * 2));
    context.addLight([x, bottom - 0.3, z], { color: clubColors[shift % clubColors.length], candela: 8, behavior });
};

/** Steel tube round a panel of chain-link standing from `from` to `to`, `height` tall. */
const addMeshPanel = ({ mesh }: ChunkContext, from: Vec2, to: Vec2, height: number): void => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const normal: Vec3 = [(to[1] - from[1]) / length, 0, (from[0] - to[0]) / length];
    const repeat = 0.44;
    mesh.quad(
        'chainLink',
        [
            [from[0], 0.05, from[1]],
            [to[0], 0.05, to[1]],
            [to[0], height, to[1]],
            [from[0], height, from[1]],
        ],
        normal,
        [
            [0, 0],
            [length / repeat, 0],
            [length / repeat, height / repeat],
            [0, height / repeat],
        ],
    );
    for (const y of [0.05, height * 0.5, height])
        mesh.tube('clubTruss', [from[0], y, from[1]], [to[0], y, to[1]], 0.025, 6);
    for (const [x, z] of [from, to]) mesh.tube('clubTruss', [x, 0, z], [x, height + 0.03, z], 0.032, 6);
};

/**
 * A pen of chain-link backed against a wall, `width` along x and `depth` deep, its front at +z, roofed over with
 * bars, a hooded lamp over it and tubes of red light up the wall behind. Its gate is chained. `fill` draws whoever is shut in it, in the pen's own frame.
 */
export const addPen = (
    context: ChunkContext,
    placement: PropPlacement,
    { width, depth, height, light }: { width: number; depth: number; height: number; light: LightBehavior },
    fill: () => void,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, front, back] = [width / 2, depth / 2, -depth / 2];
        addMeshPanel(context, [-half, front], [half, front], height);
        for (const x of [-half, half]) addMeshPanel(context, [x, back], [x, front], height);
        for (let bar = 0; bar <= 4; bar++) {
            const z = back + (depth * bar) / 4;
            mesh.tube('clubTruss', [-half, height, z], [half, height, z], 0.018, 5);
        }
        // The gate, in the middle of the front: two stiles, a chain through them and a padlock.
        addPaintedDoor(context, doorwayOnFace([-0.45, 0.45], [0, 2.1], front + 0.02), { style: 'gate' }, () => {
            for (const x of [-0.45, 0.45])
                mesh.tube('clubTruss', [x, 0, front + 0.02], [x, 2.1, front + 0.02], 0.028, 6);
            mesh.tube('clubTruss', [-0.45, 2.1, front + 0.02], [0.45, 2.1, front + 0.02], 0.028, 6);
            for (const drop of [0, 0.07, 0.14])
                mesh.torus('chrome', [0.45, 1.12 - drop, front + 0.05], 0.05, 0.009, { axis: 'z' });
            mesh.box('brass', [0.41, 0.84, front + 0.03], [0.49, 0.93, front + 0.07]);
        });
        mesh.box('metalDark', [-0.5, height - 0.12, -0.08], [0.5, height - 0.06, 0.08]);
        // Tubes up the back wall, so whoever stands at the wire stands black against them.
        const tubes = Math.round(width / 0.5);
        const lamp = { behavior: light, lightPosition: [0, height * 0.55, 0.1] as Vec3, candela: 20 };
        addGlow(context, 'clubRedLight', lamp, (slot) => {
            mesh.box(slot, [-0.46, height - 0.15, -0.04], [0.46, height - 0.12, 0.04]);
            for (let tube = 0; tube < tubes; tube++) {
                const x = -half + (width * (tube + 0.5)) / tubes;
                mesh.box(slot, [x - 0.02, 0.25, back + 0.02], [x + 0.02, height - 0.3, back + 0.05]);
            }
        });
        fill();
        context.addBoxCollider({ x0: -half, z0: back, x1: half, z1: front + 0.05 }, { top: height });
    });

/**
 * A ceiling of mirror over `rect` at `height`: square panes butted edge to edge on a chrome grid, a line of light
 * all round, showing the room and whoever dances in it upside down.
 */
export const addMirrorCeiling = (context: ChunkContext, rect: Rect, height: number, behavior: LightBehavior): void => {
    const { mesh } = context;
    const pane = 1.7;
    const columns = Math.max(1, Math.round((rect.x1 - rect.x0) / pane));
    const rows = Math.max(1, Math.round((rect.z1 - rect.z0) / pane));
    const [width, depth] = [(rect.x1 - rect.x0) / columns, (rect.z1 - rect.z0) / rows];
    const joint = 0.012;
    for (let column = 0; column < columns; column++)
        for (let row = 0; row < rows; row++) {
            const [x, z] = [rect.x0 + column * width, rect.z0 + row * depth];
            const glass = rectOf(x + joint, z + joint, x + width - joint, z + depth - joint);
            mesh.level('clubMirror', glass, height - 0.02, 'down');
        }
    mesh.level('chrome', rect, height - 0.015, 'down');
    const rim = expandRect(rect, 0.05);
    addGlow(context, 'ledStrip', { behavior }, (slot) => {
        for (const z of [rim.z0, rim.z1])
            mesh.box(slot, [rim.x0, height - 0.06, z - 0.025], [rim.x1, height, z + 0.025]);
        for (const x of [rim.x0, rim.x1])
            mesh.box(slot, [x - 0.025, height - 0.06, rim.z0], [x + 0.025, height, rim.z1]);
    });
};

/** A column of eight mirrored faces from the floor to `height`, shod and capped in chrome. */
export const addMirrorColumn = (context: ChunkContext, center: Vec2, radius: number, height: number): void => {
    const { mesh } = context;
    const outline = Array.from({ length: 8 }, (_, corner): Vec2 => {
        const angle = ((corner + 0.5) / 8) * Math.PI * 2;
        return [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius];
    });
    mesh.prism('clubMirror', outline, [0.12, height - 0.12], { hidden: ['top', 'bottom'], smooth: false });
    for (const [low, high] of [
        [0, 0.12],
        [height - 0.12, height],
    ])
        mesh.cylinder('chrome', center, radius + 0.05, [low, high], { segments: 16 });
    context.addCircleCollider(center, radius);
};

/** A great ring of light hung level on three wires, `radius` across from its middle, washing the floor in its colour. */
export const addLedRing = (context: ChunkContext, [x, y, z]: Vec3, radius: number, shift: number): void => {
    const { mesh } = context;
    const behavior = clubCycle(shift, 1.9);
    mesh.torus('clubTruss', [x, y + 0.07, z], radius, 0.05);
    addGlow(context, 'ledStrip', { behavior, lightPosition: undefined }, (slot) =>
        mesh.torus(slot, [x, y, z], radius, 0.045),
    );
    for (let wire = 0; wire < 3; wire++) {
        const angle = (wire / 3) * Math.PI * 2 + shift;
        const [wx, wz] = [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
        mesh.tube('clubTruss', [wx, y + 0.1, wz], [wx, context.ceilingHeight, wz], 0.008, 4);
    }
    context.addLight([x, y - 0.6, z], { color: clubColors[shift % clubColors.length], candela: 16, behavior });
};

/**
 * Black fins standing out of the solid edge wall at `side`, `heights` tall, a line of light down the nose of
 * each: their colours run along the wall from one to the next. Two lamps wash the wall and whoever stands by it.
 */
export const addLightFins = (context: ChunkContext, side: Side, heights: Vec2, gap = 1.3): void => {
    const { mesh, size } = context;
    const [from, to] = [1.1, size - 1.1];
    const fins = Math.round((to - from) / gap);
    const deep = 0.3;
    for (let fin = 0; fin <= fins; fin++) {
        const along = from + ((to - from) * fin) / fins;
        if (!context.mountOnWall(side, [along - 0.08, along + 0.08], heights)) continue;

        mesh.box(
            'clubSpeaker',
            wallFacePoint(side, along - 0.05, heights[0], 0),
            wallFacePoint(side, along + 0.05, heights[1], deep),
        );
        addGlow(context, 'ledStrip', { behavior: clubCycle(fin, 1.9) }, (slot) =>
            mesh.box(
                slot,
                wallFacePoint(side, along - 0.025, heights[0] + 0.05, deep),
                wallFacePoint(side, along + 0.025, heights[1] - 0.05, deep + 0.02),
            ),
        );
    }
    for (const [lamp, share] of [0.25, 0.75].entries())
        context.addLight(wallFacePoint(side, size * share, 2.4, 1), {
            color: clubColors[lamp * 2],
            candela: 11,
            behavior: clubCycle(lamp * 2, 1.9),
        });
};

/** A string of warm bulbs slung from `from` to `to`, hanging `sag` lower in its middle. */
export const addFestoon = (context: ChunkContext, from: Vec3, to: Vec3, sag: number): void => {
    const { mesh } = context;
    const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const bulbs = Math.max(3, Math.round(length / 0.7));
    const at = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
        from[2] + (to[2] - from[2]) * t,
    ];
    for (let bulb = 0; bulb < bulbs; bulb++) {
        mesh.tube('rubber', at(bulb / bulbs), at((bulb + 1) / bulbs), 0.008, 4);
        const [x, y, z] = at((bulb + 0.5) / bulbs);
        mesh.sphere('bulbWarm', [x, y - 0.06, z], 0.04, 6);
    }
};

/**
 * An island club's daybed, its foot at +z: a white plinth lit from under, a deep mattress and bright cushions,
 * four white posts, a sheet of linen drawn tight over them and tied back down the rear pair.
 */
export const addCabana = (context: ChunkContext, placement: PropPlacement, cushions: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [half, deep, top] = [1.1, 0.95, 2.35];
        mesh.box('schoolPlasterWhite', [-half, 0.08, -deep], [half, 0.3, deep]);
        addGlow(context, 'neonPink', {}, (slot) =>
            mesh.box(slot, [-half + 0.06, 0.02, -deep + 0.06], [half - 0.06, 0.07, deep - 0.06]),
        );
        mesh.roundedBox('linen', [-half + 0.05, 0.3, -deep + 0.05], [half - 0.05, 0.52, deep - 0.05], 0.06, 1);
        for (const x of [-0.66, 0, 0.66])
            drawCushion(mesh, x === 0 ? 'linen' : cushions, [x, 0.74, -deep + 0.24], [0.56, 0.42, 0.16], [-0.3, 0, 0]);
        for (const x of [-half + 0.05, half - 0.05])
            for (const z of [-deep + 0.05, deep - 0.05])
                mesh.box('schoolPlasterWhite', [x - 0.04, 0.3, z - 0.04], [x + 0.04, top, z + 0.04]);
        mesh.box('linen', [-half, top, -deep], [half, top + 0.02, deep]);
        for (const x of [-half + 0.05, half - 0.05])
            mesh.taperedTube('linen', [x, top, -deep + 0.16], [x, 0.4, -deep + 0.16], [0.14, 0.06], 7);
        context.addSeat([0, 0.52, 0.55], { posture: 'reclined' });
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
    });

/** The floor a round banquette takes, its open side at +z. */
export const banquetteSize: Vec2 = [2.7, 2.1];

/** A horseshoe of buttoned velvet, open at +z, round a chrome table with a lamp on it, light glowing out from under it. */
export const addBanquette = (context: ChunkContext, placement: PropPlacement, velvet: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const middle = -0.05;
        const pieces = 7;
        for (let piece = 0; piece < pieces; piece++) {
            // Round the back, from one arm of the horseshoe to the other.
            const angle = Math.PI * (-0.08 + (1.16 * piece) / (pieces - 1));
            const at = (reach: number, y: number): Vec3 => [
                Math.cos(angle) * reach,
                y,
                middle - Math.sin(angle) * reach,
            ];
            const turn: Vec3 = [0, angle + Math.PI / 2, 0];
            mesh.orientedBox(velvet, at(0.95, 0.31), [0.56, 0.24, 0.5], turn, 0.05);
            mesh.orientedBox(velvet, at(1.18, 0.62), [0.64, 0.66, 0.14], turn, 0.06);
            mesh.orientedBox('clubSpeaker', at(0.98, 0.1), [0.5, 0.18, 0.36], turn);
        }
        addGlow(context, 'neonPink', {}, (slot) =>
            mesh.torus(slot, [0, 0.06, middle], 0.76, 0.012, { arc: Math.PI, turn: Math.PI }),
        );
        mesh.cylinder('chrome', [0, middle], 0.36, [0.68, 0.71], { segments: 18 });
        mesh.cylinder('chrome', [0, middle], 0.04, [0, 0.68], { segments: 8 });
        mesh.cylinder('chrome', [0, middle], 0.2, [0, 0.02], { segments: 14 });
        addGlow(context, 'bulbWarm', { lightPosition: [0, 1.15, middle], candela: 4 }, (slot) =>
            mesh.cylinder(slot, [0, middle], 0.05, [0.76, 0.9], { segments: 8 }),
        );
        for (const x of [-0.2, 0.18]) mesh.cylinder('glass', [x, middle + 0.12], 0.03, [0.71, 0.86], { segments: 6 });
        context.addSurface(rectAround([0, middle], 0.25), 0.71, 'table');
        context.addBoxCollider({ x0: -1.28, z0: -1.05, x1: 1.28, z1: 0.4 });
    });

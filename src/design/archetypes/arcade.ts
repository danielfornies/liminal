import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import { addArcadeCabinet, addVendingMachine, neonColors } from '../../construction/props/cityProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    alongWall,
    axisFrame,
    cellularPlan,
    claimAgainstRoomWall,
    nudged,
    preferredAxis,
    solidSides,
} from './recipes';

const neonBehavior = (context: ChunkContext): LightBehavior =>
    context.random.chance(0.85) ? { kind: 'buzz' } : { kind: 'flicker' };

/** A straight neon tube just under the ceiling, down the frame's axis at `across`. */
const ceilingNeon = (context: ChunkContext, frame: AxisFrame, across: number, material: MaterialKey): void => {
    const y = context.ceilingHeight - 0.08;
    const point = (along: number): Vec3 => {
        const [x, z] = frame.point(along, across);
        return [x, y, z];
    };
    addNeonTube(
        context,
        [point(1.2), point(context.size - 1.2)],
        { material, behavior: neonBehavior(context), candela: 9, radius: 0.03 },
        [0, -0.4, 0],
    );
};

/** Cabinets back to back down the axis at `across`, each pair facing out into an aisle. */
const cabinetRow = (context: ChunkContext, frame: AxisFrame, across: number): void => {
    const { random, size } = context;
    for (let along = 2.2; along < size - 2.2; along += 0.8) {
        for (const sign of [-1, 1] as const) {
            const center = across + sign * 0.45;
            const footprint = frame.rect(
                [along - 0.38, along + 0.38],
                sign > 0 ? [center - 0.42, center + 0.56] : [center - 0.56, center + 0.42],
            );
            if (random.chance(0.12) || !context.placement.claim(footprint)) continue;

            // Back to back they have been shoved about: a few degrees off, one a little out of the row.
            const placement = nudged(
                random,
                { position: frame.point(along, center), turns: frame.facingAcross(sign) },
                0.05,
                0.03,
            );
            addArcadeCabinet(context, placement, random.pick(neonColors), {
                isOn: random.chance(0.85),
                castsLight: random.chance(0.25),
            });
            if (random.chance(0.12)) stool(context, frame, along, center + sign * random.range(0.9, 1.3));
        }
    }
};

/** A round stool left at a cabinet, pushed back from it and turned a little. */
const stool = (context: ChunkContext, frame: AxisFrame, along: number, across: number): void => {
    const position = frame.point(along + context.random.range(-0.2, 0.2), across);
    if (!context.placement.claim(rectAround(position, 0.22))) return;

    context.mesh.cylinder('metalDark', position, 0.025, [0, 0.58], { segments: 5 });
    context.mesh.cylinder('plasticRed', position, 0.17, [0.58, 0.64], { segments: 8 });
    context.addCircleCollider(position, 0.2);
};

const gameHall: Archetype = {
    zone: 'arcade',
    label: 'Game hall',
    weight: 3,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        for (const across of [4, 8, 12]) cabinetRow(context, frame, across);
        for (const across of [2, 6, 10, 14]) {
            if (random.chance(0.8)) ceilingNeon(context, frame, across, random.pick(neonColors));
        }
        for (const side of solidSides(context)) {
            alongWall(context, side, 3.2, [0.9, 0.8], (position, turns) => {
                if (random.chance(0.4))
                    addVendingMachine(
                        context,
                        nudged(random, { position, turns }, 0.06, 0.05),
                        random.pick(['plasticRed', 'metalPaint', 'plasticYellow'] as const),
                    );
            });
        }
        if (random.chance(0.5)) context.mesh.level('fabricDark', frame.rect([1.5, size - 1.5], [2.8, 13.2]), 0.005);
    },
};

/** A neon outline on a wall plane: points given as `(along, height)` and turned into chunk space. */
const neonSign = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    outline: Vec2[],
    options: { material: MaterialKey; closed: boolean; towards: 1 | -1 },
): void => {
    const points = outline.map(([along, height]): Vec3 => {
        const [x, z] = frame.point(along, across);
        return [x, height, z];
    });
    const [ox, oz] = frame.point(0, options.towards * 0.6);
    const [bx, bz] = frame.point(0, 0);
    addNeonTube(
        context,
        points,
        { material: options.material, closed: options.closed, behavior: neonBehavior(context), candela: 4 },
        [ox - bx, -0.3, oz - bz],
    );
};

/** Shapes a shop sign may take, fitted into `[start, end]` along and `[bottom, top]` high. */
const signOutlines = (
    context: ChunkContext,
    [start, end]: Vec2,
    [bottom, top]: Vec2,
): { points: Vec2[]; closed: boolean } => {
    const shape = context.random.integer(0, 2);
    if (shape === 0)
        return {
            points: [
                [start, bottom],
                [end, bottom],
                [end, top],
                [start, top],
            ],
            closed: true,
        };
    if (shape === 1) {
        const teeth = Math.max(3, Math.round((end - start) / 0.35));
        return {
            points: Array.from(
                { length: teeth + 1 },
                (_, index): Vec2 => [start + ((end - start) * index) / teeth, index % 2 ? top : bottom],
            ),
            closed: false,
        };
    }
    const middle = (start + end) / 2;
    const radius = (top - bottom) / 2;
    return {
        points: Array.from({ length: 14 }, (_, index): Vec2 => {
            const angle = (index / 14) * Math.PI * 2;
            return [middle + Math.cos(angle) * radius * 1.3, (top + bottom) / 2 + Math.sin(angle) * radius];
        }),
        closed: true,
    };
};

/** What a shop still holds: a drinks machine, a pair of cabinets against its back wall, or nothing. */
const stockShop = (context: ChunkContext, room: Rect, back: Side): void => {
    const { random } = context;
    const contents = random.integer(0, 3);
    if (contents === 0) {
        const spot = claimAgainstRoomWall(context, room, back, [0.9, 0.8], 0.45);
        if (spot) addVendingMachine(context, spot, random.pick(['plasticRed', 'metalPaint'] as const));
    } else if (contents < 3) {
        for (const offset of [-0.45, 0.45]) {
            const spot = claimAgainstRoomWall(context, room, back, [0.76, 1], 0.45, offset);
            if (spot) addArcadeCabinet(context, spot, random.pick(neonColors), { castsLight: offset > 0 });
        }
    }
};

const neonPassage: Archetype = {
    zone: 'arcade',
    label: 'Neon passage',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { random } = context;
        const { rooms, frame, corridor } = cellularPlan(context, { corridorWidth: 2.8, roomLength: [3, 4.4] });
        ceilingNeon(context, frame, corridor[0] + 0.5, random.pick(neonColors));
        if (random.chance(0.6)) ceilingNeon(context, frame, corridor[1] - 0.5, random.pick(neonColors));
        for (const room of rooms) {
            const along: Vec2 = frame.axis === 'x' ? [room.rect.x0, room.rect.x1] : [room.rect.z0, room.rect.z1];
            const acrossRange: Vec2 = frame.axis === 'x' ? [room.rect.z0, room.rect.z1] : [room.rect.x0, room.rect.x1];
            const facesHigher = acrossRange[1] <= corridor[0] + 0.01;
            const wall = facesHigher ? corridor[0] + 0.09 : corridor[1] - 0.09;
            if (random.chance(0.85)) {
                const outline = signOutlines(context, [along[0] + 0.5, along[1] - 0.5], [2.65, 3.55]);
                neonSign(context, frame, wall, outline.points, {
                    material: random.pick(neonColors),
                    closed: outline.closed,
                    towards: facesHigher ? 1 : -1,
                });
            }
            const back = frame.acrossSides[facesHigher ? 0 : 1];
            stockShop(context, room.rect, back);
        }
    },
};

export const arcadeArchetypes = { gameHall, neonPassage } satisfies Record<string, Archetype>;

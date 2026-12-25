import type { ChunkContext } from '../../construction/ChunkContext';
import { alongToFaceX, drawInWallFrame } from '../../construction/elements/facadeSite';
import { addGlow } from '../../construction/elements/lighting';
import { addPool } from '../../construction/elements/pool';
import { addBarrelVault, addCrossVaults, addVaultRib } from '../../construction/elements/vaults';
import { addChandelier } from '../../construction/props/grandProps';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { type AxisFrame, isSolidAt } from './recipes';

/** A great brick barrel's measures: it springs over the heads of the doorways and rises in a low oval. */
const barrel = { spring: 3.6, rise: 3.3, ribEvery: 3.2 } as const;

/**
 * Roofs the room with one brick barrel from wall to wall along `frame`, a course of brick standing out under it at
 * every rib: the sewer as its builders meant it, a tunnel rather than a room.
 */
export const roofWithBarrel = (context: ChunkContext, frame: AxisFrame): void => {
    const { size } = context;
    context.raiseCeiling(barrel.spring + barrel.rise + 0.1);
    const { ceiling } = context.info.zone.materials;
    const wall = worldConfig.wallHalfThickness;
    addBarrelVault(context, frame.rect([0, size], [wall, size - wall]), frame.axis, {
        springHeight: barrel.spring,
        rise: barrel.rise,
        material: ceiling,
        capEnds: true,
    });
    for (let along = barrel.ribEvery / 2; along < size; along += barrel.ribEvery)
        addVaultRib(context, frame.axis, {
            springHeight: barrel.spring,
            rise: barrel.rise,
            radius: size / 2 - wall,
            centre: size / 2,
            along,
            width: 0.5,
            drop: 0.22,
            material: ceiling,
        });
};

/** A round hole in a wall: how far its middle stands over the floor, how wide it is, and how many bars close it, if it is barred. */
type RoundMouth = { height: number; radius: number; bars?: number };

/** Draws the ring of concrete round a mouth and the bars across it, in the frame of the wall's face. */
const frameMouth = (context: ChunkContext, x: number, { height, radius, bars = 0 }: RoundMouth): void => {
    const { mesh } = context;
    mesh.torus('sewerConcrete', [x, height, 0.02], radius + 0.05 * radius, 0.11 * radius, { axis: 'z' });
    const thickness = 0.012 + radius * 0.01;
    for (let bar = 1; bar < bars; bar++) {
        const offset = radius * (-1 + (2 * bar) / bars);
        const reach = Math.sqrt(radius ** 2 - offset ** 2);
        mesh.tube('metalDark', [x + offset, height - reach, 0.12], [x + offset, height + reach, 0.12], thickness, 5);
    }
    if (!bars) return;

    for (const offset of [-0.4 * radius, 0.4 * radius]) {
        const reach = Math.sqrt(radius ** 2 - offset ** 2);
        mesh.tube('metalDark', [x - reach, height + offset, 0.12], [x + reach, height + offset, 0.12], thickness, 5);
    }
};

/** A round culvert in the wall at `side`, black inside, where the wall has room for it. */
export const addRoundMouth = (context: ChunkContext, side: Side, along: number, mouth: RoundMouth): void => {
    if (!isSolidAt(context, side, along, mouth.radius + 0.3)) return;

    drawInWallFrame(context.mesh, side, 0, () => {
        const x = alongToFaceX(side, along);
        context.mesh.tube('darkPaint', [x, mouth.height, 0], [x, mouth.height, 0.03], mouth.radius, 20, true);
        frameMouth(context, x, mouth);
    });
};

export const greatMouth = { height: 2.65, radius: 2.35, bars: 9 } as const satisfies RoundMouth;

/**
 * The mouth the sewer empties through: a round of pale night in the wall at `side`, wider than the water under it, ringed in
 * concrete and barred. It lights the whole tunnel, and nothing else does.
 */
export const addGreatMouth = (context: ChunkContext, side: Side, along: number): void =>
    drawInWallFrame(context.mesh, side, 0, () => {
        const { height, radius } = greatMouth;
        const x = alongToFaceX(side, along);
        const light = { lightPosition: [x, height, 1.6] as Vec3, candela: 34, behavior: { kind: 'steady' } as const };
        addGlow(context, 'streetGlow', light, (slot) =>
            context.mesh.tube(slot, [x, height, 0.01], [x, height, 0.03], radius, 32, true),
        );
        frameMouth(context, x, greatMouth);
    });

/** The chandelier hall's measures: vaults on four piers, the water between them. */
const hall = { spring: 3.5, pier: 0.5, water: 5.1 } as const;

/** A square brick pier of the chandelier hall, on a foot of concrete, stepping out twice to take the vaults. */
const addBrickPier = (context: ChunkContext, position: Vec2): void => {
    const { mesh } = context;
    const { wallLower, wallUpper } = context.info.zone.materials;
    const block = (material: typeof wallUpper, half: number, bottom: number, top: number) => {
        const rect = rectAround(position, half);
        mesh.box(material, [rect.x0, bottom, rect.z0], [rect.x1, top, rect.z1], bottom === 0 ? ['bottom'] : []);
    };
    block('sewerConcrete', hall.pier + 0.1, 0, 0.35);
    block(wallLower, hall.pier, 0.35, 1.1);
    block(wallUpper, hall.pier, 1.1, hall.spring - 0.4);
    block('sewerConcrete', hall.pier + 0.1, hall.spring - 0.4, hall.spring - 0.2);
    block('sewerConcrete', hall.pier + 0.2, hall.spring - 0.2, hall.spring + 0.05);
    context.addBoxCollider(rectAround(position, hall.pier + 0.1));
};

/**
 * A hall under the streets that somebody once dressed for a visit: brick vaults on four piers over a square of black
 * water, and one crystal chandelier hanging low over it, lit, with itself hanging the other way up beneath it. There is
 * no other light in it and nothing else at all. Cologne has one, from the day the emperor came to see the drains.
 */
export const chandelierHall: Archetype = {
    zone: 'sewer',
    label: 'Chandelier over the water',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { size } = context;
        context.standAlone();
        context.raiseCeiling(hall.spring + size / 4 + 0.2);
        const { ceiling } = context.info.zone.materials;
        const { piers } = addCrossVaults(context, {
            spring: hall.spring,
            material: ceiling,
            rib: 'sewerConcrete',
            bays: 2,
        });
        for (const pier of piers) {
            context.placement.reserve(rectAround(pier, hall.pier + 0.2));
            addBrickPier(context, pier);
        }
        addPool(context, rectOf(hall.water, hall.water, size - hall.water, size - hall.water), {
            depth: 1.2,
            copingWidth: 0.35,
            finish: { coping: 'sewerConcrete', tile: 'sewerSlime', water: 'stillBlackWater', lane: 'sewerConcrete' },
            underwaterLights: false,
        });
        addChandelier(context, [size / 2, size / 2], 1.75, 1.25);
        context.addSight([size / 2, size / 2], 1.6, 'wondrous');
    },
};

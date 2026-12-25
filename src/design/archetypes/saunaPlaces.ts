import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addBacklitWindow } from '../../construction/elements/backlit';
import { addBulb } from '../../construction/elements/lighting';
import { addBirchPole, addEmberTrench, addSaltPillar } from '../../construction/props/saunaHallProps';
import { addSaunaStove, addTieredBenches, addWoodenTub } from '../../construction/props/saunaProps';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { axisFrame, axisFrameTowards, footprintOf, gridCenters, preferredAxis, solidSides, twinsIn } from './recipes';

/** The great rooms of the saunas, each a hall made of one thing: birch, salt, embers, black water, tubs. */

const charred = { floor: 'charFloor', ceiling: 'charWood', wallLower: 'charWood', wallUpper: 'charWood' } as const;
const salted = { floor: 'saltFloor', ceiling: 'saltBrick', wallLower: 'saltBrick', wallUpper: 'saltBrick' } as const;

/**
 * A banya under a roof of birch: hundreds of bundles of twigs hung in rows to dry, close enough overhead to brush your
 * hair, and one stove glowing among the benches below.
 */
const banya: Archetype = {
    zone: 'sauna',
    label: 'Banya',
    weight: 2,
    build: (context) => {
        context.standAlone();
        context.raiseCeiling(3.05);
        const { size, placement } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const frame = axisFrame(preferredAxis(context));
        const stove = { position: middle, turns: frame.facingAcross(1) };
        if (placement.claim(rectAround(middle, 0.9))) addSaunaStove(context, stove);
        const alike = twinsIn(context);
        for (const facing of [1, -1] as const) {
            const bench = {
                position: frame.point(size / 2, size / 2 - facing * 3.2),
                turns: frame.facingAcross(facing),
            };
            if (placement.claim(footprintOf(bench, [5, 1.3]))) alike(() => addTieredBenches(context, bench, 5));
        }
        const lamp = frame.point(size / 2, size / 2 - 1.5);
        addBulb(context, [lamp[0], 2.05, lamp[1]], { state: 'lit', cableTop: 2.95, candela: 7 });
        for (let x = 0.8; x < size - 0.5; x += 1.8) addBirchPole(context, x, 2.92 + Math.sin(x * 0.5) * 0.1);
    },
};

/**
 * A hall of salt: square pillars of rose salt blocks in ranks from floor to ceiling, thick as a small room and near
 * enough together to make lanes, the light coming out of them through every joint.
 */
const saltSauna: Archetype = {
    zone: 'sauna',
    label: 'Salt sauna',
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        context.finishIn(salted);
        context.raiseCeiling(3.4);
        const { size, random, placement, ceilingHeight } = context;
        const half = 0.78;
        const pitch = 3.35;
        const places = [-1.5, -0.5, 0.5, 1.5].map((step) => size / 2 + step * pitch);
        for (const x of places)
            for (const z of places)
                if (placement.claim(rectAround([x, z], half + 0.05)) && context.clearOfStairs(rectAround([x, z], half)))
                    addSaltPillar(
                        context,
                        { position: [x, z], turns: random.pick([0, 1] as const) },
                        half,
                        ceilingHeight,
                    );
        for (const at of [
            [size / 2 - pitch, size / 2 + pitch],
            [size / 2 + pitch, size / 2 - pitch],
        ])
            context.addLight([at[0], 1.7, at[1]], { color: 0xffa27c, candela: 11, behavior: steadyLight });
    },
};

/**
 * A smoke sauna: a trench of live coals down the middle of a charred black hall, and tiers of benches along either side of
 * it, facing one another across the heat.
 */
const smokeSauna: Archetype = {
    zone: 'sauna',
    label: 'Smoke sauna',
    weight: 1.4,
    build: (context) => {
        context.standAlone();
        context.finishIn(charred);
        context.raiseCeiling(4.2);
        const { size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const trench = { position: frame.point(size / 2, size / 2), turns: frame.facingAcross(1) };
        const length = [10.4, 7, 4].find((long) => placement.claim(footprintOf(trench, [long + 0.3, 1.4])));
        if (length) {
            addEmberTrench(context, trench, length);
            for (const along of length > 5 ? [-length / 3.4, length / 3.4] : [0]) {
                const [x, z] = frame.point(size / 2 + along, size / 2);
                context.addLight([x, 0.9, z], { color: 0xff5a22, candela: 16, behavior: { kind: 'fire' } });
            }
        }
        const alike = twinsIn(context);
        for (const facing of [1, -1] as const)
            for (const away of [2.9, 5.2])
                for (const along of [size / 2 - 2.65, size / 2 + 2.65]) {
                    const bench: PropPlacement = {
                        position: frame.point(along, size / 2 - facing * away),
                        turns: frame.facingAcross(facing),
                    };
                    if (placement.claim(footprintOf(bench, [4.8, 1.3])))
                        alike(() => addTieredBenches(context, bench, 4.8));
                }
    },
};

/** A wall of white glass from the floor nearly to the ceiling at `side`, broken only where a door goes through it. */
const glazeWall = (context: ChunkContext, side: Side): void => {
    const { size, ceilingHeight } = context;
    const door = openSpanOf(context.info.edges[side].shape);
    const stretches: Vec2[] = door
        ? [
              [0.7, door[0] - 0.45],
              [door[1] + 0.45, size - 0.7],
          ]
        : [
              [0.7, size / 2 - 0.1],
              [size / 2 + 0.1, size - 0.7],
          ];
    for (const stretch of stretches)
        if (stretch[1] - stretch[0] > 1)
            addBacklitWindow(context, side, stretch, [0.2, ceilingHeight - 0.3], {
                glass: 'backlitMilk',
                frame: 'charWood',
            });
};

/**
 * A lakeside sauna: a charred hall under a skin of black water, so still that it doubles the room, and one boardwalk over
 * it straight to a wall of white light where the lake would be.
 */
const lakeSauna: Archetype = {
    zone: 'sauna',
    label: 'Lakeside sauna',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        context.finishIn(charred);
        context.raiseCeiling(4.4);
        const { size, mesh, random } = context;
        const [wall] = solidSides(context);
        const lake = wall ?? random.pick(sides.filter((side) => context.info.edges[side].shape.kind !== 'open'));
        const frame = axisFrameTowards(lake ?? 'n');
        glazeWall(context, frame.endSide);
        const board = 1.1;
        for (const [from, to] of [
            [0.4, size / 2 - board],
            [size / 2 + board, size - 0.4],
        ]) {
            // A skin of water over black stone: nothing to wade in, so it can be walked out onto.
            mesh.level('stillBlackWater', frame.rect([0.6, size - 0.4], [from, to]), 0.008);
        }
        mesh.level('saunaBench', frame.rect([0.4, size - 0.4], [size / 2 - board, size / 2 + board]), 0.012);
        const [x, z] = frame.point(size - 2.6, size / 2);
        context.addLight([x, 2.6, z], { color: 0xe8f0ff, candela: 22, behavior: steadyLight });
    },
};

/** A room of cold tubs: ranks of the same wooden tub, each brim full and black, a bare bulb hung over every one. */
const coolingTerrace: Archetype = {
    zone: 'sauna',
    label: 'Cooling terrace',
    weight: 1.4,
    build: (context) => {
        context.standAlone();
        context.raiseCeiling(3.6);
        const { size, placement, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const alike = twinsIn(context);
        let lit = 0;
        for (const across of gridCenters(size, 3.7))
            for (const along of gridCenters(size, 3.7)) {
                const position = frame.point(along, across);
                if (!placement.claim(rectAround(position, 1.25))) continue;

                alike(() =>
                    addWoodenTub(
                        context,
                        { position, turns: frame.facingAlong(-1), decay: 'whole' },
                        0.8,
                        'stillBlackWater',
                    ),
                );
                const isLit = lit < 2 && random.chance(0.4);
                if (isLit) lit++;
                addBulb(context, [position[0], 2.35, position[1]], {
                    state: isLit ? 'lit' : 'dead',
                    cableTop: context.ceilingHeight,
                    candela: 12,
                });
            }
    },
};

export const saunaPlaceArchetypes = { banya, saltSauna, smokeSauna, lakeSauna, coolingTerrace } satisfies Record<
    string,
    Archetype
>;

import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addGallery, gallerySides } from '../../construction/elements/galleries';
import { addEdgeGuard } from '../../construction/elements/organic';
import { addColumn } from '../../construction/elements/structure';
import { addDropCeiling } from '../../construction/elements/vaults';
import { addBed, addChandelier } from '../../construction/props/grandProps';
import {
    addCanopyFrame,
    addConsoleTable,
    addLectern,
    addOrangeTree,
    addPew,
} from '../../construction/props/salonProps';
import { rectAround } from '../../shared/rect';
import { oppositeSide } from '../../types/world';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { buildNave, maybeDaylight } from './grandKit';
import { askew, axisFrame, axisFrameTowards, preferredAxis, solidSides, twinsIn } from './recipes';

/** Where the trees of the orangery stand, along both ways. */
const orchard = [2.6, 5.3, 8, 10.7, 13.4] as const;

/**
 * An orangery: walls of paper and leaded glass lit by the sun behind them, a roof of frosted panes, and an orchard of
 * orange trees all clipped alike, in tubs, in ranks as exact as a parade.
 */
const orangery: Archetype = {
    zone: 'palace',
    label: 'Orangery',
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grandLozenge', wallLower: 'marbleWhite', wallUpper: 'marbleWhite' });
        const { random, size } = context;
        maybeDaylight(context, 1, {
            walls: random.integer(2, 3),
            glass: ['backlitLeaded', 'backlitPaper', 'backlitPanesWarm', 'backlitDappled'],
            layout: random.pick(['tall', 'wall', 'tall']),
            frame: 'gold',
        });
        addBacklitCeiling(context, { x0: 4, z0: 4, x1: size - 4, z1: size - 4 }, context.ceilingHeight, {
            glass: random.pick(['backlitLaylight', 'backlitPanesWarm'] as const),
            frame: 'gold',
            strength: 0.8,
        });
        const alike = twinsIn(context);
        for (const x of orchard)
            for (const z of orchard) {
                const footprint = rectAround([x, z], 0.4);
                if (context.clearOfStairs(footprint) && context.placement.claim(footprint))
                    alike(() => addOrangeTree(context, { position: [x, z], turns: 0, decay: 'whole' }, 3.1));
            }
    },
};

/**
 * A chapel: a lofty nave between low arcaded aisles with a clerestory of leaded glass, rows of pews facing an
 * altar table at one end, a lectern at its side, and over the entrance a gallery for those who do not kneel.
 */
const chapel: Archetype = {
    zone: 'palace',
    label: 'Chapel',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        context.standAlone();
        const { random, size } = context;
        context.raiseCeiling(8.6);
        const aisleHeight = 4.2;
        maybeDaylight(context, 1, {
            walls: 2,
            glass: ['backlitLeaded', 'backlitLeaded', 'backlitPanesWarm'],
            layout: 'tall',
            frame: 'marbleWhite',
            strength: 1.3,
            top: aisleHeight - 0.6,
        });
        const frame = axisFrame(preferredAxis(context));
        const toEnd = random.chance(0.5) ? 1 : -1;
        const entry = toEnd === 1 ? frame.startSide : frame.endSide;
        const tribune = 3.4;
        const upstairs = gallerySides(context, 3.8, 0.4, tribune).includes(entry);
        const reach = upstairs ? tribune + 0.4 : 0;
        buildNave(context, frame, {
            aisle: 3,
            aisleHeight,
            along: toEnd === 1 ? [reach, size] : [0, size - reach],
            bays: upstairs ? 4 : 5,
            material: 'marbleWhite',
            clerestory: 'backlitLeaded',
        });
        if (upstairs)
            addGallery(context, {
                sides: [entry],
                height: 3.8,
                depth: tribune,
                thickness: 0.4,
                floor: 'woodPanel',
                fascia: 'marbleWhite',
                underside: 'palaceWall',
                guard: { style: 'balustrade', material: 'marbleWhite' },
                stair: {
                    width: 1.3,
                    ...stairOf(stairLookFor(context)),
                    guard: { style: 'balustrade', material: 'marbleWhite' },
                },
            });
        // Far enough in that a doorway in the end wall opens behind it.
        const altarAt = toEnd === 1 ? size - 3.4 : 3.4;
        const altar = frame.point(altarAt, size / 2);
        if (context.placement.claim(frame.rect([altarAt - 0.6, altarAt + 0.6], [size / 2 - 1.3, size / 2 + 1.3]))) {
            addConsoleTable(context, { position: altar, turns: frame.facingAlong(-toEnd as 1 | -1) }, 2.4);
            addLectern(context, {
                position: frame.point(altarAt + (toEnd === 1 ? -0.2 : 0.2), size / 2 + 2),
                turns: frame.facingAlong(-toEnd as 1 | -1),
            });
        }
        const rows = Math.floor((size - 8 - reach) / 1.7);
        for (let row = 0; row < rows; row++) {
            const along = toEnd === 1 ? 2.5 + reach + row * 1.7 : size - 2.5 - reach - row * 1.7;
            for (const by of [size / 2 - 2.6, size / 2 + 2.6]) {
                const position = frame.point(along, by);
                if (context.placement.claim(frame.rect([along - 0.5, along + 0.5], [by - 1.1, by + 1.1])))
                    addPew(
                        context,
                        { position, turns: frame.facingAlong(toEnd === 1 ? 1 : -1), pose: askew(random, 0.02) },
                        2,
                    );
            }
        }
    },
};

/**
 * A state bedroom: a hall of blue damask with a four-poster in it, railed off on a dais under a lowered ceiling, and
 * nothing else. The floor before it is where the court stood to watch the waking.
 */
const stateBedroom: Archetype = {
    zone: 'palace',
    label: 'State bedroom',
    weight: 1.2,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grandParquet', wallLower: 'grandBlueDamask', wallUpper: 'grandBlueDamask' });
        const { random, size } = context;
        context.raiseCeiling(random.pick([5.5, 6.5]));
        const daylit = maybeDaylight(context, 0.6, {
            walls: 1,
            glass: ['backlitPaper', 'backlitPanesWarm'],
            layout: 'tall',
            frame: 'gold',
        });
        const [behind] = solidSides(context);
        const frame = behind ? axisFrameTowards(oppositeSide[behind]) : axisFrame(preferredAxis(context));
        // The bed stands in an alcove under a lowered ceiling, a step up from the room and railed off from it: against a
        // wall, or with a walk behind it to the doorway there.
        const [back, front] = behind ? [0.3, 5.4] : [2.7, 7.4];
        const alcove = frame.rect([back, front], [3.6, size - 3.6]);
        const bedAt = frame.point(back + 2.6, size / 2);
        if (context.placement.claim(alcove)) {
            addDropCeiling(context, alcove, 4.2, 'grandVelvetBlue');
            context.mesh.box('marbleWhite', [alcove.x0, 0, alcove.z0], [alcove.x1, 0.3, alcove.z1], ['bottom']);
            context.addFloorRegion(alcove, 0.3);
            const turns = frame.facingAlong(1);
            addCanopyFrame(context, { position: bedAt, turns, elevation: 0.3 });
            addBed(context, { position: bedAt, turns, elevation: 0.3 }, 'velvet');
            const rail = { style: 'balustrade', material: 'gold' } as const;
            for (const [from, to] of [
                [3.6, size / 2 - 1.3],
                [size / 2 + 1.3, size - 3.6],
            ])
                addEdgeGuard(context, frame.point(front, from), frame.point(front, to), 0.3, rail);
            for (const across of [3.6, size - 3.6])
                addColumn(context, frame.point(front, across), {
                    style: 'round',
                    radius: 0.22,
                    material: 'marbleWhite',
                });
        }
        if (!daylit) addChandelier(context, [size / 2, size / 2], context.ceilingHeight - 2.6, 0.9);
    },
};

export const palaceRoomArchetypes = {
    orangery,
    chapel,
    stateBedroom,
} satisfies Record<string, Archetype>;

import { rustStripes } from '../../construction/props/fairProps';
import type { Archetype } from './archetype';
import { bigWheel, carouselSquare, chairSwing, dodgems, type FairStyle, midway, teaCups } from './fair';
import { coasterYard, greatWheel, helterClimb, mirrorMaze } from './fairWonders';
import { swanLake, toppledWheel } from './ghostParkLake';
import { scatterTrees } from './openLand';

/** A park left for decades: nothing lights, the paint is gone to rust but for patches of yellow and blue. */
const ghostPark: FairStyle = {
    zone: 'ghostPark',
    lit: 0,
    glow: () => 'bulbs',
    stripes: rustStripes,
    deck: 'concrete',
    rusted: true,
};

/** A room of the park with birches grown up through it, and saplings where the ground is still free. */
const grownOver = (archetype: Archetype): Archetype => ({
    ...archetype,
    build: (context) => {
        archetype.build(context);
        scatterTrees(context, {
            attempts: 26,
            kinds: { birch: 5, aspen: 1.5, dead: 0.5 },
            height: [6, 12],
            spacing: 0.5,
        });
        scatterTrees(context, { attempts: 14, kinds: { birch: 3, aspen: 1 }, height: [1.6, 3.4], spacing: 0.2 });
    },
});

/** The rides of a park nobody has come back to: a rusted wheel with yellow gondolas, dodgems in the leaves. */
export const ghostParkArchetypes = {
    parkWheel: { ...grownOver(bigWheel(ghostPark)), label: 'Rusted wheel', weight: 2 },
    parkDodgems: { ...grownOver(dodgems(ghostPark)), label: 'Dodgems in the leaves', weight: 2 },
    parkSwings: { ...grownOver(chairSwing(ghostPark)), weight: 1.6 },
    parkCarousel: { ...grownOver(carouselSquare(ghostPark)), weight: 1.3 },
    parkMidway: { ...grownOver(midway(ghostPark)), label: 'Stalls in the birches', weight: 1.2 },
    parkTeaCups: { ...grownOver(teaCups(ghostPark)), weight: 1 },
    parkGreatWheel: greatWheel(ghostPark),
    parkCoaster: { ...grownOver(coasterYard(ghostPark)), label: 'Scenic railway in the birches' },
    parkHelterClimb: grownOver(helterClimb(ghostPark)),
    parkMirrorMaze: { ...grownOver(mirrorMaze(ghostPark)), weight: 0.8 },
    swanLake: grownOver(swanLake),
    toppledWheel: grownOver(toppledWheel),
} satisfies Record<string, Archetype>;

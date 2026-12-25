import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addPalm } from '../../construction/props/desertProps';
import { addChandelier, addFlushLight, addReceptionDesk } from '../../construction/props/grandProps';
import { addLiftCore, liftCoreLength } from '../../construction/props/liftCore';
import { addPhoneBooths, boothSize } from '../../construction/props/phoneBooths';
import { addWickerChair } from '../../construction/props/salonProps';
import { expandRect, rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { maybeDaylight } from './grandKit';
import { axisFrame, forwardOf, preferredAxis, twinsIn } from './recipes';

/** The stone a hotel faces its lifts in, one for a whole stretch of it. */
const liftStones = ['marbleWhite', 'grandRoseMarble', 'marbleBlack'] as const;

/**
 * A lift lobby: the lifts stand in the middle of it, in a block of stone up to the ceiling with doors on both sides and a
 * dial over each, no two at the same floor. One of them is here, open and lit, and it is what lights the landing.
 */
const liftLobby: Archetype = {
    zone: 'hotel',
    label: 'Lift lobby',
    weight: 1.1,
    takesStairs: false,
    build: (context) => {
        const { size, mesh } = context;
        context.standAlone();
        context.raiseCeiling(4.8);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const lifts = 3;
        const [half, deep] = [liftCoreLength(lifts) / 2, 1.95];
        const block = frame.rect([middle - half, middle + half], [middle - deep, middle + deep]);
        if (!context.placement.claim(block, { ignoreCorners: true, ignoreWays: true })) return;

        const stone = wingRandom(context.info, 'lifts').pick(liftStones);
        mesh.level('marbleBlack', expandRect(block, 0.5), 0.008);
        const facing = context.random.pick([1, -1] as const);
        addLiftCore(
            context,
            { position: [middle, middle], turns: frame.facingAcross(facing) },
            { lifts, height: context.ceilingHeight, stone },
        );
        const far = frame.point(middle, middle - facing * 5);
        addChandelier(context, far, context.ceilingHeight - 1.5, 0.5);
        context.addSight([middle, middle], 3, 'nostalgic');
    },
};

/** The storey a conservatory stands in, and the palm in it that has grown as far as the glass. */
const conservatoryHeight = 6.8;
const palmHeight = 5.7;

/**
 * A conservatory: a roof of leaded or warm glass lit from above, and one palm that has grown up to it out of a round
 * bed. Eight wicker chairs stand in a ring, all turned to the palm. No lamps; the sun is all it has.
 */
const conservatory: Archetype = {
    zone: 'hotel',
    label: 'Conservatory',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const middle = size / 2;
        context.standAlone();
        context.raiseCeiling(conservatoryHeight);
        const glass = random.pick(['backlitLeaded', 'backlitPanesWarm', 'backlitDappled'] as const);
        addBacklitCeiling(context, rectAround([middle, middle], middle - 3), context.ceilingHeight, {
            glass,
            frame: 'brass',
            strength: 1.1,
        });
        maybeDaylight(context, 0.8, {
            walls: 1,
            glass: ['backlitPanesWarm', 'backlitDappled'],
            layout: 'tall',
            frame: 'brass',
        });
        if (context.placement.claim(rectAround([middle, middle], 1.5))) {
            mesh.cylinder('marbleWhite', [middle, middle], 1.5, [0, 0.42], { segments: 24 });
            mesh.cylinder('plotSoil', [middle, middle], 1.3, [0.42, 0.44], { segments: 24 });
            context.addCircleCollider([middle, middle], 1.5, { top: 0.44 });
            addPalm(context, { position: [middle, middle], turns: 0, elevation: 0.4 }, palmHeight);
        }
        const alike = twinsIn(context, 1);
        for (let chair = 0; chair < 8; chair++) {
            const angle = ((chair + 0.5) / 8) * Math.PI * 2;
            const position: Vec2 = [middle + Math.sin(angle) * 4.6, middle + Math.cos(angle) * 4.6];
            if (!context.placement.claim(rectAround(position, 0.45), { ignoreCorners: true })) continue;

            alike(() => addWickerChair(context, { position, turns: 0, pose: { yaw: angle + Math.PI } }));
        }
        context.addSight([middle, middle], 3, 'wondrous');
    },
};

/** Half the thickness of a reception desk, so that one butts against the side of the next. */
const deskHalf = 0.41;

/**
 * Reception without end: the same desk on all four sides of a square under one chandelier, each with its bell and
 * its ledger, closed at the corners so that nobody was ever behind it. The walls are pigeonholes up to a ceiling nobody could
 * reach, and nearly every key is in.
 */
const receptionEchoes: Archetype = {
    zone: 'hotel',
    label: 'Reception of echoes',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { size } = context;
        const middle = size / 2;
        const length = 4.4;
        context.standAlone();
        context.finishIn({ wallUpper: 'keyRack' });
        context.raiseCeiling(7.4);
        context.placement.claim(rectAround([middle, middle], length / 2 + deskHalf));
        const alike = twinsIn(context);
        for (const turns of [0, 1, 2, 3] as const) {
            const [nx, nz] = forwardOf(turns);
            const position: Vec2 = [
                middle + (nx * length) / 2 + nz * deskHalf,
                middle + (nz * length) / 2 - nx * deskHalf,
            ];
            alike(() => addReceptionDesk(context, { position, turns, decay: 'whole' }, length));
        }
        addChandelier(context, [middle, middle], 2.9, 1.1);
        context.addSight([middle, middle], 3, 'wondrous');
    },
};

/**
 * A telephone room: wooden booths in ranks, back to back, all of them dark but one. In that one the light is on, and the
 * receiver has been left hanging.
 */
const telephoneHall: Archetype = {
    zone: 'hotel',
    label: 'Telephone room',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        context.standAlone();
        context.raiseCeiling(4.2);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const count = 9;
        const half = (count * boothSize.wide) / 2;
        const rows = [middle - 4.1, middle + 4.1].flatMap((spine) =>
            ([-1, 1] as const).map((facing) => ({ across: spine + (facing * boothSize.deep) / 2, facing })),
        );
        const taken = rows.filter(({ across }) =>
            context.placement.claim(
                frame.rect(
                    [middle - half - 0.05, middle + half + 0.05],
                    [across - boothSize.deep / 2, across + boothSize.deep / 2],
                ),
                { ignoreCorners: true, ignoreWays: true },
            ),
        );
        // The one still on the line faces the middle of the room, where every way in looks.
        const inward = taken.filter(({ across, facing }) => Math.sign(middle - across) === facing);
        const calling = random.pick(inward.length ? inward : taken);
        for (const row of taken)
            addPhoneBooths(
                context,
                { position: frame.point(middle, row.across), turns: frame.facingAcross(row.facing) },
                { count, ...(row === calling && { calling: random.integer(1, count - 2) }) },
            );
        for (const across of [1.4, size - 1.4]) addFlushLight(context, frame.point(middle, across), 4);
        context.addSight([middle, middle], 2, 'nostalgic');
    },
};

export const hotelRoomArchetypes = {
    hotelLiftLobby: liftLobby,
    conservatory,
    receptionEchoes,
    telephoneHall,
} satisfies Record<string, Archetype>;

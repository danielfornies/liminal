import type { MaterialKey } from '../../materials/materialCatalog';
import type { Tone } from '../../types/dreamer';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addLimb } from '../elements/nature';
import { addFloatingRock, addPlainChair } from '../elements/surreal';
import { type AnimalPose, type AnimalSpecies, addAnimal, animalExtent } from './animals';
import { addRibcage } from './desertProps';
import { addFigure } from './figures';
import { addGateOfLight, type SkyGlow } from './heavenProps';
import { addHangingCage } from './hellProps';
import { addGrandfatherClock, addIronBed, addUprightPiano } from './homeProps';
import { addRowBoat } from './rockProps';
import { addBlossomTree } from './sacredProps';
import { addGrandPiano } from './salonProps';
import { addColossalHead, addDollhouse, addGiantHand } from './sculptureProps';

/**
 * What hangs in the air round the ways over the clouds, out of anyone's reach: glass whales, a door standing
 * open on light, a swing whose ropes go up out of sight, hands and heads too large for anyone.
 */

/** Where one is set: over the floor plan, how high, and which way it faces. */
export type AdriftPlace = { position: Vec2; elevation: number; yaw: number };

/** What a room lends them: the glass of its ways, and the glow of its lamps. */
export type AdriftLook = { glass: MaterialKey; glow: SkyGlow };

type Draw = (context: ChunkContext, look: AdriftLook) => void;

export type Adrift = {
    /** How far it reaches from its middle, over the floor plan and up and down, in metres. */
    reach: number;
    tall: Vec2;
    tone: Tone;
    weight: number;
    /** Whether it looks towards the way, away from it, or any way at all. */
    faces?: 'way' | 'away';
    draw: Draw;
};

/** An animal in the air, its body `length` long, at a point of the thing's own frame. */
const swimmer = (
    context: ChunkContext,
    [x, y, z]: Vec3,
    options: {
        species: AnimalSpecies;
        pose: AnimalPose;
        material: MaterialKey;
        length: number;
        yaw?: number;
        pitch?: number;
    },
): void => {
    const { species, pose, material, length, yaw = 0, pitch = 0 } = options;
    addAnimal(
        context,
        { position: [x, z], turns: 0, elevation: y, pose: { yaw, pitch }, decay: 'whole' },
        {
            species,
            pose,
            material,
            modelled: true,
            plinthHeight: 0,
            scale: length / animalExtent(species, pose).length,
        },
    );
};

/** A whale swimming by, of the same glass as the ways or of white stone, a calf under it now and then. */
const whale: Draw = (context, { glass }) => {
    const { random } = context;
    const material = random.chance(0.6) ? glass : 'heavenWhite';
    swimmer(context, [0, 0, 0], {
        species: 'whale',
        pose: 'lying',
        material,
        length: 6,
        pitch: random.range(-0.2, 0.2),
    });
    if (random.chance(0.5))
        swimmer(context, [1.6, -1.3, -1.2], { species: 'whale', pose: 'lying', material, length: 2, yaw: 0.2 });
};

/** A shoal of carp turning in a ring, each a little higher than the one before. */
const shoal: Draw = (context, { glass }) => {
    const { random } = context;
    const count = random.integer(7, 11);
    for (let index = 0; index < count; index++) {
        const angle = (index / count) * Math.PI * 1.7;
        const material = index % 3 === 0 ? 'spireGold' : glass;
        swimmer(context, [Math.cos(angle) * 1.7, index * 0.22, Math.sin(angle) * 1.7], {
            species: 'carp',
            pose: 'lying',
            material,
            length: random.range(0.6, 1),
            yaw: -angle,
        });
    }
};

/** Bells of glass trailing threads, a light in the heart of each. */
const jellyfish: Draw = (context, { glass, glow }) => {
    const { mesh, random } = context;
    for (let index = 0; index < 4; index++) {
        const radius = random.range(0.35, 0.85);
        const [x, y, z]: Vec3 = [
            random.range(-1.5, 1.5),
            index * 1.1 + random.range(-0.3, 0.3),
            random.range(-1.5, 1.5),
        ];
        const bell = Array.from({ length: 9 }, (_, step): Vec2 => {
            const angle = (step / 8) * Math.PI * 0.62;
            return [Math.max(0.001, Math.sin(angle) * radius), Math.cos(angle) * radius * 0.8];
        });
        mesh.lathe(glass, [x, y, z], bell.reverse(), 20);
        mesh.sphere(glow.material, [x, y + radius * 0.32, z], radius * 0.14, 10);
        for (let thread = 0; thread < 7; thread++) {
            const angle = (thread / 7) * Math.PI * 2;
            const [dx, dz] = [Math.cos(angle) * radius * 0.7, Math.sin(angle) * radius * 0.7];
            const length = random.range(1.2, 2.6) * radius * 1.6;
            const sway = random.range(-0.25, 0.25);
            addLimb(
                context,
                'heavenWhite',
                [
                    [x + dx, y - radius * 0.1, z + dz],
                    [x + dx * 0.8 + sway, y - length * 0.4, z + dz * 0.8],
                    [x + dx * 0.9 - sway, y - length * 0.75, z + dz * 0.9 + sway],
                    [x + dx * 0.6, y - length, z + dz * 0.6],
                ],
                { radii: [0.016, 0.004], sides: 4, rings: 8 },
            );
        }
    }
};

/** A door of light standing on nothing, a few steps going down from it to nowhere. */
const door: Draw = (context, { glow, glass }) => {
    addGateOfLight(context, { position: [0, 0], turns: 1, elevation: 0 }, glow);
    for (let step = 0; step < 5; step++)
        context.mesh.box(
            glass,
            [-0.75, -0.12 - step * 0.2, 0.4 + step * 0.34],
            [0.75, -0.04 - step * 0.2, 0.7 + step * 0.34],
        );
};

/** A swing hanging still, its two ropes going up and up out of sight. */
const swing: Draw = (context) => {
    const { mesh } = context;
    mesh.roundedBox('heavenWhite', [-0.32, 0, -0.13], [0.32, 0.04, 0.13], 0.015, 1);
    for (const x of [-0.27, 0.27]) mesh.taperedTube('spireGold', [x, 0.02, 0], [x * 1.1, 34, 0], [0.012, 0.006], 5);
};

/** Chairs in a long rising line through the air, every one turned the same way. */
const chairs: Draw = (context) => {
    const count = context.random.integer(7, 10);
    for (let index = 0; index < count; index++) {
        const t = index / (count - 1) - 0.5;
        addPlainChair(
            context,
            {
                position: [t * 5, Math.sin(t * 5) * 0.8],
                turns: 0,
                elevation: index * 0.42,
                pose: { yaw: 0.2, roll: context.random.range(-0.14, 0.14) },
                decay: 'whole',
            },
            'heavenWhite',
        );
    }
};

/** A spiral of steps with nothing under them and nothing at the top. */
const steps: Draw = (context, { glass }) => {
    const { mesh } = context;
    for (let index = 0; index < 22; index++) {
        const angle = index * 0.36;
        const reach = 1.5 - index * 0.03;
        mesh.orientedBox(
            index % 2 ? glass : 'heavenWhite',
            [Math.cos(angle) * reach, index * 0.26, Math.sin(angle) * reach],
            [1.1 - index * 0.02, 0.06, 0.36],
            [0, -angle, 0],
        );
    }
};

/** A head from some colossal statue, tipped back in the air as if asleep. */
const head: Draw = (context) =>
    addColossalHead(
        context,
        {
            position: [0, 0],
            turns: 0,
            elevation: 0,
            pose: { pitch: context.random.range(-0.5, 0.3), roll: context.random.range(-0.4, 0.4) },
            decay: 'whole',
        },
        { height: context.random.range(3, 4.4), material: 'heavenWhite', attitude: 'upright' },
    );

/** A hand held out palm up, something small left on it. */
const offering: Draw = (context) =>
    addGiantHand(
        context,
        { position: [0, 0], turns: 0, elevation: 0, decay: 'whole' },
        {
            height: context.random.range(3, 4.4),
            material: 'heavenWhite',
            gesture: 'offering',
            holding: context.random.pick(['chair', 'sphere', 'house'] as const),
            adrift: true,
        },
    );

/** Something out of a house, adrift and tipped, as large as life or larger. */
const furniture: Draw = (context) => {
    const { random } = context;
    const add = random.pick([addGrandPiano, addUprightPiano, addIronBed, addGrandfatherClock, addRowBoat] as const);
    const pose = { pitch: random.range(-0.35, 0.35), roll: random.range(-0.5, 0.5), scale: random.range(1, 1.7) };
    add(context, { position: [0, 0], turns: 0, elevation: 0, pose, decay: 'whole' });
};

/** A house hanging upside down, too small to live in and too large for a toy. */
const house: Draw = (context) =>
    addDollhouse(
        context,
        {
            position: [0, 0],
            turns: 0,
            elevation: 3,
            pose: { roll: Math.PI, scale: context.random.range(2.4, 3.4) },
            decay: 'whole',
        },
        'heavenWhite',
    );

/** A tree in blossom growing down out of a rock, its crown towards the clouds. */
const invertedTree: Draw = (context) => {
    const height = context.random.range(3, 3.8);
    context.withFrame({ position: [0, 0], turns: 0, elevation: height, pose: { roll: Math.PI }, decay: 'whole' }, () =>
        addBlossomTree(context, [0, 0], height, 'blossomPink'),
    );
    addFloatingRock(context, [0, height + 0.4, 0], 0.9, 'canyonRockBuff');
};

/** Hands clawing up out of the dark at nothing. */
const claws: Draw = (context) => {
    const { random } = context;
    for (let index = 0; index < 3; index++)
        addGiantHand(
            context,
            {
                position: [random.range(-1.3, 1.3), random.range(-1.3, 1.3)],
                turns: 0,
                elevation: index * 0.6,
                pose: { yaw: random.range(0, Math.PI * 2), roll: random.range(-0.3, 0.3) },
                decay: 'whole',
            },
            {
                height: random.range(1.6, 3.4),
                material: 'dreamInk',
                gesture: random.chance(0.5) ? 'reaching' : 'grasping',
                adrift: true,
            },
        );
};

/** People falling, one over another, all stopped where they are. */
const falling: Draw = (context) => {
    const { random } = context;
    for (let index = 0; index < 5; index++)
        addFigure(
            context,
            {
                position: [random.range(-1.2, 1.2), random.range(-1.2, 1.2)],
                turns: 0,
                elevation: index * 1.9,
                pose: {
                    yaw: random.range(0, Math.PI * 2),
                    pitch: random.range(1.9, 3.6),
                    roll: random.range(-0.5, 0.5),
                },
                decay: 'whole',
            },
            {
                pose: random.pick(['armsOpen', 'screaming', 'running', 'clawingUp'] as const),
                style: 'tormented',
                material: 'dreamInk',
            },
        );
};

/** A few people standing together on a rock no way leads to, their backs turned. */
const turnedAway: Draw = (context) => {
    const { random } = context;
    addFloatingRock(context, [0, -1.35, 0], 1.5, 'hellBasalt');
    context.mesh.cylinder('hellBasalt', [0, 0], 1.2, [-0.5, 0], { segments: 11 });
    for (let index = 0; index < 4; index++)
        addFigure(
            context,
            {
                position: [(index - 1.5) * 0.5, random.range(-0.3, 0.3)],
                turns: 0,
                elevation: 0,
                pose: { yaw: random.range(-0.12, 0.12) },
                decay: 'whole',
            },
            { pose: 'standing', style: index === 2 ? 'elongated' : 'classical', material: 'dreamInk' },
        );
};

/** Cages on chains let down out of the red sky, at three heights. */
const cages: Draw = (context) => {
    for (let index = 0; index < 3; index++) {
        const angle = (index / 3) * Math.PI * 2;
        const bottom = index * 1.3;
        addHangingCage(context, [Math.cos(angle) * 1.3, Math.sin(angle) * 1.3], {
            top: bottom + 16,
            bottom,
            height: 1.7,
            radius: 0.5,
        });
    }
};

/** The ribs of something vast, turning over in the air. */
const ribs: Draw = (context) =>
    addRibcage(context, {
        position: [0, 0],
        turns: 0,
        elevation: 0,
        pose: { roll: context.random.range(-0.6, 0.6), pitch: context.random.range(-0.4, 0.4), scale: 1.3 },
        decay: 'whole',
    });

/** One eye as large as a room, open, looking the way its place faces. */
const eye: Draw = (context, { glow }) => {
    const { mesh } = context;
    const radius = 1.6;
    mesh.sphere('heavenWhite', [0, 0, 0], radius, 32);
    mesh.ellipsoid(glow.material, [0, 0, radius * 0.86], [radius * 0.5, radius * 0.17, radius * 0.5], [0, 0, 1], 0, 24);
    mesh.ellipsoid('dreamInk', [0, 0, radius * 0.96], [radius * 0.24, radius * 0.1, radius * 0.24], [0, 0, 1], 0, 18);
    for (const lid of [1, -1])
        for (let index = 0; index < 11; index++) {
            const across = ((index - 5) / 5) * 1.05;
            const [x, y, z] = [Math.sin(across) * radius, lid * Math.cos(across) * radius * 0.72, radius * 0.72];
            mesh.taperedTube(
                'dreamInk',
                [x, y, z * Math.cos(across * 0.6)],
                [x * 1.35, y * 1.4, z * 1.5],
                [0.035, 0.004],
                5,
            );
        }
};

const fairThings: readonly Adrift[] = [
    { reach: 3.1, tall: [-1.4, 1.8], tone: 'wondrous', weight: 3, draw: whale },
    { reach: 2.4, tall: [0, 2.8], tone: 'wondrous', weight: 2, draw: shoal },
    { reach: 2.3, tall: [-2.6, 4.4], tone: 'wondrous', weight: 2.4, draw: jellyfish },
    { reach: 2.2, tall: [-1, 3.5], tone: 'wondrous', weight: 1.8, faces: 'way', draw: door },
    { reach: 0.6, tall: [0, 34], tone: 'nostalgic', weight: 1.4, draw: swing },
    { reach: 2.9, tall: [0, 5], tone: 'sombre', weight: 1.6, draw: chairs },
    { reach: 2.1, tall: [0, 5.8], tone: 'wondrous', weight: 1.2, draw: steps },
    { reach: 2.4, tall: [-0.6, 4.8], tone: 'wondrous', weight: 1.6, faces: 'way', draw: head },
    { reach: 2.4, tall: [0, 3.6], tone: 'wondrous', weight: 1.6, faces: 'way', draw: offering },
    { reach: 2.2, tall: [-1, 3.4], tone: 'nostalgic', weight: 2.2, draw: furniture },
    { reach: 1.8, tall: [0, 3.4], tone: 'nostalgic', weight: 1.4, draw: house },
    { reach: 2.4, tall: [-0.6, 5], tone: 'wondrous', weight: 1.6, draw: invertedTree },
    { reach: 1.9, tall: [-2, 2], tone: 'dreadful', weight: 0.4, faces: 'way', draw: eye },
];

const fallenThings: readonly Adrift[] = [
    { reach: 2.4, tall: [0, 5], tone: 'dreadful', weight: 2.4, draw: claws },
    { reach: 2, tall: [-1.5, 10], tone: 'dreadful', weight: 2.2, draw: falling },
    { reach: 1.6, tall: [-2.8, 2.4], tone: 'dreadful', weight: 2.2, faces: 'away', draw: turnedAway },
    { reach: 2, tall: [0, 20], tone: 'dreadful', weight: 1.8, draw: cages },
    { reach: 2.6, tall: [-0.8, 3], tone: 'dreadful', weight: 1.2, draw: ribs },
    { reach: 1.9, tall: [-2, 2], tone: 'dreadful', weight: 1.8, faces: 'way', draw: eye },
    { reach: 2.3, tall: [-2.6, 4.4], tone: 'dreadful', weight: 1.4, draw: jellyfish },
    { reach: 2.2, tall: [-1, 3.5], tone: 'dreadful', weight: 1.2, faces: 'way', draw: door },
    { reach: 0.6, tall: [0, 34], tone: 'sombre', weight: 1, draw: swing },
    { reach: 2.9, tall: [0, 5], tone: 'sombre', weight: 1, draw: chairs },
];

/** One of the things that drift by the ways, fair or `fallen`, but none of those already `taken`. */
export const pickAdrift = (context: ChunkContext, fallen: boolean, taken: readonly Adrift[]): Adrift => {
    const things = fallen ? fallenThings : fairThings;
    const odds = things.map((thing, index) => [index, taken.includes(thing) ? 0 : thing.weight]);
    return things[Number(context.random.weighted(Object.fromEntries(odds)))];
};

/** Hangs `thing` in the air at `place`, where nobody can reach it, and marks it as worth looking at. */
export const addAdrift = (context: ChunkContext, thing: Adrift, place: AdriftPlace, look: AdriftLook): void => {
    const { position, elevation, yaw } = place;
    context.outOfReach(() =>
        context.withFrame({ position, turns: 0, elevation, pose: { yaw }, decay: 'whole' }, () =>
            thing.draw(context, look),
        ),
    );
    context.addLesserSight(position, thing.reach, thing.tone);
};

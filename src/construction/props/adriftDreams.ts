import type { MaterialKey } from '../../materials/materialCatalog';
import { onCircle } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addLimb } from '../elements/nature';
import { type AnimalPose, type AnimalSpecies, addAnimal, animalExtent } from './animals';
import type { SkyGlow } from './heavenProps';

/**
 * What swims, once in a long while, through the open air between the ways over the clouds, out of anyone's reach. Only
 * things that would swim: the sky holds nothing set down in it.
 */

/** Where one is set: over the floor plan, how high, and which way it faces. */
export type AdriftPlace = { position: Vec2; elevation: number; yaw: number };

/** What a room lends them: the glass of its ways, and its glow. */
export type AdriftLook = { glass: MaterialKey; glow: SkyGlow };

type Draw = (context: ChunkContext, look: AdriftLook) => void;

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
        swimmer(context, onCircle(angle, 1.7, index * 0.22), {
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

/** One of the things that swim by. */
export const pickAdrift = (context: ChunkContext): Draw => context.random.pick([whale, whale, shoal, jellyfish]);

/** Has `draw` swim in the air at `place`, where nobody can reach it, and marks it as worth looking at. */
export const addAdrift = (context: ChunkContext, draw: Draw, place: AdriftPlace, look: AdriftLook): void => {
    const { position, elevation, yaw } = place;
    context.outOfReach(() =>
        context.withFrame({ position, turns: 0, elevation, pose: { yaw }, decay: 'whole' }, () => draw(context, look)),
    );
    context.addLesserSight(position, 3, 'wondrous');
};

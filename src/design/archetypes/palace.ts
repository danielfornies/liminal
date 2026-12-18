import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addPlatform } from '../../construction/elements/platforms';
import { addColumn } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addBanquette, addChandelier, addUrn } from '../../construction/props/grandProps';
import { buildInteriorWall } from '../../construction/walls';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, gridCenters, isSolidAt, preferredAxis, turnsToward } from './recipes';

const fullChunk = (size: number) => ({ x0: 0, z0: 0, x1: size, z1: size });

/** Tall gilt-framed mirrors down a solid wall, with marble pilasters between them. */
const mirrorWall = (context: ChunkContext, side: Side, top: number): void => {
    const { size } = context;
    for (const along of gridCenters(size, 3.2)) {
        if (!isSolidAt(context, side, along, 1)) continue;

        addWallPanel(context, side, [along - 0.8, along + 0.8], [0.9, top], 'chrome', 'gold');
    }
    for (const along of gridCenters(size, 3.2)
        .map((value) => value + 1.6)
        .filter((value) => value < size - 0.5)) {
        if (!isSolidAt(context, side, along, 0.6)) continue;

        const [x, , z] = wallFacePoint(side, along, 0, 0.3);
        addColumn(context, [x, z], { style: 'round', radius: 0.22, material: 'marbleWhite' });
    }
};

/** Velvet benches down the middle of a gallery, facing the mirrors. */
const banquettes = (context: ChunkContext, frame: AxisFrame): void => {
    const middle = context.size / 2;
    for (const along of gridCenters(context.size, 5.33)) {
        for (const sign of [-1, 1] as const) {
            const across = middle + sign * 2.2;
            const footprint = frame.rect([along - 1.1, along + 1.1], [across - 0.35, across + 0.35]);
            if (context.random.chance(0.6) && context.placement.claim(footprint))
                addBanquette(context, { position: frame.point(along, across), turns: frame.facingAcross(sign) }, 2);
        }
    }
};

const mirrorGallery: Archetype = {
    zone: 'palace',
    label: 'Hall of mirrors',
    weight: 3,
    build: (context) => {
        const { size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        for (const side of frame.acrossSides) mirrorWall(context, side, ceilingHeight - 2.6);
        addCeilingBeams(context, fullChunk(size), ['x', 'z'], {
            spacing: 2,
            width: 0.22,
            depth: 0.45,
            material: 'gold',
        });
        for (const along of gridCenters(size, 5.33))
            addChandelier(context, frame.point(along, size / 2), ceilingHeight - 4, 1.3);
        banquettes(context, frame);
    },
};

const grandStair: Archetype = {
    zone: 'palace',
    label: 'Grand staircase',
    weight: 1,
    build: (context) => {
        const { size, ceilingHeight, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const height = random.pick([1.36, 1.7]);
        const landing = frame.rect([middle - 2.6, middle + 2.6], [middle - 2.8, middle + 2.8]);
        addPlatform(context, landing, {
            height,
            material: 'marbleWhite',
            sideMaterial: 'marbleChecker',
            stairs: [
                { side: frame.startSide, width: 3 },
                { side: frame.endSide, width: 3 },
            ],
            railing: { material: 'gold', postSpacing: 0.4, height: 0.95 },
        });
        context.mesh.level(
            'velvet',
            frame.rect([middle - 2.4, middle + 2.4], [middle - 1.4, middle + 1.4]),
            height + 0.006,
        );
        for (const along of [middle - 1.6, middle + 1.6]) {
            for (const across of [middle - 2.1, middle + 2.1]) {
                addUrn(context, { position: frame.point(along, across), turns: 0, elevation: height }, 1.4);
            }
        }
        addChandelier(context, [middle, middle], ceilingHeight - 4.2, 1.6);
        for (const along of [1.6, size - 1.6]) {
            for (const across of [middle - 4.6, middle + 4.6]) {
                addColumn(context, frame.point(along, across), {
                    style: 'round',
                    radius: 0.4,
                    material: 'marbleWhite',
                });
            }
        }
        addCeilingBeams(context, fullChunk(size), ['x', 'z'], {
            spacing: 4,
            width: 0.4,
            depth: 0.7,
            material: 'palaceWall',
        });
    },
};

const enfilade: Archetype = {
    zone: 'palace',
    label: 'Enfilade',
    weight: 2,
    build: (context) => {
        const { size, ceilingHeight, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const doorway = random.range(2.2, 3);
        const rooms = [0, size / 3, (size * 2) / 3, size];
        for (const along of rooms.slice(1, -1)) {
            buildInteriorWall(context, frame.point(along, 0), frame.point(along, size), {
                thickness: 0.4,
                openings: [{ start: middle - doorway / 2, end: middle + doorway / 2, height: 5 }],
            });
            for (const sign of [-1, 1]) {
                const position: Vec2 = frame.point(along + sign * 0.6, middle + (doorway / 2 + 0.5));
                const mirrored: Vec2 = frame.point(along + sign * 0.6, middle - (doorway / 2 + 0.5));
                for (const spot of [position, mirrored]) {
                    if (context.placement.claim(rectAround(spot, 0.36)))
                        addUrn(context, { position: spot, turns: turnsToward([0, 1]) }, 1.5);
                }
            }
        }
        for (let room = 0; room < 3; room++) {
            const along = (rooms[room] + rooms[room + 1]) / 2;
            addChandelier(context, frame.point(along, middle), ceilingHeight - 3.6, 1.1);
            const across = random.pick([middle - 4.8, middle + 4.8]);
            const footprint = frame.rect([along - 1.1, along + 1.1], [across - 0.35, across + 0.35]);
            if (context.placement.claim(footprint))
                addBanquette(
                    context,
                    { position: frame.point(along, across), turns: frame.facingAcross(across < middle ? 1 : -1) },
                    2,
                );
        }
        for (const side of frame.acrossSides) {
            for (let room = 0; room < 3; room++) {
                const along = (rooms[room] + rooms[room + 1]) / 2;
                if (isSolidAt(context, side, along, 1.4))
                    addWallPanel(context, side, [along - 1.1, along + 1.1], [1, ceilingHeight - 2.8], 'chrome', 'gold');
            }
        }
    },
};

export const palaceArchetypes = { mirrorGallery, grandStair, enfilade } satisfies Record<string, Archetype>;

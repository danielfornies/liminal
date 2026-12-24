import { zones } from '../../design/zones';
import type { ChunkInfo } from '../../types/chunk';
import type { EdgeShape, Side, ZoneId } from '../../types/world';
import { sides } from '../../types/world';
import { ChunkContext } from '../ChunkContext';
import { buildShell } from '../shell';
import { planCorners } from '../softening';
import { edgeArch } from '../walls';

/** A chunk of `zone` whose edges are as given, walls elsewhere, every neighbour of `beyond`. */
const chunkInfo = (zone: ZoneId, edges: Partial<Record<Side, EdgeShape>> = {}, beyond: ZoneId = zone): ChunkInfo => ({
    coordinates: { x: 2, z: 3 },
    record: { zone, archetype: 'colonnade', variant: 0 },
    stairSeat: 0,
    zone: zones[zone],
    edges: Object.fromEntries(
        sides.map((side) => [
            side,
            {
                key: side,
                shape: edges[side] ?? { kind: 'wall' },
                neighbor: { zone: beyond, archetype: 'colonnade', variant: 0 },
                rise: 0,
                level: 0,
            },
        ]),
    ) as ChunkInfo['edges'],
    elevation: 0,
    worldSeed: 1,
});

describe('softened rooms', () => {
    test('an empty walled room rounds all four corners over the zone radius', () => {
        const corners = planCorners(new ChunkContext(chunkInfo('brutalist')));
        for (const shape of Object.values(corners)) expect(shape).toEqual({ kind: 'round', radius: 2.6 });
    });

    test('a corner stays sharp, or rounds tighter, where something stands in it', () => {
        const context = new ChunkContext(chunkInfo('brutalist'));
        context.addCircleCollider([2.6, 2.6], 0.3);
        context.addBoxCollider({ x0: 14, z0: 14, x1: 16, z1: 16 });
        const corners = planCorners(context);
        expect(corners.nw.kind === 'round' && corners.nw.radius < 2.6).toBe(true);
        expect(corners.se).toEqual({ kind: 'sharp' });
    });

    test('no corner is rounded where a side is open, nor into an opening', () => {
        const corners = planCorners(
            new ChunkContext(chunkInfo('brutalist', { n: { kind: 'open' }, e: { kind: 'wide', start: 1, end: 6 } })),
        );
        expect(corners.nw).toEqual({ kind: 'none' });
        expect(corners.ne).toEqual({ kind: 'none' });
        expect(corners.se.kind).toBe('round');
    });

    test('rounded corners are solid', () => {
        const context = new ChunkContext(chunkInfo('brutalist'));
        buildShell(context);
        const inCorner = context
            .contents()
            .colliders.filter((collider) => collider.shape === 'segment')
            .map((collider) => (collider.shape === 'segment' ? collider.from : [0, 0]));
        expect(inCorner.length).toBeGreaterThan(8);
    });

    test('a wide opening gets the same arch from both of its chunks', () => {
        const wide: EdgeShape = { kind: 'wide', start: 4, end: 10 };
        const fromSpa = edgeArch(new ChunkContext(chunkInfo('spa', { e: wide }, 'office')), 'e');
        const fromOffice = edgeArch(new ChunkContext(chunkInfo('office', { w: wide }, 'spa')), 'w');
        expect(fromSpa).toBeDefined();
        expect(fromSpa).toEqual(fromOffice);
        expect(fromSpa?.springing).toBeGreaterThanOrEqual(2.2);
    });

    test('a wide opening rounds its jambs into the room where the zone rounds its edges, square elsewhere', () => {
        /** Corners of the wall's own faces in its jamb at x = 5 whose normals turn between the wall and the reveal. */
        const turnedNormals = (zone: ZoneId, shape: EdgeShape) => {
            const context = new ChunkContext(chunkInfo(zone, { n: shape }));
            buildShell(context);
            const { wallLower, wallUpper } = zones[zone].materials;
            const walls = context.mesh.entries().filter(({ slot }) => [wallLower, wallUpper].includes(slot.material));
            return walls.flatMap(({ positions, normals }) =>
                Array.from({ length: positions.length / 3 }, (_, i) => i).filter((i) => {
                    const [x, z] = [positions[i * 3], positions[i * 3 + 2]];
                    const [nx, ny, nz] = [normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]];
                    const inJamb = x > 4.85 && x <= 5 && z < 0.2;
                    return inJamb && Math.abs(ny) < 0.1 && Math.abs(nx) > 0.3 && Math.abs(nz) > 0.3;
                }),
            );
        };
        const wide: EdgeShape = { kind: 'wide', start: 5, end: 11 };
        expect(turnedNormals('spa', wide).length).toBeGreaterThan(0);
        expect(turnedNormals('megastructure', wide)).toEqual([]);
        expect(turnedNormals('spa', { kind: 'door', start: 5, end: 6 })).toEqual([]);
    });

    test('zones without arches keep square heads', () => {
        const wide: EdgeShape = { kind: 'wide', start: 4, end: 10 };
        expect(edgeArch(new ChunkContext(chunkInfo('office', { e: wide })), 'e')).toBeUndefined();
    });
});

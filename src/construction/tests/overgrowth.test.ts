import { archetypes } from '../../design/archetypes';
import { overgrowRoom, overgrowthConfig, overgrowthOf } from '../../design/overgrowth';
import { curatedDream } from '../../design/presets';
import { SeededRandom } from '../../shared/random';
import type { ChunkInfo } from '../../types/chunk';
import { moods } from '../../types/moods';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave, newSave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { drawRipened, drawTurned, natureTurns, type Ripening } from '../elements/overgrowth';
import { addTree } from '../props/forestProps';

const forestInfo = (overgrowth?: number): ChunkInfo => {
    const layout = new WorldLayout(5, emptySave(), { zone: 'forest', archetype: 'forestPath' });
    const info = layout.commitInfo({ x: 4, z: 3 });
    return overgrowth === undefined ? info : { ...info, overgrowth };
};

const drawTree = (context: ChunkContext) =>
    addTree(context, { position: [0, 0], turns: 0 }, { kind: 'broadleaf', height: 10, girth: 0.35 });

describe('nature turning', () => {
    test.each(natureTurns)('a tree %s draws from the room’s stream as a whole one does', (turn) => {
        const whole = new ChunkContext(forestInfo(0));
        whole.withFrame({ position: [8, 8], turns: 0 }, () => drawTree(whole));
        const turned = new ChunkContext(forestInfo(0));
        turned.withFrame({ position: [8, 8], turns: 0, decay: 'whole' }, () =>
            drawTurned(
                turned,
                { turn, form: 'tree', amount: 1, random: new SeededRandom(7), girth: 0.35, ceiling: 18 },
                () => drawTree(turned),
            ),
        );
        expect(turned.random.next()).toBe(whole.random.next());
        expect(turned.mesh.triangleCount).toBeGreaterThan(0);
    });

    test('a room overgrown is built the same each time, and holds more than one left alone', () => {
        const build = (overgrowth: number) => {
            const context = new ChunkContext(forestInfo(overgrowth));
            archetypes.forestPath.build(context);
            return context.mesh.triangleCount;
        };
        expect(build(1)).toBe(build(1));
        expect(build(1)).toBeGreaterThan(build(0));
    });

    test('never turns at home', () => {
        const layout = new WorldLayout(5, emptySave());
        const bedroom = new ChunkContext(layout.commitInfo({ x: 0, z: 0 }));
        expect(bedroom.info.record.zone).toBe('bedroom');
        expect(overgrowthOf(bedroom)).toBe(0);
    });
});

/** The amounts a room is looked at as it ripens. */
const stages = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1];

describe('nature ripening', () => {
    const cornersOf = (context: ChunkContext, kind: 'petal' | 'lichen' | 'shimmerCrystal'): string[] =>
        context.mesh
            .entries()
            .filter(({ slot }) => slot.material.startsWith(kind))
            .flatMap(({ positions }) =>
                Array.from({ length: positions.length / 9 }, (_, index) =>
                    [...positions.slice(index * 9, index * 9 + 9)].map((value) => value.toFixed(3)).join(),
                ),
            );

    const ripe = (amount: number, course: Pick<Ripening, 'first' | 'stranger'>, seed = 7) => {
        const context = new ChunkContext(forestInfo(0));
        context.withFrame({ position: [8, 8], turns: 0, decay: 'whole' }, () =>
            drawRipened(
                context,
                { ...course, form: 'tree', amount, thickness: 1, seed, girth: 0.35, ceiling: 18 },
                () => drawTree(context),
            ),
        );
        return context;
    };

    test.each([
        ['blooming', 'petal', undefined],
        ['blooming', 'petal', 'crystal'],
        ['blooming', 'petal', 'tumorous'],
        ['blooming', 'petal', 'doubled'],
        ['blooming', 'petal', 'body'],
        ['lichen', 'lichen', 'crystal'],
    ] as const)('a tree %s keeps every %s it had, turning %s', (first, kind, stranger) => {
        let most = 0;
        for (const seed of [3, 7, 11]) {
            let before = cornersOf(ripe(0.1, { first }, seed), kind);
            for (const amount of stages) {
                const after = cornersOf(ripe(amount, { first, stranger }, seed), kind);
                const kept = new Set(after);
                expect(before.filter((corner) => !kept.has(corner))).toEqual([]);
                before = after;
            }
            most = Math.max(most, before.length);
        }
        expect(most).toBeGreaterThan(0);
    });

    test('crystal only creeps further', () => {
        let before: string[] = [];
        for (const amount of stages) {
            const after = cornersOf(ripe(amount, { first: 'lichen', stranger: 'crystal' }), 'shimmerCrystal');
            const kept = new Set(after);
            expect(before.filter((corner) => !kept.has(corner))).toEqual([]);
            expect(after.length).toBeGreaterThan(0);
            before = after;
        }
    });

    test('a tree that has turned stays turned, and more do', () => {
        const turnedIn = (amount: number): Set<number> => {
            const context = new ChunkContext(forestInfo(amount));
            return new Set(
                Array.from({ length: 24 }, (_, index) => index).filter((index) => {
                    const own = new ChunkContext(forestInfo(0));
                    const start = context.mesh.triangleCount;
                    const [position, options] = [
                        [2 + (index % 6) * 2.3, 2 + Math.floor(index / 6) * 3] as [number, number],
                        { kind: 'broadleaf', height: 10, girth: 0.35 } as const,
                    ];
                    context.withRandom(new SeededRandom(index), () =>
                        addTree(context, { position, turns: 0 }, options),
                    );
                    own.withRandom(new SeededRandom(index), () =>
                        addTree(own, { position, turns: 0, decay: 'whole' }, options),
                    );
                    return context.mesh.triangleCount - start !== own.mesh.triangleCount;
                }),
            );
        };
        const sizes = stages.map(turnedIn).map((turned, stage, all) => {
            if (stage > 0) for (const index of all[stage - 1]) expect(turned.has(index)).toBe(true);
            return turned.size;
        });
        expect(sizes[sizes.length - 1]).toBeGreaterThan(sizes[0]);
    });

    test.each(moods)('a %s room ripens within what it may spend', (mood) => {
        for (const id of ['birchGrove', 'pinewood', 'bog'] as const) {
            const info = new WorldLayout(7, emptySave(), { zone: 'forest', archetype: id, mood }).commitInfo({
                x: 1,
                z: 1,
            });
            const trianglesAt = (overgrowth: number) => {
                const context = new ChunkContext({ ...info, overgrowth });
                archetypes[id].build(context);
                return context.mesh.triangleCount;
            };
            const added = trianglesAt(1) - trianglesAt(0);
            expect(added).toBeGreaterThan(0);
            expect(added).toBeLessThan(overgrowthConfig.ripening.allowance * 1.3);
        }
    });

    test('a room keeps every piece of growth that has come into it, in the order they came', () => {
        const most: number[] = [];
        for (const seed of [5, 7, 8, 11, 14]) {
            const layout = new WorldLayout(seed, emptySave(), { zone: 'office', archetype: 'openPlan' });
            const info = layout.commitInfo({ x: 1, z: 1 });
            expect(info.record.ripens).toBe(true);
            const grown = stages.map((overgrowth) => overgrowRoom(new ChunkContext({ ...info, overgrowth })));
            grown.forEach((pieces, stage) => {
                if (stage > 0) expect(pieces.slice(0, grown[stage - 1].length)).toEqual(grown[stage - 1]);
            });
            most.push(grown[grown.length - 1].length);
        }
        expect(Math.max(...most)).toBe(overgrowthConfig.mostPieces);
    });

    test('a bough or a body leaves the cornice of a tall room whole over it', () => {
        const seen = new Set<string>();
        for (let seed = 1; seed <= 30; seed++) {
            const layout = new WorldLayout(seed, emptySave(), { zone: 'office', archetype: 'openPlan' });
            const context = new ChunkContext({ ...layout.commitInfo({ x: 1, z: 1 }), overgrowth: 1 });
            context.raiseCeiling(6.8);
            const taken: number[] = [];
            const mountOnWall = context.mountOnWall.bind(context);
            context.mountOnWall = (side, along, heights) => {
                const free = mountOnWall(side, along, heights);
                if (free) taken.push(heights[1]);
                return free;
            };
            // Of all that grows, only what comes out of the floor takes no wall.
            const onWalls = overgrowRoom(context).filter((piece) => piece !== 'heave' && piece !== 'meadow');
            expect(taken).toHaveLength(onWalls.length);
            onWalls.forEach((piece, index) => {
                if (piece !== 'bough' && piece !== 'bodyInWall') return;

                seen.add(piece);
                expect(taken[index]).toBeLessThan(context.ceilingHeight - 1);
            });
        }
        expect([...seen].sort()).toEqual(['bodyInWall', 'bough']);
    });

    test('a room visited before any ripened grows as it did', () => {
        const info = forestInfo(0.6);
        const { ripens, ...record } = info.record;
        expect(ripens).toBe(true);
        const build = (visited: ChunkInfo) => {
            const context = new ChunkContext(visited);
            archetypes.forestPath.build(context);
            return context.mesh.triangleCount;
        };
        expect(build({ ...info, record })).not.toBe(build(info));
    });

    test('a world made by hand does not ripen', () => {
        const layout = new WorldLayout(5, newSave(curatedDream));
        expect(layout.chunk({ x: 2, z: 0 }).ripens).toBeUndefined();
    });
});

import { archetypes } from '../design/archetypes';
import type { ChunkCoordinates, ChunkRecord } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import { element } from './dom';

export type HudState = {
    zone: ZoneDefinition;
    coordinates: ChunkCoordinates;
    record: ChunkRecord;
    seed: number;
    architect: boolean;
};

/** Silent while playing; in architect mode, the zone, where you stand and what the generator put there. */
export class Hud {
    private readonly root = element('div', { className: 'hud' });
    private lastText = '';

    constructor(parent: HTMLElement) {
        parent.append(this.root);
    }

    update({ zone, coordinates, record, seed, architect }: HudState): void {
        const lines = architect
            ? [
                  zone.label,
                  `chunk ${coordinates.x}, ${coordinates.z} · ${archetypes[record.archetype].label} · variant ${record.variant}`,
                  `seed ${seed}`,
              ]
            : [];
        const text = lines.join('\n');
        if (text === this.lastText) return;

        this.lastText = text;
        this.root.textContent = text;
    }
}

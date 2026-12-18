import { archetypes } from '../design/archetypes';
import { type PresetId, worldPreset } from '../design/presets';
import type { ChunkCoordinates, ChunkRecord } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import { element } from './dom';

export type HudState = {
    zone: ZoneDefinition;
    coordinates: ChunkCoordinates;
    record: ChunkRecord;
    seed: number;
    preset: PresetId;
    architect: boolean;
};

/**
 * Silent while playing; in architect mode, the zone in the dreamer's voice, and beneath it in type where you
 * stand and what the generator put there.
 */
export class Hud {
    private readonly root = element('div', { className: 'hud' });
    private lastText = '';

    constructor(parent: HTMLElement) {
        parent.append(this.root);
    }

    update({ zone, coordinates, record, seed, preset, architect }: HudState): void {
        const lines = architect
            ? [
                  zone.label,
                  `chunk ${coordinates.x}, ${coordinates.z} · ${archetypes[record.archetype].label} · variant ${record.variant}`,
                  `${worldPreset(preset).name} · seed ${seed}`,
              ]
            : [];
        const text = lines.join('\n');
        if (text === this.lastText) return;

        this.lastText = text;
        const [place, ...details] = lines;
        this.root.replaceChildren(
            ...(place ? [element('div', { className: 'place', text: place })] : []),
            ...details.map((line) => element('div', { text: line })),
        );
    }
}

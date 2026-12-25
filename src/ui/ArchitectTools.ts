import { archetypes } from '../design/archetypes';
import { worldConfig } from '../design/worldConfig';
import { zones } from '../design/zones';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, Side } from '../types/world';
import type { ChunkStreamer } from '../world/ChunkStreamer';
import { chunkAt, edgeKey } from '../world/chunkKeys';
import { planPatch } from '../world/curatedPlan';
import type { WorldLayout } from '../world/WorldLayout';
import { parseExport, type WorldExport } from '../world/worldSave';
import { download, element, pickTextFile } from './dom';
import type { Toast } from './Toast';

/** Where the player stands and looks, as the tools need it. */
export type ArchitectFocus = { position: Vec2; yaw: number };

export type ArchitectHost = {
    layout: WorldLayout;
    streamer: ChunkStreamer;
    toast: Toast;
    focus: () => ArchitectFocus;
    /** Persists the save after an edit. */
    save: () => void;
    /** Switches to an imported world. */
    openWorld: (world: WorldExport) => void;
    /** Takes the tools' keys away when the world is left. */
    signal: AbortSignal;
};

type Binding = { keys: string; action: string };

type Edit = { apply: () => void; describe: () => string };

const bindings: Binding[] = [
    { keys: 'Z / Shift+Z', action: 'zone' },
    { keys: '[ / ]', action: 'archetype' },
    { keys: 'R', action: 'reroll variant' },
    { keys: 'E / Shift+E', action: 'edge you face' },
    { keys: 'Backspace', action: 'back to the rules' },
    { keys: 'X / I', action: 'export / import world' },
    { keys: 'P', action: 'export plan patch (curated world)' },
];

/**
 * The key that switches architect mode on and off, kept out of every list of controls: the one left of
 * 1, as a game's console is opened. On a Mac with an ISO keyboard that key is §, which browsers report
 * either way round.
 */
const isArchitectKey = (event: KeyboardEvent): boolean =>
    event.code === 'Backquote' || event.code === 'IntlBackslash' || event.key === '§' || event.key === '±';

/** The side of the current chunk the player is looking towards. */
export const facedSide = (yaw: number): Side => {
    const [x, z] = [-Math.sin(yaw), -Math.cos(yaw)];
    if (Math.abs(x) > Math.abs(z)) return x > 0 ? 'e' : 'w';
    return z > 0 ? 's' : 'n';
};

/**
 * Architect mode: reshape the world around you. Every edit goes into the save, rebuilds the chunks it
 * touches and stays put from then on.
 */
export class ArchitectTools {
    private readonly panel = element('div', { className: 'architect' });
    private active = false;

    constructor(
        parent: HTMLElement,
        private readonly host: ArchitectHost,
    ) {
        this.panel.append(
            element('h2', { text: 'Architect' }),
            element(
                'dl',
                {},
                bindings.flatMap(({ keys, action }) => [
                    element('dt', { text: keys }),
                    element('dd', { text: action }),
                ]),
            ),
        );
        parent.append(this.panel);
        window.addEventListener('keydown', (event) => this.onKey(event), { signal: host.signal });
    }

    get isActive(): boolean {
        return this.active;
    }

    /** The edge the next edge edit would change. */
    targetEdge(): { chunk: ChunkCoordinates; side: Side } | undefined {
        if (!this.active) return undefined;

        const { position, yaw } = this.host.focus();
        return { chunk: chunkAt(position[0], position[1], worldConfig.chunkSize), side: facedSide(yaw) };
    }

    private onKey(event: KeyboardEvent): void {
        if (isArchitectKey(event)) {
            event.preventDefault();
            this.active = !this.active;
            this.panel.classList.toggle('visible', this.active);
            return;
        }
        if (!this.active || event.repeat) return;

        const step = event.shiftKey ? -1 : 1;
        const { position, yaw } = this.host.focus();
        const chunk = chunkAt(position[0], position[1], worldConfig.chunkSize);
        const { layout } = this.host;
        const edgeToEdit = edgeKey(chunk, facedSide(yaw));
        const archetypeLabel = () => `Archetype: ${archetypes[layout.chunk(chunk).archetype].label}`;
        const edits: Partial<Record<string, Edit>> = {
            KeyZ: {
                apply: () => layout.cycleZone(chunk, step),
                describe: () => {
                    const { label, enclosure } = zones[layout.chunk(chunk).zone];
                    return `Zone: ${label}, ${enclosure}`;
                },
            },
            BracketRight: { apply: () => layout.cycleArchetype(chunk, 1), describe: archetypeLabel },
            BracketLeft: { apply: () => layout.cycleArchetype(chunk, -1), describe: archetypeLabel },
            KeyR: { apply: () => layout.reroll(chunk), describe: () => `Variant ${layout.chunk(chunk).variant}` },
            KeyE: {
                apply: () => layout.cycleEdge(edgeToEdit, step),
                describe: () => `Edge: ${layout.edge(edgeToEdit).kind}`,
            },
            Backspace: { apply: () => layout.reset(chunk), describe: () => 'Chunk follows the rules again' },
        };
        const edit = edits[event.code];
        if (edit) {
            event.preventDefault();
            edit.apply();
            this.host.toast.show(edit.describe());
            this.host.streamer.rebuild(chunk);
            this.host.save();
        } else if (event.code === 'KeyX') {
            download(`liminal-${layout.seed}.json`, JSON.stringify({ seed: layout.seed, ...layout.save }));
        } else if (event.code === 'KeyI') {
            void this.importWorld();
        } else if (event.code === 'KeyP') {
            this.exportPatch();
        }
    }

    /** Offers the edits made to the curated world as a plan patch, for `pnpm curated:patch` to lay into its plan. */
    private exportPatch(): void {
        const { layout, toast } = this.host;
        if (layout.dream.kind !== 'curated') {
            toast.show('Only the curated world has a plan to patch');
            return;
        }
        const patch = planPatch(layout);
        if (!Object.keys(patch.chunks).length && !Object.keys(patch.edges).length) {
            toast.show('Nothing reshaped yet');
            return;
        }
        download('curated-patch.json', JSON.stringify(patch, undefined, 2));
        toast.show('Plan patch saved: lay it in with pnpm curated:patch');
    }

    private async importWorld(): Promise<void> {
        const text = await pickTextFile('application/json');
        const world = text ? parseExport(text) : undefined;
        if (world) this.host.openWorld(world);
        else if (text) this.host.toast.show('That file is not a Wake Up world');
    }
}

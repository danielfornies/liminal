import './ui/styles.css';
import { App, type DebugView, storedQuality, storedResolution } from './App';
import { isArchetypeId } from './design/archetypes';
import { oddityIds } from './design/oddities';
import { defaultResolution, isQualityLevel, isResolutionLevel } from './rendering/quality';
import { randomSeed, seedFromText } from './shared/random';
import { type ZoneId, zoneIds } from './types/world';
import { lastPlayedSeed } from './world/worldSave';

/**
 * `?view=x,z,yawDegrees,pitchDegrees[,height]` pins the camera, for screenshots, standing on the ground
 * there; `height` stands it on a floor that many metres above or below it, such as a bridge or the bottom
 * of a shaft. `?zone=desert` or
 * `?archetype=grandPool` previews one zone or room everywhere, without touching the save. `?light=flat`
 * leaves out the light the fixtures spread, for comparison.
 */
const parseView = (text: string | null): DebugView | undefined => {
    const values = text?.split(',').map(Number) ?? [];
    if (values.length < 4 || values.length > 5 || !values.every(Number.isFinite)) return undefined;

    const [x, z, yawDegrees, pitchDegrees, height = 0] = values;
    return { position: [x, z], height, yaw: (yawDegrees * Math.PI) / 180, pitch: (pitchDegrees * Math.PI) / 180 };
};

const showFatal = (root: HTMLElement, error: unknown) => {
    console.error(error);
    root.textContent = 'Wake Up needs WebGL 2. Try a recent desktop browser.';
    root.classList.add('fatal');
};

const isZoneId = (value: string | null): value is ZoneId => zoneIds.some((zone) => zone === value);

const parameters = new URLSearchParams(location.search);
const zoneParameter = parameters.get('zone');
const archetypeParameter = parameters.get('archetype') ?? '';
const seedParameter = parameters.get('seed');
const oddityParameter = parameters.get('oddity');
const qualityParameter = parameters.get('quality') ?? storedQuality();
const resolutionParameter = parameters.get('resolution') ?? storedResolution();
const root = document.getElementById('app');
if (root) {
    App.create(root, {
        seed: seedParameter ? seedFromText(seedParameter) : (lastPlayedSeed() ?? randomSeed()),
        quality: isQualityLevel(qualityParameter) ? qualityParameter : 'high',
        resolution: isResolutionLevel(resolutionParameter) ? resolutionParameter : defaultResolution,
        debugView: parseView(parameters.get('view')),
        overrides: {
            zone: isZoneId(zoneParameter) ? zoneParameter : undefined,
            archetype: isArchetypeId(archetypeParameter) ? archetypeParameter : undefined,
        },
        oddity: oddityIds.find((id) => id === oddityParameter),
        flatLight: parameters.get('light') === 'flat',
    }).catch((error: unknown) => showFatal(root, error));
}

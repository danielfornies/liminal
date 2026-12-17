import './ui/styles.css';
import { App, type DebugView, storedQuality } from './App';
import { isQualityLevel } from './rendering/quality';
import { randomSeed, seedFromText } from './shared/random';
import { lastPlayedSeed } from './world/worldSave';

/** `?view=x,z,yawDegrees,pitchDegrees` pins the camera, for screenshots. */
const parseView = (text: string | null): DebugView | undefined => {
    const values = text?.split(',').map(Number) ?? [];
    if (values.length !== 4 || !values.every(Number.isFinite)) return undefined;

    const [x, z, yawDegrees, pitchDegrees] = values;
    return { position: [x, z], yaw: (yawDegrees * Math.PI) / 180, pitch: (pitchDegrees * Math.PI) / 180 };
};

const showFatal = (root: HTMLElement, error: unknown) => {
    console.error(error);
    root.textContent = 'Liminal needs WebGL 2. Try a recent desktop browser.';
    root.classList.add('fatal');
};

const parameters = new URLSearchParams(location.search);
const seedParameter = parameters.get('seed');
const qualityParameter = parameters.get('quality') ?? storedQuality();
const root = document.getElementById('app');
if (root) {
    App.create(root, {
        seed: seedParameter ? seedFromText(seedParameter) : (lastPlayedSeed() ?? randomSeed()),
        quality: isQualityLevel(qualityParameter) ? qualityParameter : 'high',
        debugView: parseView(parameters.get('view')),
    }).catch((error: unknown) => showFatal(root, error));
}

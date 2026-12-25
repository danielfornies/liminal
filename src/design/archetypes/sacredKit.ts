import type { MaterialKey } from '../../materials/materialCatalog';
import type { WindowPalette } from '../../shared/windowDesign';

/** The small panes that go with each great window's glass, in lancets and lanterns, and the light they throw down. */
export const smallGlassOf = {
    ember: { glass: 'stainedAmber', beam: 'shaftAmber' },
    jewel: { glass: 'stainedBlue', beam: 'shaftBlue' },
    sunset: { glass: 'stainedRuby', beam: 'shaftRuby' },
    tide: { glass: 'stainedBlue', beam: 'shaftBlue' },
    pearl: { glass: 'stainedPearl', beam: 'shaftPearl' },
    night: { glass: 'stainedBlue', beam: 'shaftBlue' },
    verdant: { glass: 'stainedGreen', beam: 'shaftGreen' },
} as const satisfies Record<WindowPalette, { glass: MaterialKey; beam: MaterialKey }>;

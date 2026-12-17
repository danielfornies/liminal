import type { ZoneId } from '../types/world';
import type { ZoneDefinition } from '../types/zones';

/** The three zones: what they are made of, which rooms they grow and how they feel. */
export const zones: Record<ZoneId, ZoneDefinition> = {
    spa: {
        label: 'Thermal Halls',
        mapColor: '#4fb9c2',
        ceilingHeight: 6.4,
        wainscotHeight: 2.2,
        materials: { floor: 'spaFloor', ceiling: 'plaster', wallLower: 'spaWall', wallUpper: 'plasterWall' },
        archetypes: { grandPool: 3, colonnade: 3, plungeBaths: 2, fountainHall: 2 },
        footsteps: 'tile',
        atmosphere: {
            fog: { color: '#9fb8b6', densityPerMeter: 0.011 },
            hemisphere: { skyColor: '#e2f1f1', groundColor: '#7f918c', intensity: 1.3 },
            sun: { intensity: 6 },
            environment: { intensity: 0.35 },
            exposure: 0.82,
            reflection: { intensity: 1 },
            grade: { tint: [0.98, 1.01, 1.03] },
        },
    },
    service: {
        label: 'Service Corridors',
        mapColor: '#8fae8a',
        ceilingHeight: 3.2,
        wainscotHeight: 1.8,
        materials: { floor: 'serviceFloor', ceiling: 'plaster', wallLower: 'serviceWall', wallUpper: 'paintGreen' },
        archetypes: { lockerRoom: 3, showers: 2, serviceCorridor: 2 },
        footsteps: 'tile',
        atmosphere: {
            fog: { color: '#9fae9c', densityPerMeter: 0.03 },
            hemisphere: { skyColor: '#e4efe0', groundColor: '#6f7a6a', intensity: 1.1 },
            sun: { intensity: 0 },
            environment: { intensity: 0.35 },
            exposure: 1.05,
            reflection: { intensity: 1 },
            grade: { tint: [0.98, 1.03, 0.98] },
        },
    },
    office: {
        label: 'Offices',
        mapColor: '#c9b67a',
        ceilingHeight: 2.85,
        wainscotHeight: 0.12,
        materials: { floor: 'carpet', ceiling: 'ceilingTile', wallLower: 'baseboard', wallUpper: 'wallpaper' },
        archetypes: { openPlan: 3, backrooms: 3, cellular: 2, voidOffice: 1, conference: 1 },
        footsteps: 'carpet',
        atmosphere: {
            fog: { color: '#a89c74', densityPerMeter: 0.028 },
            hemisphere: { skyColor: '#fff1c8', groundColor: '#7d7254', intensity: 1.25 },
            sun: { intensity: 0 },
            environment: { intensity: 0.25 },
            exposure: 1.1,
            reflection: { intensity: 0 },
            grade: { tint: [1.04, 1, 0.92] },
        },
    },
};

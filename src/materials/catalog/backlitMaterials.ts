import { type MaterialSpec, recipe } from '../materialSpec';
import {
    backlitPaneTexture,
    bottleWallTexture,
    dappledGlassTexture,
    glassBlockTexture,
    leadedGlassTexture,
    louvreTexture,
    milkGlassTexture,
    nightCityTexture,
    paperScreenTexture,
    reededGlassTexture,
} from '../textures/backlitTextures';

const textures = {
    panes: recipe(() => backlitPaneTexture(301, 2, 3)),
    widePanes: recipe(() => backlitPaneTexture(302, 3, 2)),
    laylight: recipe(() => backlitPaneTexture(303, 4, 4)),
    glassBlock: recipe(() => glassBlockTexture(304)),
    reeded: recipe(() => reededGlassTexture(305)),
    paper: recipe(() => paperScreenTexture(306)),
    dappled: recipe(() => dappledGlassTexture(307)),
    leaded: recipe(() => leadedGlassTexture(308)),
    louvre: recipe(() => louvreTexture(309)),
    milk: recipe(() => milkGlassTexture(310)),
    bottles: recipe(() => bottleWallTexture(311)),
    nightCity: recipe(() => nightCityTexture(312)),
};

/**
 * Glass with the day behind it: it glows, but never shows what is out there. Not dimmed with the zone's sun
 * (indoors there is none), as the sun these let in is somewhere beyond the building. See
 * `construction/elements/backlit.ts`.
 */
export const backlitMaterials = {
    backlitPanes: {
        kind: 'emissive',
        color: '#eef5ff',
        luminance: 2.6,
        textures: textures.panes,
        repeatMeters: [1.2, 1.8],
    },
    backlitPanesWarm: {
        kind: 'emissive',
        color: '#fff0d4',
        luminance: 2.4,
        textures: textures.widePanes,
        repeatMeters: [1.8, 1.2],
    },
    backlitLaylight: {
        kind: 'emissive',
        color: '#f4f8ff',
        luminance: 2.8,
        textures: textures.laylight,
        repeatMeters: [2, 2],
    },
    backlitGlassBlock: {
        kind: 'emissive',
        color: '#e6faf4',
        luminance: 2.2,
        textures: textures.glassBlock,
        repeatMeters: [0.8, 0.8],
    },
    backlitReeded: {
        kind: 'emissive',
        color: '#f2f8ff',
        luminance: 2.4,
        textures: textures.reeded,
        repeatMeters: [0.6, 1],
    },
    backlitPaper: {
        kind: 'emissive',
        color: '#fff1d6',
        luminance: 1.9,
        textures: textures.paper,
        repeatMeters: [0.9, 1.2],
    },
    backlitDappled: {
        kind: 'emissive',
        color: '#f4ffe8',
        luminance: 2.6,
        textures: textures.dappled,
        repeatMeters: [2.4, 2.4],
    },
    backlitLeaded: {
        kind: 'emissive',
        color: '#ffdca6',
        luminance: 2.0,
        textures: textures.leaded,
        repeatMeters: [0.8, 0.8],
    },
    backlitLouvre: {
        kind: 'emissive',
        color: '#fff6e6',
        luminance: 2.4,
        textures: textures.louvre,
        repeatMeters: [1, 0.6],
    },
    backlitMilk: {
        kind: 'emissive',
        color: '#f6f7f8',
        luminance: 2.5,
        textures: textures.milk,
        repeatMeters: [1.5, 1.5],
    },
    backlitBottles: {
        kind: 'emissive',
        color: '#fff0d4',
        luminance: 2.4,
        textures: textures.bottles,
        repeatMeters: [1.89, 1.92],
    },
    /** A city by night from a high floor, one repeat across and as tall as the glass it is behind. */
    backlitNightCity: {
        kind: 'emissive',
        color: '#ffffff',
        luminance: 1.5,
        textures: textures.nightCity,
        repeatMeters: [9, 6],
    },
} as const satisfies Record<string, MaterialSpec>;

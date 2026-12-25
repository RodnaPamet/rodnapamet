import bg from '../messages/bg.json' with { type: 'json' };

/** The 28 regions, by the name they have in addresses. */
export type RegionSlug = keyof typeof bg.regions;

export const REGION_SLUGS = Object.keys(bg.regions) as RegionSlug[];

/** Where Bulgarian families come from beyond the borders of today, by the name in addresses. */
export type LandSlug = keyof typeof bg.lands;

export const LAND_SLUGS = Object.keys(bg.lands) as LandSlug[];

export const isRegion = (slug: string): slug is RegionSlug => Object.hasOwn(bg.regions, slug);

export const isLand = (slug: string): slug is LandSlug => Object.hasOwn(bg.lands, slug);

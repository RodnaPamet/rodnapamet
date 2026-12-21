import bg from '../messages/bg.json' with { type: 'json' };

/** The 28 regions, by the name they have in addresses. */
export type RegionSlug = keyof typeof bg.regions;

export const REGION_SLUGS = Object.keys(bg.regions) as RegionSlug[];

export const isRegion = (slug: string): slug is RegionSlug => Object.hasOwn(bg.regions, slug);

/**
 * Drafts without a file from the old site. The others do not count against what a member may have begun, and nobody
 * gives them up after a year, because their owner may not know of them yet.
 */
export const NOT_BROUGHT = { files: { none: { broughtAt: { not: null } } } } as const;

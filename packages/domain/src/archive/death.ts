/**
 * How one of us knows that somebody in an item has died, when its contributor says so. A second person has to know it,
 * because a name that everybody can read does harm if its owner is alive.
 *
 * - "document": they have seen an act of death or an obituary.
 * - "printed": it stands in a book, in a newspaper, on a monument or on a grave.
 * - "known": they knew the person, or their family has told them.
 */
export const DEATH_PROOFS = ['document', 'printed', 'known'] as const;

export type DeathProof = (typeof DEATH_PROOFS)[number];

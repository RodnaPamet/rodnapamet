import pg from 'pg';

/** What one of us has sealed, for the police. The site itself cannot read it again. ADR 0062. */
export interface Sealed {
  readonly sealedAt: Date;
  readonly sealedBy: string;
  readonly keepUntil: string;
  readonly explanation: string;
  /** Everything that we knew about the item and about whoever brought it. */
  readonly kept: { readonly files: readonly { readonly id: string; readonly type: string }[] };
}

/** Reads it with the key of the owner of the tables, which no running program has. */
export async function openSeal(ownerUrl: string, item: string): Promise<Sealed | undefined> {
  const owner = new pg.Client({ connectionString: ownerUrl });
  await owner.connect();
  try {
    const { rows } = await owner.query<Sealed>(
      `SELECT sealed_at AS "sealedAt", sealed_by AS "sealedBy", keep_until::text AS "keepUntil", explanation, kept
       FROM item_seal WHERE item_id = $1`,
      [item],
    );
    return rows[0];
  } finally {
    await owner.end();
  }
}

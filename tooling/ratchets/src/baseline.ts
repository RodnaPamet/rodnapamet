/** What a rule tolerates today. One file per rule: baselines/R2.json and so on. */
export interface Baseline {
  /** Findings that existed when the rule was introduced. May only fall. */
  readonly allowed: number;
  readonly exemptions: readonly Exemption[];
  /** Roadmap step that will add the first thing to inspect. */
  readonly pending?: string;
}

/** Permission for one single finding, for a limited time. */
export interface Exemption {
  readonly file: string;
  readonly excerpt: string;
  readonly reason: string;
  /** Last day, as YYYY-MM-DD. */
  readonly expires: string;
}

export function parseBaseline(json: string): Baseline {
  const { allowed, exemptions = [], pending } = JSON.parse(json) as Partial<Baseline>;
  if (typeof allowed !== 'number' || !Number.isInteger(allowed) || allowed < 0) {
    throw new Error('"allowed" must be a whole number.');
  }
  for (const { file, excerpt, reason, expires } of exemptions as Partial<Exemption>[]) {
    if (!file || !excerpt) throw new Error('an exemption must name a file and an excerpt.');
    if (!reason || reason.length < 20) {
      throw new Error(`the exemption for ${file} needs a written reason.`);
    }
    if (!expires || Number.isNaN(Date.parse(expires))) {
      throw new Error(`the exemption for ${file} needs an expiry date.`);
    }
  }
  return { allowed, exemptions, ...(pending ? { pending } : {}) };
}

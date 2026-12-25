import type { NameLanguage } from '../orthography/sound.ts';
import type { PlaceNameKind } from './names.ts';

interface Name {
  readonly name: string;
  readonly language: NameLanguage;
  readonly kind: PlaceNameKind;
  readonly since?: number | null;
  readonly until?: number | null;
}

/** Names that a settlement had at the same time, or has in the same language. */
export interface NamesOfTime {
  readonly kind: Exclude<PlaceNameKind, 'spelling'>;
  readonly language: NameLanguage;
  readonly since: number | undefined;
  readonly until: number | undefined;
  readonly names: readonly string[];
}

/** First how it was called, then how it is, both in Bulgarian. After that comes everybody else. */
const ORDER = [
  { kind: 'former', isBulgarian: true },
  { kind: 'local', isBulgarian: true },
  { kind: 'present', isBulgarian: true },
  { kind: 'present', isBulgarian: false },
  { kind: 'local', isBulgarian: false },
  { kind: 'former', isBulgarian: false },
  { kind: 'foreign', isBulgarian: false },
] as const;

/**
 * The names of a settlement in the order in which its page tells them. Those of which we know the
 * same about the time stand together. A name of today that another language writes exactly as we do
 * says nothing new, so it is left out.
 */
export function namesThroughTime(names: readonly Name[]): NamesOfTime[] {
  const ours = new Set(
    names.flatMap(({ kind, language, name }) =>
      kind === 'present' && language === 'bg' ? name : [],
    ),
  );
  return ORDER.flatMap(({ kind, isBulgarian }) => {
    const times = new Map<string, NamesOfTime & { readonly names: string[] }>();
    for (const { name, language, since, until, ...each } of names) {
      if (each.kind !== kind || (language === 'bg') !== isBulgarian) continue;
      if (kind !== 'former' && !isBulgarian && ours.has(name)) continue;
      const time = [language, since, until].join(' ');
      const known = times.get(time);
      if (known) known.names.push(name);
      else {
        const years = { since: since ?? undefined, until: until ?? undefined };
        times.set(time, { kind, language, ...years, names: [name] });
      }
    }
    return [...times.values()];
  });
}

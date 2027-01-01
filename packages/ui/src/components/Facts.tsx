import type { CSSProperties, ReactNode } from 'react';

/*
 * These few rules stand at the elements themselves. In a style file they would come together with
 * those of all forms, and somebody who looks at a photograph would load them for nothing.
 */
const LIST: CSSProperties = { margin: '1.33em 0 2em', textAlign: 'left' };
const FACT: CSSProperties = {
  paddingBlock: 8,
  borderBottom: '1px solid var(--rp-colour-ink-soft)',
};
const NAME: CSSProperties = { color: 'var(--rp-colour-ink-soft)' };
const VALUE: CSSProperties = { margin: 0, fontSize: '1.125rem', overflowWrap: 'anywhere' };
const TITLE: CSSProperties = { paddingBlock: 12, fontSize: '1.125rem', cursor: 'pointer' };

/** What is known about something: a word and its answer, one below the other. */
export function Facts({
  facts,
}: {
  readonly facts: readonly { readonly name: string; readonly value: ReactNode }[];
}) {
  return (
    <dl style={LIST}>
      {facts.map(({ name, value }) => (
        <div key={name} style={FACT}>
          <dt style={NAME}>{name}</dt>
          <dd style={VALUE}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Shows only its title until somebody opens it, because there is much of it or few will read it. */
export function Fold({
  title,
  children,
  onOpen,
}: {
  readonly title: ReactNode;
  readonly children: ReactNode;
  /** For what is fetched only once somebody wants to see it. */
  readonly onOpen?: () => void;
}) {
  return (
    <details
      onToggle={({ currentTarget }) => {
        if (currentTarget.open) onOpen?.();
      }}
    >
      <summary style={TITLE}>{title}</summary>
      {children}
    </details>
  );
}

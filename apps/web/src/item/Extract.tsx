/** The yellow of a browser does not belong on parchment. */
const MARK = { background: 'var(--rp-colour-paper-light)', color: 'inherit', fontWeight: 'bold' };

/** The words around those that somebody looked for, which are marked. */
export function Extract({
  parts,
}: {
  readonly parts: readonly { readonly text: string; readonly isFound: boolean }[];
}) {
  return parts.map(({ text, isFound }, place) =>
    isFound ? (
      <mark key={place} style={MARK}>
        {text}
      </mark>
    ) : (
      text
    ),
  );
}

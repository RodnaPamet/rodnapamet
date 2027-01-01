/** What somebody has written in several lines, as paragraphs. */
export function Lines({ of }: { readonly of: string }) {
  return of.split(/\s*\n\s*/u).map((line, place) => <p key={place}>{line}</p>);
}

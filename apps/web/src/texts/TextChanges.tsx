import type { TextChange } from '@rodnapamet/domain';

/** As in Changes.module.css. A file with styles here would divide those of many other pages. */
const LINE = { margin: 0, fontSize: '1.125rem' };

/** Lines of a text: what goes crossed out, what comes in its place below it. */
export function TextChanges({ changes }: { readonly changes: readonly TextChange[] }) {
  return changes.map(({ at, before, after }) => (
    <div key={at}>
      {before.map((line, place) => (
        <p key={place} style={LINE}>
          <del>{line}</del>
        </p>
      ))}
      {after.map((line, place) => (
        <p key={place} style={LINE}>
          <ins>{line}</ins>
        </p>
      ))}
    </div>
  ));
}

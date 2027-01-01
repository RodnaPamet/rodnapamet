import type { TextChange } from '@rodnapamet/domain';
import css from '../corrections/Changes.module.css';

/** Lines of a text: what goes crossed out, what comes in its place below it. */
export function TextChanges({ changes }: { readonly changes: readonly TextChange[] }) {
  return changes.map(({ at, before, after }) => (
    <div key={at} className={css['changes']}>
      {before.map((line, place) => (
        <p key={place}>
          <del>{line}</del>
        </p>
      ))}
      {after.map((line, place) => (
        <p key={place}>
          <ins>{line}</ins>
        </p>
      ))}
    </div>
  ));
}

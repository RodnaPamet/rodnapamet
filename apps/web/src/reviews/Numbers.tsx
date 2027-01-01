import { Alert, TextButton } from '@rodnapamet/ui';
import { filled } from '../forms/filled.ts';
import type { ReviewTexts } from './texts.ts';

/** Says that a program has found somebody's personal number, and leads to each place where it stands. */
export function Numbers({
  places,
  texts: { review },
}: {
  readonly places: readonly { readonly name: string; readonly onShow: () => void }[];
  readonly texts: Pick<ReviewTexts, 'review'>;
}) {
  if (places.length === 0) return null;
  return (
    <>
      <Alert>{review.numbers}</Alert>
      {places.map(({ name, onShow }) => (
        <p key={name}>
          <TextButton onClick={onShow}>{filled(review.numberOn, { name })}</TextButton>
        </p>
      ))}
    </>
  );
}

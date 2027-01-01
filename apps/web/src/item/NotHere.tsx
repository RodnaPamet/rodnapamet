import { Alert, Loading, TextButton } from '@rodnapamet/ui';

export type NotHereTexts = Readonly<Record<'loading' | 'failed' | 'again', string>>;

/** In the place of a text that is on its way, or that did not arrive. */
export function NotHere({
  hasFailed,
  again,
  words,
}: {
  readonly hasFailed: boolean;
  readonly again: () => void;
  readonly words: NotHereTexts;
}) {
  if (!hasFailed) return <Loading label={words.loading} />;
  return (
    <>
      <Alert>{words.failed}</Alert>
      <TextButton onClick={again}>{words.again}</TextButton>
    </>
  );
}

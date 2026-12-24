import { Alert, RibbonButton } from '@rodnapamet/ui';
import type { ReactNode } from 'react';

export interface WhoseNumberTexts {
  readonly question: ReactNode;
  readonly mine: string;
  readonly other: string;
  /** For whoever says that the profile is not theirs, if our server can not go on alone. */
  readonly stuck: ReactNode;
  /** Of the field for the name in the profile, for whoever says that it is theirs. */
  readonly name: string;
  readonly otherName: string;
}

const focus = (place: HTMLElement | null) => place?.focus();

/**
 * Asks whether the profile with a number is theirs, in place of the button that sends the code. The focus
 * goes to the question and not to an answer, so that a second press of the same key answers nothing.
 */
export function WhoseNumber({
  texts,
  sending,
  onAnswer,
}: {
  readonly texts: WhoseNumberTexts;
  /** Stands on the button of the answer that is on its way. */
  readonly sending: { readonly isMine: boolean | undefined; readonly label: string } | undefined;
  readonly onAnswer: (isMine: boolean) => void;
}) {
  const answer = (isMine: boolean, label: string) => (
    <RibbonButton
      type="button"
      onClick={() => {
        onAnswer(isMine);
      }}
    >
      {sending?.isMine === isMine ? sending.label : label}
    </RibbonButton>
  );
  return (
    <>
      <div tabIndex={-1} ref={focus}>
        <Alert>{texts.question}</Alert>
      </div>
      {answer(true, texts.mine)}
      {answer(false, texts.other)}
    </>
  );
}

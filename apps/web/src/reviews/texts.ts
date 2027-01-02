import type { RETURNED } from '../contribute/returned/words.ts';
import type { Messages } from '../i18n/messages.ts';
import type { RecordWords } from '../team/texts.ts';

type Desk = Messages['reviewDesk'];

/** Every text of the page where our team looks at what was brought, with the words of the forms that it was told in. */
export interface ReviewTexts extends Desk, Pick<RecordWords, 'grounds' | 'causes'> {
  readonly kinds: Messages['item']['kinds'];
  readonly calendar: Messages['item']['calendar'];
  readonly dates: Messages['tell']['dates'];
  readonly forms: Messages['interview']['form']['forms'];
  readonly stories: Messages['interview']['form']['stories'];
  readonly questions: Messages['interview']['questions'];
  readonly relations: Messages['interview']['speakers']['relations'];
  readonly player: Messages['interview']['player'];
  /** Why something goes back, as the contributor will read it. */
  readonly returns: (typeof RETURNED)['bg']['reasons'];
  /** Why we cover something, as its contributor reads it. */
  readonly covers: (typeof RETURNED)['bg']['covered']['reasons'];
}

/** Where everything of a review is asked for and sent to, and our page about a member. */
export type ReviewPaths = Readonly<
  Record<
    | 'list'
    | 'taking'
    | 'review'
    | 'view'
    | 'page'
    | 'covers'
    | 'decision'
    | 'takedown'
    | 'seal'
    | 'death'
    | 'team',
    string
  >
>;

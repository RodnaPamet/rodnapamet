import type { FoundMember } from '@rodnapamet/contracts';
import { withDay } from '../accounts/day.ts';
import type { Locale } from '../i18n/routing.ts';
import { filled, type OpeningTexts, type OpeningWords } from './texts.ts';

/** What somebody may do here, and since when. */
export function Roles({
  of: { roles },
  language,
  texts,
  words,
}: {
  readonly of: Pick<FoundMember, 'roles'>;
  readonly language: Locale;
  readonly texts: Pick<OpeningTexts, 'account'>;
  readonly words: Pick<OpeningWords, 'roles'>;
}) {
  if (roles.length === 0) return texts.account.noRoles;
  return roles.map(({ role, settlement, since }) => (
    <div key={`${role} ${settlement ?? ''}`}>
      {withDay(filled(texts.account.roleSince, { role: words.roles[role] }), since, language)}
    </div>
  ));
}

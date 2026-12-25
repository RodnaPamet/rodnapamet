import type { FoundMember } from '@rodnapamet/contracts';
import { withDay } from '../accounts/day.ts';
import type { Locale } from '../i18n/routing.ts';
import { filled, type OpeningTexts, type OpeningWords } from './texts.ts';

/** What somebody may do here, for which place, and since when. */
export function Roles({
  of: { roles },
  village,
  language,
  texts,
  words,
}: {
  readonly of: Pick<FoundMember, 'roles'>;
  /** The page about a village, without its number. It leads on to the town, if the place is one. */
  readonly village?: string | undefined;
  readonly language: Locale;
  readonly texts: Pick<OpeningTexts, 'account'>;
  readonly words: Pick<OpeningWords, 'roles'>;
}) {
  if (roles.length === 0) return texts.account.noRoles;
  const { roleSince, stewardOf } = texts.account;
  return roles.map(({ role, settlement, settlementName, since }) => {
    const place = settlementName ?? settlement ?? '';
    const name = settlement === null ? words.roles[role] : filled(stewardOf, { place });
    const isLink = settlement !== null && village !== undefined;
    // The day stands behind the role in both languages.
    const [before = '', after = ''] = withDay(roleSince, since, language).split('{role}');
    return (
      <div key={`${role} ${settlement ?? ''}`}>
        {before}
        {isLink ? <a href={`${village}/${settlement}`}>{name}</a> : name}
        {after}
      </div>
    );
  });
}
